import type { parseEvidenceArchive } from './evidenceArchive.ts';
import type { Citation, Evidence, SourceRecord } from './evidenceSchema.ts';

export const archivesPath = '#/archives';
export function archiveRoute(hash: string) {
  const [path, query] = hash.split('?', 2);
  if (path === archivesPath) return { work: null, params: new URLSearchParams(query) };
  if (!path.startsWith(archivesPath + '/')) return null;
  const segment = path.slice(archivesPath.length + 1);
  try {
    return { work: segment.includes('/') ? '' : decodeURIComponent(segment), params: new URLSearchParams(query) };
  } catch {
    return { work: '', params: new URLSearchParams(query) };
  }
}

export function detailHref(work: string, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  return archivesPath + '/' + encodeURIComponent(work) + (query ? '?' + query : '');
}

export function readingPosition(ids: readonly string[], workId: string):
  {index:number; total:number; previous?:string; next?:string} | undefined {
  const index = ids.indexOf(workId);
  return index < 0 ? undefined : {index:index+1,total:ids.length,previous:ids[index-1],next:ids[index+1]};
}

type Index = ReturnType<typeof parseEvidenceArchive>;
export function releaseCitations(index: Index, item: Evidence, releaseId?: string) {
  return item.citations.filter(c => index.records.get(c.sourceRecordId)?.releaseId === releaseId);
}

export function located(citation: Citation) {
  return citation.locationReview === 'verified' && citation.locator.kind !== 'unlocated';
}

export function position(citation: Citation) {
  if (!located(citation)) return Infinity;
  const loc = citation.locator;
  switch (loc.kind) {
    case 'videoRange': case 'audioRange': return loc.startMs;
    case 'mediaPoint': return loc.atMs;
    case 'articleSection': case 'webMetadata': return loc.observation?.first ?? 0;
    case 'articlePassage': return loc.firstParagraph;
    case 'comicPage': return loc.page;
    default: return 0;
  }
}

export function sourceLink(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url;
  } catch { /* Missing or malformed URL. */ }
}

export function youtubePlayer(record: SourceRecord) {
  if (!['original', 'officialRepublication'].includes(record.role) || record.identityStatus !== 'verified' ||
      record.contentCheck !== 'direct' || !record.checkedAt || record.accessStatus !== 'public' ||
      record.rights.embed?.status !== 'permitted' || !record.rights.embed.basis || !record.rights.embed.checkedAt) return;
  const url = sourceLink(record.url ?? record.originalUrl);
  if (url?.protocol !== 'https:' || url.port) return;
  const id = url.hostname === 'youtu.be' ? /^\/([\w-]{11})$/.exec(url.pathname)?.[1] :
    ['www.youtube.com', 'youtube.com'].includes(url.hostname) && url.pathname === '/watch' ? url.searchParams.get('v') : null;
  if (id && /^[\w-]{11}$/.test(id)) return 'https://www.youtube-nocookie.com/embed/' + id;
}
