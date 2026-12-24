import fs from 'node:fs';
import path from 'node:path';
import type { CategoryRule, DownloadCategory, SegmentState } from './types.ts';
import { DOWNLOADS_ROOT, TEMP_SEGMENTS_ROOT } from './database_manager.ts';
import { resolveInsideDirectory, sanitizeFilename } from './security_manager.ts';

export class FileManager {
  getCategoryFolder(category: DownloadCategory, rules: CategoryRule[], autoOrganize: boolean): string {
    if (!autoOrganize) {
      fs.mkdirSync(DOWNLOADS_ROOT, { recursive: true });
      return DOWNLOADS_ROOT;
    }
    const rule = rules.find((r) => r.category === category && r.enabled);
    const safeFolder = sanitizeFilename(rule?.folderName || category, 'Other');
    const dir = resolveInsideDirectory(DOWNLOADS_ROOT, safeFolder);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  getUniqueDestinationPath(dir: string, filename: string): { path: string; filename: string } {
    const safeName = sanitizeFilename(filename);
    const ext = path.extname(safeName);
    const base = path.basename(safeName, ext);
    let candidateName = safeName;
    let candidatePath = resolveInsideDirectory(dir, candidateName);
    let counter = 1;

    while (fs.existsSync(candidatePath) && counter < 1000) {
      candidateName = `${base} (${counter})${ext}`;
      candidatePath = resolveInsideDirectory(dir, candidateName);
      counter += 1;
    }

    return { path: candidatePath, filename: candidateName };
  }

  getSegmentTempPath(downloadId: string, segmentIndex: number): string {
    const safeId = downloadId.replace(/[^a-zA-Z0-9_-]/g, '');
    const folder = resolveInsideDirectory(TEMP_SEGMENTS_ROOT, safeId);
    fs.mkdirSync(folder, { recursive: true });
    return resolveInsideDirectory(folder, `seg-${segmentIndex}.part`);
  }

  getVerifiedSegmentBytes(segment: SegmentState): number {
    try {
      if (!fs.existsSync(segment.tempFile)) return 0;
      const stat = fs.statSync(segment.tempFile);
      if (segment.endByte >= segment.startByte) {
        const expectedMax = segment.endByte - segment.startByte + 1;
        return Math.min(stat.size, expectedMax);
      }
      return stat.size;
    } catch {
      return 0;
    }
  }

  async mergeSegments(segments: SegmentState[], destinationPath: string): Promise<void> {
    const resolvedDest = resolveInsideDirectory(DOWNLOADS_ROOT, path.relative(DOWNLOADS_ROOT, destinationPath));
    fs.mkdirSync(path.dirname(resolvedDest), { recursive: true });

    const tmpDest = `${resolvedDest}.mrz-merging`;
    const sorted = [...segments].sort((a, b) => a.index - b.index);

    await new Promise<void>((resolve, reject) => {
      const writeStream = fs.createWriteStream(tmpDest);
      writeStream.on('error', reject);

      const appendNext = (i: number) => {
        if (i >= sorted.length) {
          writeStream.end(() => resolve());
          return;
        }
        const seg = sorted[i];
        if (!fs.existsSync(seg.tempFile)) {
          writeStream.destroy();
          reject(new Error(`Missing segment file for part ${seg.index + 1}.`));
          return;
        }
        const readStream = fs.createReadStream(seg.tempFile);
        readStream.on('error', (err) => {
          writeStream.destroy();
          reject(err);
        });
        readStream.on('end', () => appendNext(i + 1));
        readStream.pipe(writeStream, { end: false });
      };

      appendNext(0);
    });

    fs.renameSync(tmpDest, resolvedDest);
  }

  cleanupSegments(downloadId: string): void {
    try {
      const safeId = downloadId.replace(/[^a-zA-Z0-9_-]/g, '');
      const folder = resolveInsideDirectory(TEMP_SEGMENTS_ROOT, safeId);
      if (fs.existsSync(folder)) {
        fs.rmSync(folder, { recursive: true, force: true });
      }
    } catch {
      // Non-fatal cleanup
    }
  }

  deleteDownloadedFile(destinationPath: string | null): void {
    if (!destinationPath) return;
    try {
      const resolved = resolveInsideDirectory(DOWNLOADS_ROOT, path.relative(DOWNLOADS_ROOT, destinationPath));
      if (fs.existsSync(resolved)) {
        fs.rmSync(resolved, { force: true });
      }
    } catch {
      // Ignore outside-base or missing files
    }
  }

  assertSafeDownloadPath(destinationPath: string): string {
    return resolveInsideDirectory(DOWNLOADS_ROOT, path.relative(DOWNLOADS_ROOT, destinationPath));
  }
}
