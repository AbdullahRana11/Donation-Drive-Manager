import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../server/app.js';
import { initialize } from '../server/db.js';
import { demoUsers, seed } from '../server/seed.js';

test('Donor self-registration and authentication security', { timeout: 240_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.0.17' }, replSet: { count: 1 } });
  t.after(() => mongo.stop());
  const client = new MongoClient(mongo.getUri());
  await client.connect();
  t.after(() => client.close());
  const db = client.db('amanat_auth_tests');
  await initialize(db);
  const secrets = Object.fromEntries(demoUsers.map(user => [user.env, randomBytes(16).toString('hex')]));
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
      const response = await fetch(url + path, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get('Set-Cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const json = status === 204 ? null : await response.json();
      assert.equal(response.status, status, method + ' ' + path + ': ' + JSON.stringify(json));
      if (json?.csrf) csrf = json.csrf;
      return json;
    }
    return { call };
  }

  const newcomer = browser();
  const password = 'StrongPassword123!';

  await t.test('validation rejects bad name, email, and short password', async () => {
    await newcomer.call('/auth/register', { method: 'POST', body: { name: 'A', email: 'a@example.com', password }, status: 422 });
    await newcomer.call('/auth/register', { method: 'POST', body: { name: 'Valid Name', email: 'not-an-email', password }, status: 422 });
    await newcomer.call('/auth/register', { method: 'POST', body: { name: 'Valid Name', email: 'short@example.com', password: 'short' }, status: 422 });
  });

  await t.test('register creates donor account (201), blocks role escalation, hashes password', async () => {
    const res = await newcomer.call('/auth/register', {
      method: 'POST',
      body: { name: 'Huzaifa Test', email: '  NewDonor@Example.com  ', password, role: 'coordinator' },
      status: 201,
    });
    assert.equal(res.user.id, 'newdonor@example.com');
    assert.equal(res.user.name, 'Huzaifa Test');
    assert.equal(res.user.role, 'donor');
    assert.ok(res.csrf);
    const stored = await db.collection('users').findOne({ _id: 'newdonor@example.com' });
    assert.equal(stored.role, 'donor');
    assert.notEqual(stored.passwordHash, password);
    assert.match(stored.passwordHash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
    // New donor cannot access coordinator endpoints
    await newcomer.call('/check-ins', { status: 403 });
  });

  await t.test('duplicate email returns 409 Conflict', async () => {
    const other = browser();
    await other.call('/auth/register', {
      method: 'POST',
      body: { name: 'Duplicate Donor', email: 'newdonor@example.com', password },
      status: 409,
    });
    await other.call('/auth/register', {
      method: 'POST',
      body: { name: 'Seed Duplicate', email: demoUsers[0].email, password },
      status: 409,
    });
  });

  await t.test('logout and sign back in with newly registered credentials', async () => {
    await newcomer.call('/auth/logout', { method: 'POST', status: 204 });
    await newcomer.call('/pledges', { status: 401 });
    const login = await newcomer.call('/auth/login', {
      method: 'POST',
      body: { email: 'newdonor@example.com', password },
      status: 200,
    });
    assert.equal(login.user.id, 'newdonor@example.com');
    assert.equal(login.user.role, 'donor');
  });

  await t.test('server-side drive search, filters, regex safety, and pagination', async () => {
    const guest = browser();
    const page1 = await guest.call('/drives?page=1');
    assert.equal(page1.drives.length, 6);
    assert.equal(page1.total, 8);
    assert.equal(page1.page, 1);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.summary.hubs, 4);
    assert.equal(page1.summary.pledgedUnits, 2282);

    const page2 = await guest.call('/drives?page=2');
    assert.equal(page2.drives.length, 2);
    assert.equal(page2.page, 2);
    const ids = new Set([...page1.drives, ...page2.drives].map(d => d.id));
    assert.equal(ids.size, 8);

    const byHub = await guest.call('/drives?hub=h12');
    assert.ok(byHub.drives.length > 0 && byHub.drives.every(d => d.hub === 'h12'));
    assert.equal(byHub.summary.pledgedUnits, 2282);

    const byCat = await guest.call('/drives?category=' + encodeURIComponent('Education & Books'));
    assert.ok(byCat.drives.length > 0 && byCat.drives.every(d => d.category === 'Education & Books'));

    await guest.call('/drives?hub=invalid', { status: 422 });
    await guest.call('/drives?category=invalid', { status: 422 });

    // Regex special characters must be escaped safely (no 500 error or unintended wildcard match)
    const regexQuery = await guest.call('/drives?q=' + encodeURIComponent('.*+?^${}()|[]\\'));
    assert.equal(regexQuery.total, 0);
    assert.deepEqual(regexQuery.drives, []);
  });
});
