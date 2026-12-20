import express from 'express';
import { requireCoordinator, requireCsrf, requireUser } from '../auth.js';
import { listDrives, record, reference } from '../registry.js';
import { driveInput } from '../rules.js';

export function drivesRouter({ db }) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    res.json({ drives: await listDrives(db) });
  });

  router.post('/', requireUser, requireCsrf, requireCoordinator, async (req, res) => {
    const drive = { _id: reference('DRV'), ...driveInput(req.body), openingUnits: 0, createdAt: new Date() };
    await db.collection('drives').insertOne(drive);
    res.status(201).json({ drive: record(drive) });
  });

  return router;
}
