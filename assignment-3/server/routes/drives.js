import express from 'express';
import { CATEGORIES, HUB_BY_ID, HUBS, isFuture, WINDOWS } from '../../shared/constants.js';
import { requireCoordinator, requireCsrf, requireUser } from '../auth.js';
import { listDrives, record, reference } from '../registry.js';
import { driveInput, driveUpdateInput, HttpError } from '../rules.js';

const PAGE_SIZE = 6;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isDriveClosed(drive) {
  return drive.closed === true || !isFuture(drive.deadline, WINDOWS.at(-1));
}

export function drivesRouter({ db }) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const allDrives = await listDrives(db);
    const summary = {
      activeDrives: allDrives.filter(drive => !isDriveClosed(drive) && drive.targetUnits > drive.pledgedUnits).length,
      pledgedUnits: allDrives.reduce((sum, drive) => sum + drive.pledgedUnits, 0),
      receivedUnits: allDrives.reduce((sum, drive) => sum + drive.receivedUnits, 0),
      hubs: HUBS.length,
    };

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const hub = typeof req.query.hub === 'string' ? req.query.hub : '';
    const onlyOpen = req.query.onlyOpen === 'true';

    if (category && !CATEGORIES.includes(category)) throw new HttpError(422, 'Choose a valid category.');
    if (hub && !Object.hasOwn(HUB_BY_ID, hub)) throw new HttpError(422, 'Choose a valid hub.');

    const pattern = q ? new RegExp(escapeRegex(q), 'i') : null;
    const filtered = allDrives.filter(drive => {
      if (onlyOpen && isDriveClosed(drive)) return false;
      if (category && drive.category !== category) return false;
      if (hub && drive.hub !== hub) return false;
      if (pattern) {
        const haystack = [drive.id, drive.title, drive.qualityRule, HUB_BY_ID[drive.hub]?.name || ''].join(' ');
        if (!pattern.test(haystack)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const hasPage = req.query.page !== undefined;
    const rawPage = hasPage ? Number.parseInt(req.query.page, 10) : 1;
    const rawLimit = req.query.limit !== undefined ? Number.parseInt(req.query.limit, 10) : PAGE_SIZE;
    const limit = Number.isSafeInteger(rawLimit) ? Math.min(50, Math.max(1, rawLimit)) : PAGE_SIZE;
    const totalPages = hasPage ? Math.max(1, Math.ceil(total / limit)) : 1;
    const page = hasPage && Number.isSafeInteger(rawPage) ? Math.min(totalPages, Math.max(1, rawPage)) : 1;
    const drives = hasPage ? filtered.slice((page - 1) * limit, page * limit) : filtered;

    res.json({ drives, summary, total, page, totalPages });
  });

  router.post('/', requireUser, requireCsrf, requireCoordinator, async (req, res) => {
    const drive = { _id: reference('DRV'), ...driveInput(req.body), openingUnits: 0, createdAt: new Date() };
    await db.collection('drives').insertOne(drive);
    res.status(201).json({ drive: record(drive) });
  });

  router.patch('/:id', requireUser, requireCsrf, requireCoordinator, async (req, res) => {
    const updates = driveUpdateInput(req.body);
    const current = await db.collection('drives').findOne({ _id: req.params.id });
    if (!current) throw new HttpError(404, 'Drive not found.');

    if (updates.targetUnits !== undefined) {
      const [received] = await db.collection('pledges').aggregate([
        { $match: { driveId: current._id, status: 'received' } },
        { $group: { _id: null, units: { $sum: '$quantity' } } },
      ]).toArray();
      const receivedUnits = received?.units || 0;
      if (updates.targetUnits < receivedUnits) {
        throw new HttpError(422, `Target units cannot be less than the ${receivedUnits} units already received.`);
      }
    }

    const updated = await db.collection('drives').findOneAndUpdate(
      { _id: current._id },
      { $set: updates },
      { returnDocument: 'after' },
    );
    res.json({ drive: record(updated) });
  });

  return router;
}
