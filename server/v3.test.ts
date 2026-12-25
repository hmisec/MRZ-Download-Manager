import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getDiskSpaceInfo, canFitDownload } from './disk_monitor.ts';
import { applyNamingTemplate, evaluateDownloadStrategy } from './smart_engine.ts';
import { LocalControlApiManager } from './local_api.ts';
import { DownloadEngine } from './download_engine.ts';
import { DATA_ROOT } from './database_manager.ts';
import { grabPublicLinks } from './link_grabber.ts';

test('Smart Engine chooses single, segmented, deferred, and safe fallback strategies', () => {
  const healthyDisk = {
    availableBytes: 5 * 1024 * 1024 * 1024,
    totalBytes: 10 * 1024 * 1024 * 1024,
    usedBytes: 5 * 1024 * 1024 * 1024,
    usedPercent: 50,
    lowSpaceWarning: false,
    path: '/tmp',
  };

  // Small file -> single connection, high priority
  const small = evaluateDownloadStrategy({
    fileSizeBytes: 256 * 1024,
    supportsRange: true,
    recentFailures: 0,
    activeDownloads: 0,
    maxConfiguredConnections: 8,
    disk: healthyDisk,
    bandwidthLimitBps: 0,
  });
  assert.equal(small.strategy, 'single');
  assert.equal(small.recommendedConnections, 1);
  assert.equal(small.queuePriority, 'high');

  // Large file -> segmented, lower default priority
  const large = evaluateDownloadStrategy({
    fileSizeBytes: 120 * 1024 * 1024,
    supportsRange: true,
    recentFailures: 0,
    activeDownloads: 0,
    maxConfiguredConnections: 12,
    disk: healthyDisk,
    bandwidthLimitBps: 0,
  });
  assert.equal(large.strategy, 'segmented');
  assert.equal(large.recommendedConnections, 8);
  assert.equal(large.queuePriority, 'low');

  // Server without Range -> single, no unsafe resume
  const noRange = evaluateDownloadStrategy({
    fileSizeBytes: 10 * 1024 * 1024,
    supportsRange: false,
    recentFailures: 0,
    activeDownloads: 0,
    maxConfiguredConnections: 8,
    disk: healthyDisk,
    bandwidthLimitBps: 0,
  });
  assert.equal(noRange.strategy, 'single');
  assert.equal(noRange.allowResume, false);

  // Insufficient disk -> deferred safely
  const tightDisk = { ...healthyDisk, availableBytes: 10 * 1024 * 1024, lowSpaceWarning: true };
  const deferred = evaluateDownloadStrategy({
    fileSizeBytes: 50 * 1024 * 1024,
    supportsRange: true,
    recentFailures: 0,
    activeDownloads: 0,
    maxConfiguredConnections: 8,
    disk: tightDisk,
    bandwidthLimitBps: 0,
  });
  assert.equal(deferred.strategy, 'deferred');
  assert.equal(deferred.diskSafe, false);

  // Recent failures -> capped concurrency & higher retries
  const flaky = evaluateDownloadStrategy({
    fileSizeBytes: 20 * 1024 * 1024,
    supportsRange: true,
    recentFailures: 3,
    activeDownloads: 0,
    maxConfiguredConnections: 8,
    disk: healthyDisk,
    bandwidthLimitBps: 0,
  });
  assert.ok(flaky.recommendedConnections <= 2);
  assert.ok(flaky.retryMaxAttempts >= 5);
});

test('Naming templates expand tokens and preserve extension', () => {
  assert.equal(
    applyNamingTemplate('{original}', { originalFilename: 'ubuntu.iso', category: 'Software' }),
    'ubuntu.iso'
  );
  const rendered = applyNamingTemplate('{prefix}{category}_{original}{suffix}', {
    originalFilename: 'report.pdf',
    category: 'Documents',
    prefix: 'mrz_',
    suffix: '_v3',
  });
  assert.equal(rendered, 'mrz_Documents_report_v3.pdf');

  const withDate = applyNamingTemplate('{date}_{original}.{ext}', {
    originalFilename: 'photo.png',
    category: 'Pictures',
  });
  assert.match(withDate, /^\d{4}-\d{2}-\d{2}_photo\.png$/);
});

test('Disk space monitor returns non-negative real filesystem metrics', () => {
  const info = getDiskSpaceInfo();
  assert.ok(info.totalBytes >= 0);
  assert.ok(info.availableBytes >= 0);
  const fit = canFitDownload(1024);
  assert.equal(fit.fits, true);
});

