import { randomUUID } from 'node:crypto';
import { isFuture, PICKUP_MIN_KG, pledgeWeightKg, WINDOWS } from '../shared/constants.js';
import { bookingInput, donorInput, HttpError } from './rules.js';

export const reference = prefix => prefix + '-' + randomUUID().slice(0, 13).replace('-', '').toUpperCase();

export function record({ _id, ...fields }) { return { id: _id, ...fields }; }

export async function listDrives(db) {
  const totals = await db.collection('pledges').aggregate([
    { $group: { _id: '$driveId', units: { $sum: '$quantity' },
      received: { $sum: { $cond: [{ $eq: ['$status', 'received'] }, '$quantity', 0] } } } },
  ]).toArray();
  const byDrive = new Map(totals.map(total => [total._id, total]));
  return (await db.collection('drives').find().sort({ createdAt: 1, _id: 1 }).toArray()).map(drive => ({
    ...record(drive),
    pledgedUnits: drive.openingUnits + (byDrive.get(drive._id)?.units || 0),
    receivedUnits: byDrive.get(drive._id)?.received || 0,
  }));
}

export async function windowCounts(db, hub, date, exclude, session) {
  const match = { hub, date };
  if (exclude) match._id = { $ne: exclude };
  const counts = await db.collection('pledges').aggregate([
    { $match: match },
    { $group: { _id: '$slot', count: { $sum: 1 } } },
  ], { session }).toArray();
  const bySlot = new Map(counts.map(entry => [entry._id, entry.count]));
  return WINDOWS.map(slot => ({
    slot, booked: bySlot.get(slot) || 0, capacity: 2, past: !isFuture(date, slot),
  }));
}

async function checkBooking(db, drive, input, exclude, session) {
  if (drive.closed === true) {
    throw new HttpError(409, 'This drive is closed to new pledges.');
  }
  if (input.date > drive.deadline || !isFuture(input.date, input.slot)) {
    throw new HttpError(422, 'Choose a future window on or before the drive deadline.');
  }
  const filter = { driveId: drive._id };
  if (exclude) filter._id = { $ne: exclude };
  const [totals] = await db.collection('pledges').aggregate([
    { $match: filter },
    { $group: { _id: null, units: { $sum: '$quantity' } } },
  ], { session }).toArray();
  const remaining = Math.max(0, drive.targetUnits - drive.openingUnits - (totals?.units || 0));
  if (!input.surplus && input.quantity > remaining) {
    throw new HttpError(409, 'Only ' + remaining + ' units remain. Adjust the quantity or allow a surplus.');
  }
  const windows = await windowCounts(db, drive.hub, input.date, exclude, session);
  if (windows.find(item => item.slot === input.slot).booked >= 2) {
    const suggestion = windows.find(item => item.slot > input.slot && item.booked < 2 && !item.past)?.slot;
    throw new HttpError(409, 'That collection window is full.', { nextSlot: suggestion || null });
  }
}

export async function changePledge(client, db, user, action, input, id) {
  const pledges = db.collection('pledges');
  const drives = db.collection('drives');
  const booking = action === 'delete' ? null : bookingInput(input);
  const details = action === 'create' ? donorInput(input) : null;
  const newId = action === 'create' ? reference('PLG') : id;
  return client.withSession(session => session.withTransaction(async () => {
    const owned = { _id: id, owner: user.id };
    const previous = action === 'create' ? null : await pledges.findOne(owned, { session });
    if (action !== 'create' && !previous) throw new HttpError(404, 'Pledge not found.');
    if (previous?.status === 'received') throw new HttpError(409, 'A received pledge is locked.');
    const driveId = previous?.driveId ?? input.driveId;
    if (typeof driveId !== 'string') throw new HttpError(422, 'Choose a drive.');
    const drive = await drives.findOne({ _id: driveId }, { session });
    if (!drive) throw new HttpError(404, 'Drive not found.');

    // A shared write for each hub serializes capacity and quantity checks.
    await db.collection('hubs').updateOne({ _id: drive.hub }, { $inc: { revision: 1 } }, { session });
    const pickup = previous
      ? await db.collection('pickups').findOne({ pledgeId: previous._id }, { session })
      : null;
    if (pickup && pickup.status !== 'requested') {
      throw new HttpError(409, 'This pledge cannot be changed after its pickup has been scheduled or collected.');
    }
    if (action === 'delete') {
      await pledges.deleteOne(owned, { session });
      if (pickup) await db.collection('pickups').deleteOne({ _id: pickup._id }, { session });
      return;
    }
    await checkBooking(db, drive, booking, previous?._id, session);
    if (previous) {
      if (pickup) {
        const nextWeightKg = pledgeWeightKg(booking.quantity, drive.unitWeightKg);
        if (nextWeightKg < PICKUP_MIN_KG) {
          throw new HttpError(409, `Cannot reduce pledge weight below ${PICKUP_MIN_KG} kg while a pickup is requested.`);
        }
        await db.collection('pickups').updateOne(
          { _id: pickup._id },
          { $set: { weightKg: nextWeightKg, updatedAt: new Date() } },
          { session },
        );
      }
      await pledges.updateOne(owned, { $set: booking }, { session });
      return record({ ...previous, ...booking });
    }
    const pledge = {
      _id: newId, owner: user.id, driveId, hub: drive.hub, ...details, ...booking,
      status: 'reserved', createdAt: new Date(),
    };
    await pledges.insertOne(pledge, { session });
    return record(pledge);
  }));
}
