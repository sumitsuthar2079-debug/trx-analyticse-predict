import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { buildAnalysisPayload } from './shared/patterns.ts';
import { computeChartMetrics } from './shared/wingo.ts';
import type { PrimaryClassification } from './shared/types.ts';
import { TrxDatabase } from './server/db.ts';
import { TrxSyncService } from './server/syncService.ts';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = '0.0.0.0';

async function bootstrap() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  const db = new TrxDatabase();
  const syncService = new TrxSyncService(db);
  syncService.start();

  // API Routes
  app.get('/api/health', (_req, res) => {
    const state = syncService.getDashboardState();
    res.json({
      ok: true,
      connectionState: state.connectionState,
      totalStoredRecords: state.totalStoredRecords,
      serverTimeMs: state.serverTimeMs,
    });
  });

  app.get('/api/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(syncService.getDashboardState());
  });

  app.post('/api/sync', async (_req, res) => {
    try {
      const updatedState = await syncService.syncNow('manual-api');
      res.setHeader('Cache-Control', 'no-store');
      res.json(updatedState);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Sync failed',
      });
    }
  });

  app.get('/api/history', (req, res) => {
    const pageRaw = Number.parseInt(String(req.query.page ?? '1'), 10);
    const pageSizeRaw = Number.parseInt(String(req.query.pageSize ?? '30'), 10);
    const classificationParam = String(req.query.classification ?? 'ALL').toUpperCase();
    const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '';

    const classification: 'ALL' | PrimaryClassification =
      classificationParam === 'BIG' || classificationParam === 'SMALL'
        ? classificationParam
        : 'ALL';

    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
    const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? Math.min(pageSizeRaw, 100) : 30;

    const result = db.getHistoryPage({
      page,
      pageSize,
      classification,
      search,
    });

    const state = syncService.getDashboardState();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ...result,
      lastSuccessfulSyncMs: state.lastSuccessfulSyncMs,
    });
  });

  app.get('/api/charts', (req, res) => {
    const windowParam = String(req.query.window ?? '30').toLowerCase();
    let limit: number | null = 30;
    if (windowParam === 'all') {
      limit = null;
    } else {
      const parsed = Number.parseInt(windowParam, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        limit = Math.min(parsed, 1000);
      }
    }

    const records = db.getRecentSettledRecords(limit);
    const analytics = computeChartMetrics(records);
    res.setHeader('Cache-Control', 'no-store');
    res.json(analytics);
  });

  app.get('/api/analysis', (_req, res) => {
    const records = db.getRecentSettledRecords(500);
    const state = syncService.getDashboardState();
    const analysis = buildAnalysisPayload(records, state.lastHistorySyncMs);
    res.setHeader('Cache-Control', 'no-store');
    res.json(analysis);
  });

  app.get('/api/blockchain', (req, res) => {
    const limitRaw = Number.parseInt(String(req.query.limit ?? '8'), 10);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 30) : 8;
    const state = syncService.getDashboardState();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      network: 'TRON Mainnet',
      lastTronSyncMs: state.lastTronSyncMs,
      blocks: db.getTrackedTronBlocks(limit),
    });
  });

  app.get('/api/notifications', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      notifications: db.getUnacknowledgedNotifications(10),
    });
  });

  app.post('/api/notifications/:id/ack', (req, res) => {
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID' });
      return;
    }
    const ok = db.acknowledgeNotification(id);
    res.json({ ok });
  });

  app.get('/api/sync-logs', (req, res) => {
    const limitRaw = Number.parseInt(String(req.query.limit ?? '20'), 10);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 20;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      logs: db.getRecentSyncLogs(limit),
    });
  });

  // Frontend middleware / static build
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(path.join(distDir, 'index.html'))) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`TRX ANALYTICS server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    syncService.stop();
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
