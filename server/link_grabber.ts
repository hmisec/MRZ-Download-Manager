import path from 'node:path';
import { detectCategoryFromFile, sanitizeFilename, validateDownloadUrl } from './security_manager.ts';

export interface GrabbedLink {
  id: string;
  url: string;
  filename: string;
  category: string;
  sourceTag: string;
  extension: string;
}

export interface LinkGrabResult {
  pageUrl: string;
  totalFound: number;
  duplicatesRemoved: number;
  robotsNotice: string | null;
  links: GrabbedLink[];
  error: string | null;
}

const SKIP_EXTENSIONS = new Set([
  'html', 'htm', 'php', 'asp', 'aspx', 'jsp', 'css', 'mjs', 'map', 'woff', 'woff2', 'ttf', 'eot',
]);

function extractAttributeUrls(html: string): { url: string; tag: string }[] {
  const results: { url: string; tag: string }[] = [];
  // Match href/src on common HTML elements safely without nested backtracking
  const tagRegex = /<(a|img|video|audio|source)\b[^>]{0,600}?\b(?:href|src)\s*=\s*(?:"([^"]{1,1024})"|'([^']{1,1024})')/gi;
  let match: RegExpExecArray | null;
  let guard = 0;
  while ((match = tagRegex.exec(html)) !== null && guard < 1500) {
    guard += 1;
    const tag = match[1].toLowerCase();
    const rawUrl = (match[2] || match[3] || '').trim();
    if (!rawUrl || rawUrl.startsWith('#') || rawUrl.startsWith('javascript:') || rawUrl.startsWith('data:') || rawUrl.startsWith('mailto:')) {
      continue;
    }
    results.push({ url: rawUrl, tag });
  }
  return results;
}

export async function grabPublicLinks(pageUrl: string): Promise<LinkGrabResult> {
  const validated = await validateDownloadUrl(pageUrl);
  if (!validated.valid || validated.isInternalTest) {
    return {
      pageUrl,
      totalFound: 0,
      duplicatesRemoved: 0,
      robotsNotice: null,
      links: [],
      error: validated.reason || 'Only valid public HTTP/HTTPS webpage URLs can be analyzed.',
    };
  }

  let robotsNotice: string | null = null;
  // Respect robots.txt notice politely
  try {
    const robotsUrl = new URL('/robots.txt', validated.normalizedUrl).toString();
    const rCtrl = new AbortController();
    const rTimer = setTimeout(() => rCtrl.abort(), 3500);
    const robotsRes = await fetch(robotsUrl, { signal: rCtrl.signal, redirect: 'manual' });
    clearTimeout(rTimer);
    if (robotsRes.ok) {
      const robotsText = (await robotsRes.text()).slice(0, 8192);
      if (/user-agent:\s*\*/i.test(robotsText) && /disallow:\s*\/\s*$/im.test(robotsText)) {
        return {
          pageUrl: validated.normalizedUrl,
          totalFound: 0,
          duplicatesRemoved: 0,
          robotsNotice: 'Site robots.txt disallows automated crawling (Disallow: /).',
          links: [],
          error: 'Link Grabber stopped to respect the website robots.txt policy.',
        };
      }
      robotsNotice = 'robots.txt checked — no site-wide disallow detected.';
    }
  } catch {
    robotsNotice = 'robots.txt could not be retrieved; proceeding with single public page fetch.';
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(validated.normalizedUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'MRZ-Download-Manager/3.0 (Public Link Analyzer)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
      },
      redirect: 'manual',
      signal: ctrl.signal,
    });

    if (res.status === 401 || res.status === 403) {
      return {
        pageUrl: validated.normalizedUrl,
        totalFound: 0,
        duplicatesRemoved: 0,
        robotsNotice,
        links: [],
        error: `HTTP ${res.status} — Page requires authentication or restricts access. MRZ never bypasses access controls.`,
      };
    }

    if (!res.ok) {
      return {
        pageUrl: validated.normalizedUrl,
        totalFound: 0,
        duplicatesRemoved: 0,
        robotsNotice,
        links: [],
        error: `HTTP ${res.status} — Could not fetch webpage HTML.`,
      };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('xhtml')) {
      return {
        pageUrl: validated.normalizedUrl,
        totalFound: 0,
        duplicatesRemoved: 0,
        robotsNotice,
        links: [],
        error: `URL returned "${contentType || 'non-HTML'}" rather than a webpage. Add it directly as a download instead.`,
      };
    }

    const html = (await res.text()).slice(0, 1024 * 1024); // cap 1 MB HTML
    const rawLinks = extractAttributeUrls(html);
    const seen = new Set<string>();
    const links: GrabbedLink[] = [];
    let duplicatesRemoved = 0;

    for (const entry of rawLinks) {
      let resolved: URL;
      try {
        resolved = new URL(entry.url, validated.normalizedUrl);
      } catch {
        continue;
      }
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
      if (resolved.username || resolved.password) continue;

      const href = resolved.toString();
      if (seen.has(href)) {
        duplicatesRemoved += 1;
        continue;
      }

      const lastSeg = resolved.pathname.split('/').filter(Boolean).pop() || '';
      const ext = path.extname(lastSeg).replace(/^\./, '').toLowerCase();
      // Keep media tags directly, or links with downloadable extensions
      const isResourceTag = entry.tag === 'img' || entry.tag === 'video' || entry.tag === 'audio' || entry.tag === 'source';
      if (!isResourceTag && (!ext || SKIP_EXTENSIONS.has(ext))) {
        continue;
      }

      seen.add(href);
      const filename = sanitizeFilename(decodeURIComponent(lastSeg || `resource.${ext || 'bin'}`));
      const category = detectCategoryFromFile(filename, isResourceTag ? `${entry.tag}/*` : '');

      links.push({
        id: `${links.length + 1}-${Buffer.from(href).toString('base64url').slice(0, 8)}`,
        url: href,
        filename,
        category,
        sourceTag: entry.tag,
        extension: ext || 'bin',
      });
    }

    return {
      pageUrl: validated.normalizedUrl,
      totalFound: links.length,
      duplicatesRemoved,
      robotsNotice,
      links,
      error: null,
    };
  } catch (err) {
    return {
      pageUrl: validated.normalizedUrl,
      totalFound: 0,
      duplicatesRemoved: 0,
      robotsNotice,
      links: [],
      error: (err as Error).message || 'Failed to analyze webpage.',
    };
  } finally {
    clearTimeout(timer);
  }
}
