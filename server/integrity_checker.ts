import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DownloadItem, VerificationRecord } from './types.ts';
import { DOWNLOADS_ROOT } from './database_manager.ts';
import {
  detectMagicSignature,
  isExecutableFilename,
  isMimeExtensionMismatch,
  resolveInsideDirectory,
  sanitizeExpectedChecksum,
} from './security_manager.ts';

export class IntegrityChecker {
  async computeChecksums(filePath: string): Promise<{
    sha256: string;
    sha512: string;
    sizeBytes: number;
    headerBytes: Buffer;
  }> {
    const safePath = resolveInsideDirectory(DOWNLOADS_ROOT, path.relative(DOWNLOADS_ROOT, filePath));
    const headerBuf = Buffer.alloc(16);
    let headerRead = 0;

    return new Promise((resolve, reject) => {
      const hash256 = crypto.createHash('sha256');
      const hash512 = crypto.createHash('sha512');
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
        hash256.update(buf);
        hash512.update(buf);
      });

      stream.on('error', reject);
      stream.on('end', () => {
        resolve({
          sha256: hash256.digest('hex'),
          sha512: hash512.digest('hex'),
          sizeBytes,
          headerBytes: headerBuf.subarray(0, headerRead),
        });
      });
    });
  }

  async verifyDownload(item: DownloadItem, expectedChecksumOverride?: string | null): Promise<VerificationRecord> {
    const parsedExpected = sanitizeExpectedChecksum(expectedChecksumOverride ?? item.expectedSha256);
    const id = crypto.randomUUID();
    const checkedAt = new Date().toISOString();

    if (!item.destinationPath || !fs.existsSync(item.destinationPath)) {
      return {
        id,
        downloadId: item.id,
        filename: item.filename,
        checkedAt,
        sha256: '',
        sha512: '',
        expectedChecksum: parsedExpected?.value ?? null,
        expectedAlgorithm: parsedExpected?.algorithm ?? null,
        checksumMatched: null,
        fileSizeBytes: 0,
        expectedSizeBytes: item.totalBytes,
        sizeMatched: item.totalBytes !== null ? false : null,
        declaredMime: item.mimeType || null,
        detectedMime: null,
        detectedSignature: null,
        mimeMismatchWarning: false,
        isExecutableWarning: isExecutableFilename(item.filename),
        digitalSignatureStatus: 'not_available_in_preview',
        antivirusScanStatus: 'not_scanned_in_preview',
        sourceDomain: item.sourceDomain,
        status: 'missing',
      };
    }

    const { sha256, sha512, sizeBytes, headerBytes } = await this.computeChecksums(item.destinationPath);
    const { signature, detectedMime } = detectMagicSignature(headerBytes);
    const execWarning =
      isExecutableFilename(item.filename) ||
      (signature !== null && (signature.includes('Executable') || signature.includes('ELF')));
    const mimeMismatch = isMimeExtensionMismatch(item.filename, detectedMime);

    const sizeMatched = item.totalBytes !== null ? sizeBytes === item.totalBytes : null;
    let checksumMatched: boolean | null = null;
    if (parsedExpected) {
      checksumMatched =
        parsedExpected.algorithm === 'sha512'
          ? sha512.toLowerCase() === parsedExpected.value
          : sha256.toLowerCase() === parsedExpected.value;
    }

    let status: VerificationRecord['status'] = 'calculated_only';
    if (parsedExpected && checksumMatched === false) {
      status = 'mismatch';
    } else if (sizeMatched === false) {
      status = 'mismatch';
    } else if (execWarning || mimeMismatch) {
      status = 'warning';
    } else if (parsedExpected && checksumMatched === true) {
      status = 'verified';
    }

    return {
      id,
      downloadId: item.id,
      filename: item.filename,
      checkedAt,
      sha256,
      sha512,
      expectedChecksum: parsedExpected?.value ?? null,
      expectedAlgorithm: parsedExpected?.algorithm ?? null,
      checksumMatched,
      fileSizeBytes: sizeBytes,
      expectedSizeBytes: item.totalBytes,
      sizeMatched,
      declaredMime: item.mimeType || null,
      detectedMime,
      detectedSignature: signature,
      mimeMismatchWarning: mimeMismatch,
      isExecutableWarning: execWarning,
      digitalSignatureStatus: 'not_available_in_preview',
      antivirusScanStatus: 'not_scanned_in_preview',
      sourceDomain: item.sourceDomain,
      status,
    };
  }
}
