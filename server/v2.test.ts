import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  isMimeExtensionMismatch,
  resolveInsideDirectory,
  sanitizeExpectedChecksum,
  sanitizeFilename,
  validateDownloadUrl,
  validateNativeMessagingPayload,
} from './security_manager.ts';
import { DownloadEngine } from './download_engine.ts';

async function waitForStatus(engine: DownloadEngine, id: string, targets: string[], timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const item = engine.getSnapshot().downloads.find((d) => d.id === id);
    if (item && targets.includes(item.status)) return item;
    await new Promise((r) => setTimeout(r, 150));
  }
  return engine.getSnapshot().downloads.find((d) => d.id === id);
}

test('Security: blocks unsafe schemes, credentials, loopback, and private IPs', async () => {
  const blocked = [
    'javascript:alert(1)',
    'file:///etc/passwd',
    'http://127.0.0.1/admin',
    'http://localhost:3000/api/state',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.8/secret',
    'https://admin:secret@example.com/file.zip',
  ];
  for (const url of blocked) {
    const res = await validateDownloadUrl(url);
    assert.equal(res.valid, false, `Expected blocked URL: ${url}`);
  }
});

test('Security: preserves Unicode/Turkish filenames and blocks path traversal', () => {
  assert.equal(sanitizeFilename('../../arsiv/mrz-örnek-türkçe.zip'), 'mrz-örnek-türkçe.zip');
  assert.equal(sanitizeFilename('CON.txt'), '_CON.txt');
  assert.throws(() => resolveInsideDirectory('/tmp/mrz-base', '../escape.txt'));
});

test('Security: detects MIME vs extension mismatch and validates SHA-256 / SHA-512 formats', () => {
  assert.equal(isMimeExtensionMismatch('invoice.pdf', 'application/vnd.microsoft.portable-executable'), true);
  assert.equal(isMimeExtensionMismatch('document.pdf', 'application/pdf'), false);
  assert.equal(sanitizeExpectedChecksum('a'.repeat(64))?.algorithm, 'sha256');
  assert.equal(sanitizeExpectedChecksum('b'.repeat(128))?.algorithm, 'sha512');
  assert.equal(sanitizeExpectedChecksum('invalid'), null);
});

test('Native Messaging: rejects disallowed commands and arbitrary filesystem paths', () => {
  assert.equal(validateNativeMessagingPayload({ command: 'exec', url: 'https://example.com' }).valid, false);
  assert.equal(validateNativeMessagingPayload({ command: 'add_download', url: 'https://example.com/a.zip', path: 'C:\\Windows' }).valid, false);
  assert.equal(validateNativeMessagingPayload({ command: 'add_download', url: 'https://example.com/a.zip' }).valid, true);
});

test('Download Engine V2: multi-segment Range, single-connection fallback, SHA-256 & SHA-512, duplicates, ETag drift, and link analysis', async () => {
  const engine = new DownloadEngine();
  try {
    // 1. Multi-segment Range download + SHA-256/SHA-512 verification
    const analysis = await engine.analyzeLink('mrz-test://range-archive');
    assert.equal(analysis.valid, true);
    assert.equal(analysis.reachable, true);
    assert.equal(analysis.supportsRange, true);

    const rangeItem = await engine.addDownload({ url: 'mrz-test://range-archive', connections: 8, startImmediately: true });
    const doneRange = await waitForStatus(engine, rangeItem.id, ['Completed', 'Failed']);
    assert.equal(doneRange?.status, 'Completed');
    assert.equal(doneRange?.verificationStatus, 'verified');
    assert.equal(doneRange?.actualSha256?.length, 64);
    assert.equal(doneRange?.actualSha512?.length, 128);

    // 2. Duplicate detection
    const dup = engine.checkDuplicate(doneRange!.filename, doneRange!.totalBytes, doneRange!.actualSha256);
    assert.equal(dup.hasDuplicate, true);
    assert.equal(dup.matchType, 'filename_and_hash');

    // 3. Single-connection fallback when Range unsupported
    const singleItem = await engine.addDownload({ url: 'mrz-test://single-only', connections: 8, startImmediately: true });
    const doneSingle = await waitForStatus(engine, singleItem.id, ['Completed', 'Failed']);
    assert.equal(doneSingle?.status, 'Completed');
    assert.equal(doneSingle?.segments.length, 1);

    // 4. ETag drift protection stops unsafe resume
    const driftItem = await engine.addDownload({ url: 'mrz-test://changed-resource', connections: 4, startImmediately: true });
    const driftRes = await waitForStatus(engine, driftItem.id, ['Failed'], 12000);
    assert.equal(driftRes?.status, 'Failed');
    assert.equal(driftRes?.resourceChanged, true);

    // 5. Expired URL (HTTP 410) fails honestly
    const expiredItem = await engine.addDownload({ url: 'mrz-test://expired-link', startImmediately: true });
    const expiredRes = await waitForStatus(engine, expiredItem.id, ['Failed'], 8000);
    assert.equal(expiredRes?.status, 'Failed');
    assert.equal(expiredRes?.errorCode, 'HTTP_410');

    // 6. Statistics persisted from real completed & failed transfers
    const stats = engine.computeStatistics();
    assert.ok(stats.totalCompletedFiles >= 2);
    assert.ok(stats.failedCount >= 2);

    // Clean up test data
    engine.removeDownload(rangeItem.id, true);
    engine.removeDownload(singleItem.id, true);
    engine.removeDownload(driftItem.id, true);
    engine.removeDownload(expiredItem.id, true);
  } finally {
    engine.shutdown();
    fs.rmSync('data', { recursive: true, force: true });
  }
});
