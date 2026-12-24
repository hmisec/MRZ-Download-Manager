import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { DownloadEngine } from './server/download_engine.ts';
import { listTestScenarios } from './server/test_server.ts';
import { sanitizeFilename, validateDownloadUrl } from './server/security_manager.ts';

const PORT = Number(process.env.PORT) || 3000;
const engine = new DownloadEngine();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Baseline security headers (CSP-friendly for Vite dev + strict MIME sniffing protection)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // --- MRZ Download Manager REST API ---

  app.get('/api/state', (_req, res) => {
    res.json(engine.getSnapshot());
  });

  app.get('/api/test-scenarios', (_req, res) => {
    res.json({ scenarios: listTestScenarios() });
  });

  app.post('/api/validate-url', async (req, res) => {
    try {
      const url = String(req.body?.url || '');
      const result = await validateDownloadUrl(url);
      res.json(result);
    } catch (err) {
      res.status(400).json({ valid: false, reason: (err as Error).message });
    }
  });

  app.post('/api/downloads', async (req, res) => {
    try {
      const { url, filename, connections, queueId, priority, expectedSha256, startImmediately, perDownloadSpeedLimitKbps } = req.body || {};
      const item = await engine.addDownload({
        url: String(url || ''),
        filename: typeof filename === 'string' && filename.trim() ? filename.trim() : undefined,
        connections: typeof connections === 'number' ? connections : undefined,
        queueId: typeof queueId === 'string' ? queueId : undefined,
        priority: priority === 'high' || priority === 'low' ? priority : 'normal',
        expectedSha256: typeof expectedSha256 === 'string' ? expectedSha256 : null,
        startImmediately: startImmediately !== false,
        perDownloadSpeedLimitKbps: typeof perDownloadSpeedLimitKbps === 'number' ? perDownloadSpeedLimitKbps : 0,
      });
      res.status(201).json(item);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/downloads/:id/pause', (req, res) => {
    const item = engine.pauseDownload(req.params.id);
    if (!item) return res.status(404).json({ error: 'Download not found.' });
    res.json(item);
  });

  app.post('/api/downloads/:id/resume', (req, res) => {
    const restartFresh = Boolean(req.body?.restartFresh);
    const item = engine.resumeDownload(req.params.id, restartFresh);
    if (!item) return res.status(404).json({ error: 'Download not found.' });
    res.json(item);
  });

  app.post('/api/downloads/:id/refresh-url', async (req, res) => {
    try {
      const newUrl = String(req.body?.url || '');
      const item = await engine.refreshDownloadUrl(req.params.id, newUrl);
      if (!item) return res.status(404).json({ error: 'Download not found.' });
      res.json(item);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/downloads/:id/cancel', (req, res) => {
    const item = engine.cancelDownload(req.params.id);
    if (!item) return res.status(404).json({ error: 'Download not found.' });
    res.json(item);
  });

  app.delete('/api/downloads/:id', (req, res) => {
    const deleteFile = req.query.deleteFile === 'true';
    const removed = engine.removeDownload(req.params.id, deleteFile);
    if (!removed) return res.status(404).json({ error: 'Download not found.' });
    res.json({ ok: true });
  });

  app.post('/api/downloads/:id/verify', async (req, res) => {
    try {
      const expectedSha256 = typeof req.body?.expectedSha256 === 'string' ? req.body.expectedSha256 : undefined;
      const record = await engine.verifyDownloadById(req.params.id, expectedSha256);
      if (!record) return res.status(404).json({ error: 'Download not found.' });
      res.json(record);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/downloads/:id/file', (req, res) => {
    const item = engine.db.getState().downloads.find((d) => d.id === req.params.id);
    if (!item || !item.destinationPath || item.status !== 'Completed') {
      return res.status(404).json({ error: 'Completed file not available.' });
    }
    try {
      const safePath = engine.fileManager.assertSafeDownloadPath(item.destinationPath);
      if (!fs.existsSync(safePath)) {
        return res.status(404).json({ error: 'File no longer exists on disk.' });
      }
      const safeName = sanitizeFilename(item.filename);
      const encodedName = encodeURIComponent(safeName);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName.replace(/"/g, '_')}"; filename*=UTF-8''${encodedName}`);
      fs.createReadStream(safePath).pipe(res);
    } catch {
      res.status(403).json({ error: 'Access denied.' });
    }
  });

  app.post('/api/downloads/pause-all', (_req, res) => {
    engine.pauseAll();
    res.json({ ok: true });
  });

  app.post('/api/downloads/resume-all', (_req, res) => {
    engine.resumeAll();
    res.json({ ok: true });
  });

  app.patch('/api/settings', (req, res) => {
    const settings = engine.updateSettings(req.body || {});
    res.json(settings);
  });

  app.post('/api/queues', (req, res) => {
    const { name, maxConcurrent, priorityMode } = req.body || {};
    const queue = engine.createQueue(String(name || ''), Number(maxConcurrent || 2), priorityMode || 'fifo');
    res.status(201).json(queue);
  });

  app.patch('/api/queues/:id', (req, res) => {
    const queue = engine.updateQueue(req.params.id, req.body || {});
    if (!queue) return res.status(404).json({ error: 'Queue not found.' });
    res.json(queue);
  });

  app.patch('/api/categories/:id', (req, res) => {
    const rule = engine.updateCategoryRule(req.params.id, req.body || {});
    if (!rule) return res.status(404).json({ error: 'Category rule not found.' });
    res.json(rule);
  });

  // Frontend serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`MRZ Download Manager server running on http://localhost:${PORT}`);
  });

  const handleExit = () => {
    engine.shutdown();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', handleExit);
  process.on('SIGTERM', handleExit);
}

startServer().catch((err) => {
  console.error('Failed to start MRZ Download Manager server:', err);
  process.exit(1);
});
