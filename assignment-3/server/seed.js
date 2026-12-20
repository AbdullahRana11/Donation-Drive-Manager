import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { passwordHash } from './auth.js';
import { connect } from './db.js';
import { HUBS, pktDate } from '../shared/constants.js';

export const demoUsers = [
  { email: 'donor@example.com', name: 'Demo Donor', role: 'donor', env: 'DEMO_DONOR_PASSWORD' },
  { email: 'donor2@example.com', name: 'Second Demo Donor', role: 'donor', env: 'DEMO_SECOND_DONOR_PASSWORD' },
  { email: 'coordinator@example.com', name: 'Demo Coordinator', role: 'coordinator', env: 'DEMO_COORDINATOR_PASSWORD' },
];

export async function seed(client, db, env = process.env) {
  const users = db.collection('users');
  for (const { email, name, role, env: key } of demoUsers) {
    if (await users.findOne({ _id: email }, { projection: { _id: 1 } })) continue;
    if (!env[key] || env[key].length < 12 || env[key].length > 128) throw new Error('Set ' + key + ' to 12–128 characters.');
    await users.updateOne({ _id: email }, {
      $setOnInsert: { name, role, passwordHash: await passwordHash(env[key]) },
    }, { upsert: true });
  }

  const fixtures = JSON.parse(await readFile(new URL('./fixtures.json', import.meta.url), 'utf8'));
  const byName = new Map(HUBS.map(({ id, name }) => [name, id]));
  await client.withSession(session => session.withTransaction(async () => {
    const drives = db.collection('drives');
    if (await drives.findOne({ _id: fixtures.drives[0].id }, { session })) return;
    const now = new Date();
    const seedDrives = fixtures.drives.map(({ id, title, category, hub, targetUnits, pledgedUnits,
      unitName, unitWeightKg, urgency, baseUrgency, qualityRule }, index) => ({
      _id: id, title, category, hub: byName.get(hub), targetUnits, unitName, unitWeightKg,
      priority: baseUrgency || urgency, qualityRule, deadline: pktDate(30 + index), createdAt: now,
      openingUnits: pledgedUnits - fixtures.pledges.filter(pledge => pledge.driveId === id)
        .reduce((total, pledge) => total + pledge.quantity, 0),
    }));
    const hubs = new Map(seedDrives.map(drive => [drive._id, drive.hub]));
    await drives.insertMany(seedDrives, { session });
    await db.collection('pledges').insertMany(fixtures.pledges.map(({ id, driveId, quantity, slot }) => ({
      _id: id, owner: null, driveId, hub: hubs.get(driveId), name: 'Sample booking',
      email: 'sample@example.com', phone: '0300-0000000', donorType: 'Individual', organization: '',
      quantity, date: pktDate(1), slot, surplus: false, attested: true, status: 'reserved', createdAt: now,
    })), { session });
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { client, db } = await connect();
  try {
    await seed(client, db);
    console.log('Demo drives, bookings and accounts are ready.');
  } finally {
    await client.close();
  }
}
