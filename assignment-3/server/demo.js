import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connect } from './db.js';
import { demoUsers, seed } from './seed.js';
import { start } from './start.js';

const values = {
  SESSION_SECRET: randomBytes(32).toString('hex'),
  ...Object.fromEntries(demoUsers.map(account => [account.env, randomBytes(12).toString('base64url')])),
};
try {
  await writeFile('.env', Object.entries(values).map(([key, value]) => key + '=' + value).join('\n') + '\n',
    { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
process.loadEnvFile('.env');
console.log('Local demo passwords are in .env. Starting MongoDB.');
const dbPath = resolve('.mongo');
await mkdir(dbPath, { recursive: true });
const mongo = await MongoMemoryReplSet.create({
  binary: { version: '8.0.17' },
  instanceOpts: [{ dbPath, port: 27019 }],
  replSet: { name: 'amanat', count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' },
});

try {
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'amanat_local_demo';
  process.env.HOST = '127.0.0.1';
  process.env.SECURE_COOKIES = 'false';
  process.env.TRUST_PROXY = 'false';
  const { client, db } = await connect();
  try {
    await seed(client, db);
  } finally {
    await client.close();
  }
  const app = await start();
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => app.server.close(async () => {
      await app.client.close();
      await mongo.stop({ doCleanup: false, force: false });
    }));
  }
} catch (error) {
  await mongo.stop({ doCleanup: false, force: false });
  throw error;
}
