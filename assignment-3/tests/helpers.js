import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../server/app.js';
import { initialize } from '../server/db.js';
import { demoUsers, seed } from '../server/seed.js';

export async function startTestApp(t, dbName, { reseed = false } = {}) {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.0.17' }, replSet: { count: 1 } });
  t.after(() => mongo.stop());
  const client = new MongoClient(mongo.getUri());
  await client.connect();
  t.after(() => client.close());
  const db = client.db(dbName);
  await initialize(db);
  const secrets = Object.fromEntries(demoUsers.map(user => [user.env, randomBytes(16).toString('hex')]));
  await seed(client, db, secrets);
  if (reseed) await seed(client, db, secrets);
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
    return {
      call,
      login: (account, password = secrets[account.env], status = 200) =>
        call('/auth/login', { method: 'POST', body: { email: account.email, password }, status }),
    };
  }

  return { db, secrets, browser };
}
