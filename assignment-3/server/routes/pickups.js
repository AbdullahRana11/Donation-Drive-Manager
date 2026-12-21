import express from 'express';
import { HUB_BY_ID, PICKUP_MIN_KG, PICKUP_STATUSES, pledgeWeightKg } from '../../shared/constants.js';
import { requireCoordinator, requireCsrf, requireUser } from '../auth.js';
import { record, reference } from '../registry.js';
import { HttpError, pickupDispatchInput, pickupInput } from '../rules.js';

const NEXT_STATUS = {
  requested: 'scheduled',
  scheduled: 'collected',
  collected: null,
};

export function pickupsRouter({ db }) {
  const router = express.Router();
  router.use(requireUser);

  router.get('/', async (req, res) => {
    const isCoordinator = req.session.user.role === 'coordinator';
    const filter = isCoordinator ? {} : { owner: req.session.user.id };

    if (req.query.status) {
      if (typeof req.query.status !== 'string' || !PICKUP_STATUSES.includes(req.query.status)) {
        throw new HttpError(422, 'Choose a valid pickup status.');
      }
      filter.status = req.query.status;
    }
    if (isCoordinator && req.query.hub) {
      if (typeof req.query.hub !== 'string' || !Object.hasOwn(HUB_BY_ID, req.query.hub)) {
        throw new HttpError(422, 'Choose a valid hub.');
      }
      filter.hub = req.query.hub;
    }

    const pickups = await db.collection('pickups').find(filter).sort({ createdAt: -1, _id: -1 }).toArray();
    res.json({ pickups: pickups.map(record) });
  });

  router.post('/', requireCsrf, async (req, res) => {
    const details = pickupInput(req.body);
    const pledge = await db.collection('pledges').findOne({ _id: details.pledgeId, owner: req.session.user.id });
    if (!pledge) throw new HttpError(404, 'Pledge not found.');
    if (pledge.status !== 'reserved') throw new HttpError(409, 'Pickup can only be requested for reserved pledges.');

    const drive = await db.collection('drives').findOne({ _id: pledge.driveId });
    if (!drive) throw new HttpError(404, 'Drive not found.');

    const weightKg = pledgeWeightKg(pledge.quantity, drive.unitWeightKg);
    if (weightKg < PICKUP_MIN_KG) {
      throw new HttpError(422, `Pickup requests require at least ${PICKUP_MIN_KG} kg total pledge weight.`);
    }

    const now = new Date();
    const pickup = {
      _id: reference('PKP'),
      pledgeId: pledge._id,
      owner: req.session.user.id,
      driveId: drive._id,
      hub: drive.hub,
      weightKg,
      address: details.address,
      area: details.area,
      contactPhone: details.contactPhone,
      notes: details.notes,
      status: 'requested',
      volunteerName: '',
      dispatchNote: '',
      createdAt: now,
      updatedAt: now,
    };
    try {
      await db.collection('pickups').insertOne(pickup);
    } catch (error) {
      if (error?.code === 11000) throw new HttpError(409, 'A pickup request already exists for this pledge.');
      throw error;
    }
    res.status(201).json({ pickup: record(pickup) });
  });

  router.patch('/:id', requireCsrf, requireCoordinator, async (req, res) => {
    const update = pickupDispatchInput(req.body);
    const current = await db.collection('pickups').findOne({ _id: req.params.id });
    if (!current) throw new HttpError(404, 'Pickup request not found.');
    if (NEXT_STATUS[current.status] !== update.status) {
      throw new HttpError(409, `Cannot move pickup from ${current.status} to ${update.status}.`);
    }
    const fields = {
      status: update.status,
      updatedAt: new Date(),
    };
    if (req.body.volunteerName !== undefined) fields.volunteerName = update.volunteerName;
    if (req.body.dispatchNote !== undefined) fields.dispatchNote = update.dispatchNote;

    const updated = await db.collection('pickups').findOneAndUpdate(
      { _id: req.params.id, status: current.status },
      { $set: fields },
      { returnDocument: 'after' },
    );
    if (!updated) throw new HttpError(409, 'Pickup status was changed by another request. Refresh and try again.');
    res.json({ pickup: record(updated) });
  });

  return router;
}
