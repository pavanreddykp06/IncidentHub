import { Router } from 'express';

export function createHealthRouter(isDatabaseReady) {
  const router = Router();

  router.get('/', (_req, res) => {
    const ready = isDatabaseReady();
    res.set('Cache-Control', 'no-store');
    res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
  });

  return router;
}
