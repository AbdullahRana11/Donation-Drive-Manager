"""Check the AMANAT workflow against a freshly seeded test database."""
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPCookieProcessor, Request, build_opener

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8125'
URL = BASE.rstrip('/') + '/api.php'
DEMO_LOGIN = {'action': 'sign-in', 'email': 'coordinator@example.com', 'password': 'demo'}


def call(client, method='GET', data=None, csrf=None, expected=200):
    headers = {'Accept': 'application/json'}
    body = None
    if data is not None:
        headers['Content-Type'] = 'application/json'
        body = json.dumps(data).encode()
    if csrf is not None:
        headers['X-CSRF-Token'] = csrf
    try:
        response = client.open(Request(URL, data=body, headers=headers, method=method), timeout=12)
    except HTTPError as error:
        response = error
    with response:
        result = json.load(response)
        assert response.status == expected, (method, response.status, expected, result)
    return result


def slots(state, hub, date, window):
    return next((row['count'] for row in state['bookings']
                 if (row['hub'], row['date'], row['slot']) == (hub, date, window)), 0)


def page(client, path, fields=None, expected=200):
    body = urlencode(fields).encode() if fields is not None else None
    try:
        response = client.open(Request(BASE.rstrip('/') + path, data=body), timeout=12)
    except HTTPError as error:
        response = error
    with response:
        assert response.status == expected, response.status
        return response.read().decode()


def login_token(html):
    return re.search(r'name="csrf" value="([a-f0-9]+)"', html).group(1)


def sign_in(client, token):
    home = page(client, '/login.php', {**DEMO_LOGIN, 'csrf': token})
    assert 'data-page="home"' in home


def main():
    cookies = CookieJar()
    donor = build_opener(HTTPCookieProcessor(cookies))
    visitor = build_opener(HTTPCookieProcessor(CookieJar()))
    welcome = page(donor, '/')
    assert 'Sign in to AMANAT' in welcome and 'data-page="home"' not in welcome
    assert 'placeholder="demo"' in welcome
    for path in ('/index.html', '/drives.html', '/hubs.html', '/reports.html', '/about.html', '/legal.html', '/thank-you.html'):
        assert 'Sign in to AMANAT' in page(donor, path)
    call(donor, expected=401)
    call(donor, 'POST', {'type': 'drive'}, expected=401)
    print('PASS: The homepage, direct page links and API require sign-in', flush=True)

    token = login_token(welcome)
    page(donor, '/login.php', DEMO_LOGIN, expected=403)
    page(donor, '/login.php', {**DEMO_LOGIN, 'csrf': token, 'password': 'incorrect'}, expected=422)
    session_id = next(iter(cookies)).value
    sign_in(donor, token)
    assert next(iter(cookies)).value != session_id
    sign_in(visitor, login_token(page(visitor, '/login.php')))
    start = call(donor)
    csrf = start['csrf']
    assert csrf != token
    assert 'data-page="registry"' in page(donor, '/drives.html')
    assert 'data-page="hubs"' in page(donor, '/hubs.html')
    print('PASS: Login checks CSRF and credentials, rotates the session, and opens the homepage', flush=True)
    assert len(start['drives']) == 8 and not start['pledges']
    assert sum(d['pledgedUnits'] for d in start['drives']) == 2282
    print('PASS: Seeded totals and empty session', flush=True)

    drive = start['drives'][0]
    day = (datetime.now(timezone(timedelta(hours=5))).date() + timedelta(days=1)).isoformat()
    pledge = {
        'type': 'pledge', 'driveId': drive['id'], 'donorName': 'Demo Donor',
        'phone': '0300-0000007', 'email': 'donor@example.com', 'donorCategory': 'Individual',
        'organization': '', 'quantity': 4, 'date': day, 'slot': '14:00-16:00',
        'surplus': False, 'attestation': True,
    }
    call(donor, 'POST', {**pledge, 'email': ''}, csrf, 422)
    call(donor, 'POST', {**pledge, 'quantity': 0}, csrf, 422)
    assert not call(donor)['pledges']
    print('PASS: Missing email and invalid quantity rejected', flush=True)

    call(donor, 'POST', {**pledge, 'slot': '11:00-13:00'}, csrf, 409)
    assert slots(call(donor), drive['hub'], day, '11:00-13:00') == 2
    print('PASS: Full hub window rejects a third booking', flush=True)

    call(donor, 'POST', pledge, expected=403)
    print('PASS: Write without CSRF token rejected', flush=True)

    saved = call(donor, 'POST', pledge, csrf, 201)
    reference = saved['reference']
    assert saved['pledges'][0]['quantity'] == 4 and saved['drives'][0]['pledgedUnits'] == 414
    assert call(donor)['pledges'][0]['id'] == reference
    print('PASS: Create and read back the saved pledge', flush=True)

    update = {'id': reference, 'quantity': 6, 'date': day, 'slot': '16:00-18:00', 'surplus': False}
    foreign = call(visitor)
    assert not foreign['pledges']
    assert foreign['drives'][0]['pledgedUnits'] == 414
    assert slots(foreign, drive['hub'], day, pledge['slot']) == 1
    call(visitor, 'PATCH', update, foreign['csrf'], 404)
    call(visitor, 'DELETE', {'id': reference}, foreign['csrf'], 404)
    assert call(donor)['pledges'][0]['quantity'] == 4
    print('PASS: Other session sees aggregates and cannot edit or delete the pledge', flush=True)

    updated = call(donor, 'PATCH', update, csrf)
    assert updated['pledges'][0]['quantity'] == 6 and updated['drives'][0]['pledgedUnits'] == 416
    assert slots(updated, drive['hub'], day, pledge['slot']) == 0
    assert slots(updated, drive['hub'], day, update['slot']) == 1
    assert call(donor)['pledges'][0]['slot'] == update['slot']
    print('PASS: Update persists and transfers the reservation', flush=True)

    drive_payload = {
        'type': 'drive', 'title': 'Demo Book Drive', 'category': 'Education & Books',
        'hub': drive['hub'], 'targetUnits': 80, 'unitName': 'books', 'unitWeightKg': 0.5,
        'urgency': 'STANDARD', 'deadline': day, 'qualityRule': 'Clean books with all pages intact.',
    }
    new_drive = call(donor, 'POST', drive_payload, csrf, 201)
    assert new_drive['reference'] == 'DRV-209'
    assert len(call(visitor)['drives']) == 9
    print('PASS: Coordinator drive is available across sessions', flush=True)

    welcome = page(donor, '/login.php', {'action': 'sign-out', 'csrf': csrf})
    assert 'Sign in to AMANAT' in welcome and 'Sign in to AMANAT' in page(donor, '/drives.html')
    call(donor, expected=401)
    call(donor, 'POST', drive_payload, csrf, 401)
    sign_in(donor, login_token(welcome))
    restored = call(donor)
    assert restored['pledges'][0]['id'] == reference
    assert not call(visitor)['pledges']
    print('PASS: Signing out locks the site and signing back in restores only this browser’s pledges', flush=True)

    deleted = call(donor, 'DELETE', {'id': reference}, restored['csrf'])
    assert not deleted['pledges'] and deleted['drives'][0]['pledgedUnits'] == 410
    assert slots(deleted, drive['hub'], day, update['slot']) == 0
    print('PASS: Delete releases units and booking capacity', flush=True)


if __name__ == '__main__':
    main()
