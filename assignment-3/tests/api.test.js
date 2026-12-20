import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../server/app.js';
import { initialize } from '../server/db.js';
import { pktDate } from '../shared/constants.js';
import { demoUsers, seed } from '../server/seed.js';

test('AMANAT REST workflow and permissions', { timeout: 240_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.0.17' }, replSet: { count: 1 } });
  t.after(() => mongo.stop());
  const client = new MongoClient(mongo.getUri());
  await client.connect();
  t.after(() => client.close());
  const db = client.db('amanat_tests');
  await initialize(db);
  const secrets = Object.fromEntries(demoUsers.map(user => [user.env, randomBytes(16).toString('hex')]));
  await seed(client, db, secrets);
  await seed(client, db, secrets);
  const app = await createApp({ client, db, secret: randomBytes(32).toString('hex') });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port + '/api';

  function browser() {
    let cookie;
    let csrf;
    async function call(path, { method = 'GET', body, status = 200, withoutCsrf = false } = {}) {
      const headers = { Accept: 'application/json' };
      if (cookie) headers.Cookie = cookie;
      if (csrf && !withoutCsrf) headers['X-CSRF-Token'] = csrf;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(url + path, { method, headers, body: JSON.stringify(body) });
      const setCookie = response.headers.get('Set-Cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const json = status === 204 ? null : await response.json();
      assert.equal(response.status, status, method + ' ' + path + ': ' + JSON.stringify(json));
      if (json?.csrf) csrf = json.csrf;
      return json;
    }
    return { call, login: (account, password = secrets[account.env], status = 200) =>
      call('/auth/login', { method: 'POST', body: { email: account.email, password }, status }) };
  }

  const guest = browser();
  const donor = browser();
  const other = browser();
  const coordinator = browser();
  const plan = {
    driveId: 'DRV-201', quantity: 4, date: pktDate(1), slot: '14:00-16:00',
    surplus: false, name: 'Sample Donor', email: 'sample@example.com', phone: '0300-0000000',
    donorType: 'Individual', organization: '', attested: true,
  };
  const driveDraft = {
    title: 'Community Book Drive', category: 'Education & Books', hub: 'f8',
    targetUnits: 20, unitName: 'sets', unitWeightKg: 1.5,
    priority: 'HIGH', deadline: pktDate(15), qualityRule: 'Clean and complete school books.',
  };

  await t.test('sign-in, server-owned roles and protected writes', async () => {
    assert.equal((await guest.call('/health')).status, 'ok');
    assert.equal((await guest.call('/drives')).drives.length, 8);
    assert.equal((await guest.call('/hubs')).hubs.length, 4);
    assert.equal((await guest.call('/hubs/h12/windows?date=' + pktDate(1))).windows.length, 4);
    await guest.call('/pledges', { status: 401 });
    await guest.call('/pledges', { method: 'POST', body: plan, status: 401 });
    await guest.call('/drives', { method: 'POST', body: driveDraft, status: 401 });
    await guest.call('/check-ins', { status: 401 });
    await donor.login(demoUsers[0], 'wrong-password', 401);
    assert.equal((await donor.login(demoUsers[0])).user.role, 'donor');
    assert.equal((await other.login(demoUsers[1])).user.role, 'donor');
    assert.equal((await coordinator.login(demoUsers[2])).user.role, 'coordinator');
    await donor.call('/drives', { method: 'POST', body: driveDraft, status: 403 });
    await donor.call('/pledges', { method: 'POST', body: plan, status: 403, withoutCsrf: true });
    await donor.call('/check-ins', { status: 403 });
    const stored = await db.collection('users').findOne({ _id: demoUsers[0].email });
    assert.notEqual(stored.passwordHash, secrets[demoUsers[0].env]);
    assert.match(stored.passwordHash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  });
  let pledge;
  await t.test('seed totals, validation and full-slot suggestion', async () => {
    const { drives } = await donor.call('/drives');
    assert.equal(drives.length, 8);
    assert.equal(drives.reduce((sum, drive) => sum + drive.pledgedUnits, 0), 2282);
    await donor.call('/pledges', { method: 'POST', body: { ...plan, quantity: 0 }, status: 422 });
    await donor.call('/pledges', { method: 'POST', body: { ...plan, date: pktDate(-1) }, status: 422 });
    const full = await donor.call('/pledges', { method: 'POST', body: { ...plan, slot: '11:00-13:00' }, status: 409 });
    assert.equal(full.nextSlot, '14:00-16:00');
    ({ pledge } = await donor.call('/pledges', { method: 'POST', body: plan, status: 201 }));
    assert.equal(pledge.quantity, 4);
    assert.equal((await donor.call('/pledges')).pledges[0].id, pledge.id);
  });
  await t.test('private ownership, edit and persistence across sessions', async () => {
    await other.call('/pledges/' + pledge.id, { method: 'PATCH', body: plan, status: 404 });
    await other.call('/pledges/' + pledge.id, { method: 'DELETE', status: 404 });
    assert.deepEqual((await other.call('/pledges')).pledges, []);
    const moved = { ...plan, quantity: 6, slot: '16:00-18:00' };
    const edited = await donor.call('/pledges/' + pledge.id, { method: 'PATCH', body: moved });
    assert.equal(edited.pledge.quantity, 6);
    assert.equal(edited.pledge.slot, moved.slot);
    await donor.call('/auth/logout', { method: 'POST', status: 403, withoutCsrf: true });
    await donor.call('/auth/logout', { method: 'POST', status: 204 });
    await donor.call('/pledges', { status: 401 });
    await donor.login(demoUsers[0]);
    assert.equal((await donor.call('/pledges')).pledges[0].quantity, 6);
  });
  await t.test('coordinator publishes and checks in a pledge', async () => {
    await coordinator.call('/drives', { method: 'POST', body: { ...driveDraft, hub: 'unknown' }, status: 422 });
    const { drive } = await coordinator.call('/drives', { method: 'POST', body: driveDraft, status: 201 });
    assert.ok((await donor.call('/drives')).drives.some(item => item.id === drive.id));
    await donor.call('/check-ins/' + pledge.id, { method: 'PATCH', body: { status: 'received' }, status: 403 });
    const { queue } = await coordinator.call('/check-ins');
    assert.ok(queue.some(item => item.id === pledge.id && !Object.hasOwn(item, 'phone')));
    await coordinator.call('/check-ins/' + pledge.id, { method: 'PATCH', body: { status: 'received' } });
    await coordinator.call('/check-ins/' + pledge.id, { method: 'PATCH', body: { status: 'received' }, status: 409 });
    assert.equal((await donor.call('/pledges')).pledges[0].status, 'received');
    assert.equal((await donor.call('/drives')).drives.find(item => item.id === plan.driveId).receivedUnits, 6);
    await donor.call('/pledges/' + pledge.id, { method: 'DELETE', status: 409 });
  });
  await t.test('concurrent writes cannot overbook and revocation releases capacity', async () => {
    const booking = { ...plan, date: pktDate(2), slot: '09:00-11:00' };
    const results = await Promise.allSettled([donor, other, coordinator]
      .map(actor => actor.call('/pledges', { method: 'POST', body: booking, status: 201 })));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 2);
    const failure = results.find(result => result.status === 'rejected');
    assert.match(failure.reason.message, /That collection window is full/);
    const booked = async () => (await other.call('/hubs/h12/windows?date=' + booking.date)).windows[0].booked;
    assert.equal(await booked(), 2);
    const index = results.findIndex(result => result.status === 'fulfilled');
    const winner = [donor, other, coordinator][index];
    await winner.call('/pledges/' + results[index].value.pledge.id, { method: 'DELETE', status: 204 });
    assert.equal(await booked(), 1);
  });
});
