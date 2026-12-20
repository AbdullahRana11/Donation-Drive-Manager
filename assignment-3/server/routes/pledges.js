import express from 'express';
import { changePledge, record } from '../registry.js';

export function pledgesRouter({ client, db }) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const pledges = await db.collection('pledges').find({ owner: req.session.user.id }).sort({ createdAt: -1 }).toArray();
    res.json({ pledges: pledges.map(record) });
  });

  router.post('/', async (req, res) => {
    res.status(201).json({ pledge: await changePledge(client, db, req.session.user, 'create', req.body) });
  });

  router.patch('/:id', async (req, res) => {
    res.json({ pledge: await changePledge(client, db, req.session.user, 'edit', req.body, req.params.id) });
  });

  router.delete('/:id', async (req, res) => {
    await changePledge(client, db, req.session.user, 'delete', {}, req.params.id);
    res.status(204).end();
  });

  return router;
}
