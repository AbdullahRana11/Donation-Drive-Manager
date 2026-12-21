import { MongoClient } from 'mongodb';
import { CATEGORIES, DONOR_TYPES, HUBS, PICKUP_MIN_KG, PICKUP_STATUSES, PRIORITIES, WINDOWS } from '../shared/constants.js';

const string = { bsonType: 'string' };
const date = { bsonType: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
const count = { bsonType: 'int', minimum: 0 };
const positive = { ...count, minimum: 1 };
const schema = {
  users: {
    _id: string, name: string, passwordHash: string, role: { enum: ['donor', 'coordinator'] },
  },
  drives: {
    _id: string, title: string, category: { enum: CATEGORIES }, hub: { enum: HUBS.map(hub => hub.id) },
    targetUnits: positive, openingUnits: count, unitName: string,
    unitWeightKg: { bsonType: ['double', 'int'], minimum: 0.01 },
    priority: { enum: PRIORITIES }, deadline: date, qualityRule: string, createdAt: { bsonType: 'date' },
  },
  pledges: {
    _id: string, owner: { bsonType: ['string', 'null'] }, driveId: string, hub: string,
    name: string, email: string, phone: string, donorType: { enum: DONOR_TYPES },
    organization: string, attested: { enum: [true] }, quantity: positive, date,
    slot: { enum: WINDOWS }, surplus: { bsonType: 'bool' },
    status: { enum: ['reserved', 'received'] }, createdAt: { bsonType: 'date' },
  },
  hubs: { _id: string, revision: count },
  pickups: {
    _id: string, pledgeId: string, owner: string, driveId: string,
    hub: { enum: HUBS.map(hub => hub.id) },
    weightKg: { bsonType: ['double', 'int'], minimum: PICKUP_MIN_KG },
    address: string, area: string, contactPhone: string, notes: string,
    status: { enum: PICKUP_STATUSES },
    volunteerName: string, dispatchNote: string,
    createdAt: { bsonType: 'date' }, updatedAt: { bsonType: 'date' },
  },
};

export async function initialize(db) {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(item => item.name));
  for (const [name, properties] of Object.entries(schema)) {
    if (!existing.has(name)) {
      await db.createCollection(name, {
        validator: { $jsonSchema: { bsonType: 'object', required: Object.keys(properties), properties } },
      });
    }
  }
  await db.collection('pledges').createIndexes([
    { key: { owner: 1, createdAt: -1 } },
    { key: { driveId: 1 } },
    { key: { hub: 1, date: 1, slot: 1 } },
  ]);
  await db.collection('pickups').createIndexes([
    { key: { pledgeId: 1 }, unique: true },
    { key: { owner: 1, createdAt: -1 } },
    { key: { hub: 1, status: 1 } },
  ]);
  for (const { id } of HUBS) {
    await db.collection('hubs').updateOne({ _id: id }, { $setOnInsert: { revision: 0 } }, { upsert: true });
  }
}

export async function connect() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Set MONGODB_URI in .env before starting AMANAT.');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'amanat_assignment3');
    await initialize(db);
    return { client, db };
  } catch (error) {
    await client.close();
    throw error;
  }
}
