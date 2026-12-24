import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DownloadItem, VerificationRecord } from './types.ts';
import { DOWNLOADS_ROOT } from './database_manager.ts';
import {
  detectMagicSignature,
  isExecutableFilename,
  resolveInsideDirectory,
  sanitizeExpectedSha256,
} from './security_manager.ts';

export class IntegrityChecker {
  async computeSha256(filePath: string): Promise<{ sha256: string; sizeBytes: number; headerBytes: Buffer }> {
    const safePath = resolveInsideDirectory(DOWNLOADS_ROOT, path.relative(DOWNLOADS_ROOT, filePath));
    const headerBuf = Buffer.alloc(16);
    let headerRead = 0;

    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      let sizeBytes = 0;
      const stream = fs.createReadStream(safePath);

      stream.on('data', (chunk: Buffer | string) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if (headerRead < 16) {
          const take = Math.min(16 - headerRead, buf.length);
          buf.copy(headerBuf, headerRead, 0, take);
          headerRead += take;
        }
        sizeBytes += buf.length;
        hash.update(buf);
      });

      stream.on('error', reject);
      stream.on('end', () => {
        resolve({
          sha256: hash.digest('hex'),
          sizeBytes,
          headerBytes: headerBuf.subarray(0, headerRead),
        });
      });
    });
  }

  async verifyDownload(item: DownloadItem, expectedSha256Override?: string | null): Promise<VerificationRecord> {
    const expectedSha = sanitizeExpectedSha256(expectedSha256Override ?? item.expectedSha256);
    const id = crypto.randomUUID();
    const checkedAt = new Date().toISOString();

    if (!item.destinationPath || !fs.existsSync(item.destinationPath)) {
      return {
        id,
        downloadId: item.id,
        filename: item.filename,
        checkedAt,
        sha256: '',
        expectedSha256: expectedSha,
        checksumMatched: null,
        fileSizeBytes: 0,
        expectedSizeBytes: item.totalBytes,
        sizeMatched: item.totalBytes !== null ? false : null,
        detectedMime: null,
        detectedSignature: null,
        isExecutableWarning: isExecutableFilename(item.filename),
        sourceDomain: item.sourceDomain,
        status: 'missing',
      };
    }

    const { sha256, sizeBytes, headerBytes } = await this.computeSha256(item.destinationPath);
    const { signature, detectedMime } = detectMagicSignature(headerBytes);
    const execWarning =
      isExecutableFilename(item.filename) ||
      (signature !== null && (signature.includes('Executable') || signature.includes('ELF')));

    const sizeMatched = item.totalBytes !== null ? sizeBytes === item.totalBytes : null;
    const checksumMatched = expectedSha ? sha256.toLowerCase() === expectedSha.toLowerCase() : null;

    let status: VerificationRecord['status'] = 'calculated_only';
    if (expectedSha && checksumMatched === false) {
      status = 'mismatch';
    } else if (sizeMatched === false) {
      status = 'mismatch';
    } else if (expectedSha && checksumMatched === true) {
      status = execWarning ? 'warning' : 'verified';
    } else if (execWarning) {
      status = 'warning';
    }

    return {
      id,
      downloadId: item.id,
      filename: item.filename,
      checkedAt,
      sha256,
      expectedSha256: expectedSha,
      checksumMatched,
      fileSizeBytes: sizeBytes,
      expectedSizeBytes: item.totalBytes,
      sizeMatched,
      detectedMime,
      detectedSignature: signature,
      isExecutableWarning: execWarning,
      sourceDomain: item.sourceDomain,
      status,
    };
  }
}