test('Local Control API enforces disabled-by-default, localhost-only, Bearer token, rate limit, and revoke', () => {
  const api = new LocalControlApiManager();

  // Disabled by default
  const d = api.verifyRequest({ authHeader: undefined, ip: '127.0.0.1', method: 'GET', path: '/status' });
  assert.equal(d.allowed, false);
  assert.equal(d.statusCode, 403);

  api.configure({ enabled: true, rateLimitPerMin: 5 });
  const token = api.rotateToken();
  assert.ok(token.startsWith('mrz_'));

  // Non-loopback blocked
  const remote = api.verifyRequest({ authHeader: `Bearer ${token}`, ip: '203.0.113.10', method: 'GET', path: '/status' });
  assert.equal(remote.allowed, false);
  assert.equal(remote.statusCode, 403);

  // Wrong token blocked
  const bad = api.verifyRequest({ authHeader: 'Bearer wrong', ip: '127.0.0.1', method: 'GET', path: '/status' });
  assert.equal(bad.allowed, false);
  assert.equal(bad.statusCode, 401);

  // Valid token allowed (already logged 1 rate-bucket hit from 'bad')
  const ok1 = api.verifyRequest({ authHeader: `Bearer ${token}`, ip: '127.0.0.1', method: 'GET', path: '/status' });
  assert.equal(ok1.allowed, true);

  // Exhaust rate limit
  api.verifyRequest({ authHeader: `Bearer ${token}`, ip: '127.0.0.1', method: 'GET', path: '/status' });
  api.verifyRequest({ authHeader: `Bearer ${token}`, ip: '127.0.0.1', method: 'GET', path: '/status' });
  api.verifyRequest({ authHeader: `Bearer ${token}`, ip: '127.0.0.1', method: 'GET', path: '/status' });
  const throttled = api.verifyRequest({ authHeader: `Bearer ${token}`, ip: '127.0.0.1', method: 'GET', path: '/status' });
  assert.equal(throttled.allowed, false);
  assert.equal(throttled.statusCode, 429);

  // Revoke disables API & clears token
  api.revokeToken();
  const status = api.getStatus();
  assert.equal(status.enabled, false);
  assert.equal(status.hasToken, false);
});

test('Link Grabber blocks SSRF and internal test schemes', async () => {
  const local = await grabPublicLinks('http://127.0.0.1/admin');
  assert.equal(local.links.length, 0);
  assert.ok(local.error);

  const internal = await grabPublicLinks('mrz-test://range-basic');
  assert.equal(internal.links.length, 0);
  assert.ok(internal.error);
});

test('DownloadEngine V3 supports bulk dedup, mirrors, timeline, duplicate groups, and credential-free export', async () => {
  const engine = new DownloadEngine();
  engine.db.getState().downloads = [];
  try {
    const bulk = await engine.bulkAddDownloads([
      { url: 'mrz-test://range-archive', startImmediately: false },
      { url: 'mrz-test://range-archive', startImmediately: false }, // duplicate in batch
      { url: 'http://127.0.0.1/secret.zip', startImmediately: false }, // SSRF blocked
    ]);
    assert.equal(bulk.added.length, 1);
    assert.equal(bulk.skippedDuplicates.length, 1);
    assert.equal(bulk.invalid.length, 1);

    const item = bulk.added[0];
    assert.ok((item.timeline || []).some((e) => e.type === 'created'));

    const mirror = await engine.addMirror(item.id, 'mrz-test://single-only');
    assert.ok(mirror);
    const switched = await engine.switchMirror(item.id, mirror!.id);
    assert.equal(switched?.url, 'mrz-test://single-only');
    assert.ok((switched?.timeline || []).some((e) => e.type === 'mirror_switched'));

    // Duplicate group detection by identical actual SHA-256
    const fakeHash = 'a'.repeat(64);
    engine.db.getState().downloads.push(
      { ...item, id: 'dup-1', status: 'Completed', actualSha256: fakeHash, downloadedBytes: 100 },
      { ...item, id: 'dup-2', status: 'Completed', actualSha256: fakeHash, downloadedBytes: 100 }
    );
    const groups = engine.getDuplicateGroups();
    assert.ok(groups.some((g) => g.sha256 === fakeHash && g.files.length === 2));

    // Export strips embedded URL credentials
    engine.db.getState().downloads.push({ ...item, id: 'cred-1', url: 'https://user:pass@example.com/file.zip' });
    const exported = engine.exportTasks();
    const credTask = exported.tasks.find((t) => t.url.includes('example.com/file.zip'));
    assert.ok(credTask);
    assert.equal(credTask!.url, 'https://example.com/file.zip');

    // Network profile apply updates settings
    const applied = engine.applyNetworkProfile('hotspot');
    assert.equal(applied?.id, 'hotspot');
    assert.equal(engine.db.getState().settings.activeNetworkProfileId, 'hotspot');

    const snap = engine.getSnapshot();
    assert.equal(snap.runtimeInfo.version, '0.3.0');
    assert.ok(snap.networkProfiles.length >= 3);
    assert.ok(snap.diskSpace);
    assert.ok(snap.localApi);
  } finally {
    engine.shutdown();
    if (fs.existsSync(DATA_ROOT)) {
      fs.rmSync(DATA_ROOT, { recursive: true, force: true });
    }
  }
});
