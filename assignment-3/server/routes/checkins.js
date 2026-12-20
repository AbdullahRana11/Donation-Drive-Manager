import express from 'express';
import { HUB_BY_ID } from '../../shared/constants.js';
import { requireCoordinator, requireCsrf, requireUser } from '../auth.js';
import { record } from '../registry.js';
import { HttpError } from '../rules.js';

export function checkinsRouter({ db }) {
  const router = express.Router();
  router.use(requireUser, requireCoordinator);

  router.get('/', async (req, res) => {
    const filter = { owner: { $ne: null } };
    if (req.query.hub) {
      if (typeof req.query.hub !== 'string' || !Object.hasOwn(HUB_BY_ID, req.query.hub)) throw new HttpError(422, 'Choose a hub.');
      filter.hub = req.query.hub;
    }
    const queue = await db.collection('pledges').find(filter, {
      projection: { name: 1, driveId: 1, hub: 1, date: 1, slot: 1, quantity: 1, status: 1, receivedAt: 1 },
    }).sort({ date: 1, slot: 1, _id: 1 }).toArray();
    res.json({ queue: queue.map(record) });
  });

  router.patch('/:id', requireCsrf, async (req, res) => {
    if (req.body.status !== 'received') throw new HttpError(422, 'Check-in status must be received.');
    const { id } = req.params;
    const filter = { _id: id, owner: { $ne: null } };
    const receivedAt = new Date();
    const pledge = await db.collection('pledges').findOneAndUpdate({ ...filter, status: 'reserved' },
      { $set: { status: 'received', receivedAt, receivedBy: req.session.user.id } }, { returnDocument: 'after' });
    if (!pledge) {
      if (!await db.collection('pledges').findOne(filter, { projection: { _id: 1 } })) throw new HttpError(404, 'Pledge not found.');
      throw new HttpError(409, 'This pledge has already been checked in.');
    }
    res.json({ id, status: 'received', receivedAt });
  });

  return router;
}
