import fs from 'node:fs';
import { DATA_ROOT } from './database_manager.ts';

export interface DiskSpaceInfo {
  availableBytes: number;
  totalBytes: number;
  usedBytes: number;
  usedPercent: number;
  lowSpaceWarning: boolean;
  path: string;
}

const LOW_SPACE_THRESHOLD_BYTES = 256 * 1024 * 1024; // 256 MB safety headroom

export function getDiskSpaceInfo(targetPath = DATA_ROOT): DiskSpaceInfo {
  try {
    fs.mkdirSync(targetPath, { recursive: true });
    const stat = fs.statfsSync(targetPath);
    const totalBytes = Number(stat.blocks) * Number(stat.bsize);
    const availableBytes = Number(stat.bavail) * Number(stat.bsize);
    const usedBytes = Math.max(0, totalBytes - availableBytes);
    const usedPercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;

    return {
      availableBytes,
      totalBytes,
      usedBytes,
      usedPercent,
      lowSpaceWarning: availableBytes < LOW_SPACE_THRESHOLD_BYTES,
      path: targetPath,
    };
  } catch {
    return {
      availableBytes: 0,
      totalBytes: 0,
      usedBytes: 0,
      usedPercent: 0,
      lowSpaceWarning: false,
      path: targetPath,
    };
  }
}

export function canFitDownload(expectedBytes: number | null | undefined): {
  fits: boolean;
  disk: DiskSpaceInfo;
  message: string | null;
} {
  const disk = getDiskSpaceInfo();
  if (!disk.totalBytes || !expectedBytes || expectedBytes <= 0) {
    return { fits: true, disk, message: null };
  }
  const safetyBuffer = 64 * 1024 * 1024;
  if (disk.availableBytes < expectedBytes + safetyBuffer) {
    return {
      fits: false,
      disk,
      message: `Insufficient disk space: ${Math.round(disk.availableBytes / (1024 * 1024))} MB free, requires ~${Math.round((expectedBytes + safetyBuffer) / (1024 * 1024))} MB with safety margin.`,
    };
  }
  return { fits: true, disk, message: null };
}
