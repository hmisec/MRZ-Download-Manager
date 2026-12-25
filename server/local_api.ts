import crypto from 'node:crypto';

export interface LocalApiAccessLog {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  ip: string;
}

export interface LocalApiPublicStatus {
  enabled: boolean;
  localhostOnly: boolean;
  rateLimitPerMin: number;
  hasToken: boolean;
  accessLogs: LocalApiAccessLog[];
}

export class LocalControlApiManager {
  private enabled = false;
  private localhostOnly = true;
  private rateLimitPerMin = 60;
  private tokenHashHex: string | null = null;
  private accessLogs: LocalApiAccessLog[] = [];
  private rateBuckets = new Map<string, number[]>();

  getStatus(): LocalApiPublicStatus {
    return {
      enabled: this.enabled,
      localhostOnly: this.localhostOnly,
      rateLimitPerMin: this.rateLimitPerMin,
      hasToken: Boolean(this.tokenHashHex),
      accessLogs: this.accessLogs.slice(0, 40),
    };
  }

  configure(params: { enabled?: boolean; rateLimitPerMin?: number }): LocalApiPublicStatus {
    if (typeof params.enabled === 'boolean') {
      this.enabled = params.enabled;
    }
    if (typeof params.rateLimitPerMin === 'number') {
      this.rateLimitPerMin = Math.max(5, Math.min(300, Math.round(params.rateLimitPerMin)));
    }
    return this.getStatus();
  }

  /**
   * Generates a new random bearer token, returning plaintext ONCE.
   * Only the SHA-256 hash is kept in memory for constant-time comparison.
   */
  rotateToken(): string {
    const raw = `mrz_${crypto.randomBytes(24).toString('hex')}`;
    this.tokenHashHex = crypto.createHash('sha256').update(raw).digest('hex');
    return raw;
  }

  revokeToken(): void {
    this.tokenHashHex = null;
    this.enabled = false;
  }

  verifyRequest(params: {
    authHeader: string | undefined;
    ip: string;
    method: string;
    path: string;
  }): { allowed: boolean; statusCode: number; reason?: string } {
    if (!this.enabled) {
      this.log(params.method, params.path, 403, params.ip);
      return { allowed: false, statusCode: 403, reason: 'Local Control API is disabled.' };
    }

    // Enforce localhost-only boundary
    const normalizedIp = params.ip || '';
    const isLoopback =
      normalizedIp === '127.0.0.1' ||
      normalizedIp === '::1' ||
      normalizedIp === '::ffff:127.0.0.1';
    if (this.localhostOnly && !isLoopback) {
      this.log(params.method, params.path, 403, normalizedIp);
      return { allowed: false, statusCode: 403, reason: 'Local Control API only accepts localhost requests.' };
    }

    // Rate limiting (sliding 60s window)
    const now = Date.now();
    const bucket = (this.rateBuckets.get(normalizedIp) || []).filter((t) => now - t < 60_000);
    if (bucket.length >= this.rateLimitPerMin) {
      this.log(params.method, params.path, 429, normalizedIp);
      return { allowed: false, statusCode: 429, reason: 'Rate limit exceeded.' };
    }
    bucket.push(now);
    this.rateBuckets.set(normalizedIp, bucket);

    if (!this.tokenHashHex || !params.authHeader?.startsWith('Bearer ')) {
      this.log(params.method, params.path, 401, normalizedIp);
      return { allowed: false, statusCode: 401, reason: 'Bearer token required.' };
    }

    const candidateToken = params.authHeader.slice(7).trim();
    const candidateHash = crypto.createHash('sha256').update(candidateToken).digest('hex');
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(this.tokenHashHex, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      this.log(params.method, params.path, 401, normalizedIp);
      return { allowed: false, statusCode: 401, reason: 'Invalid API token.' };
    }

    this.log(params.method, params.path, 200, normalizedIp);
    return { allowed: true, statusCode: 200 };
  }

  private log(method: string, reqPath: string, statusCode: number, ip: string): void {
    this.accessLogs.unshift({
      id: crypto.randomUUID().slice(0, 8),
      timestamp: new Date().toISOString(),
      method,
      path: reqPath,
      statusCode,
      ip: ip.replace('::ffff:', ''),
    });
    if (this.accessLogs.length > 100) {
      this.accessLogs.pop();
    }
  }
}
