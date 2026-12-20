import express from 'express';
import { HUBS, HUB_BY_ID } from '../../shared/constants.js';
import { windowCounts } from '../registry.js';
import { dateField, HttpError } from '../rules.js';

export function hubsRouter({ db }) {
  const router = express.Router();

  router.get('/', (req, res) => res.json({ hubs: HUBS }));

  router.get('/:hub/windows', async (req, res) => {
    if (!Object.hasOwn(HUB_BY_ID, req.params.hub)) throw new HttpError(404, 'Hub not found.');
    const date = dateField(req.query.date);
    const exclude = typeof req.query.pledge === 'string' && req.session.user
      ? await db.collection('pledges').findOne({ _id: req.query.pledge, owner: req.session.user.id })
      : null;
    res.json({ windows: await windowCounts(db, req.params.hub, date, exclude?._id) });
  });

  return router;
}
