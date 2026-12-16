
import type { Agent } from './model';
import type { Work } from './evidenceSchema';
import type { parseEvidenceArchive } from './evidenceArchive';

export const categories = {
  all: [],
  cinematic: ['cinematic'],
  game: ['gameMail', 'gameAudio', 'gameDossier'],
  article: ['article'],
  comic: ['comic'],
  interviews: ['interview', 'ama'],
  socialPost: ['socialPost'],
  other: ['other'],
} satisfies Record<string, Work['kind'][]>;

export const facets = ['world', 'patch', 'episode', 'act', 'language', 'access', 'identity', 'content', 'location'] as const;
export type Facet = typeof facets[number];
const unique = <T,>(values: (T | null | undefined)[]) => [...new Set(values.filter((value): value is T => value != null))];
const patchParts = (value: string) => /^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(value) ? value.split('.').map(Number) : undefined;

function comparePatch(left: string, right: string) {
  const a = patchParts(left) ?? [], b = patchParts(right) ?? [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const delta = (a[i] ?? 0) - (b[i] ?? 0);
    if (delta) return delta;
  }
  return 0;
}

export function editionLanguages(release: ReturnType<typeof parseEvidenceArchive>['data']['releases'][number]) {
  return unique([release.pageLanguage, ...release.audioLanguages ?? [], ...release.subtitleLanguages ?? []]);
}

export function archiveEntries(lore: ReturnType<typeof parseEvidenceArchive>, _agents: Agent[]) {
  return lore.publicWorks.map(work => {
    const releases = lore.releasesByWork.get(work.id) ?? [];
    const records = releases.flatMap(item => lore.recordsByRelease.get(item.id) ?? []);
    const evidence = lore.evidenceByWork.get(work.id) ?? [];
    const citations = evidence.flatMap(item => item.citations);
    const participants = lore.agentLore.byWork.get(work.id) ?? [];
    const people = unique(participants.map(p=>p.agent));
    const dates = work.publication === 'indexOnly' ? [] : unique(releases.map(item => (item.publishedAt ?? item.patchDate)?.slice(0, 10))).sort();
    const originals = releases.filter(item => item.editionKind === 'original');
    const date = work.publication === 'indexOnly' ? undefined : unique(originals.map(item => (item.publishedAt ?? item.patchDate)?.slice(0, 10))).sort()[0] ?? dates[0];
    const patches = unique([
      ...releases.map(item => item.patchVersion),
      ...citations.flatMap(item => item.locator.kind === 'gameItem' ? [item.locator.patchVersion] : []),
    ]);
    const values: Record<Facet, string[]> = {
      world: [work.worldScope ?? 'unknown'],
      patch: patches,
      episode: [],
      act: [],
      language: unique([work.originalLanguage, ...releases.flatMap(editionLanguages), ...records.map(item => item.pageLanguage)]),
      access: unique(records.map(item => item.accessStatus)),
      identity: unique(records.map(item => item.identityStatus)),
      content: unique(records.map(item => item.contentCheck)),
      location: unique(citations.map(item => item.locationReview)),
    };
    const terms = [
      ...Object.values(work.title), ...releases.flatMap(item => Object.values(item.title ?? {})),
      ...Object.values(work.summary ?? {}), ...evidence.flatMap(item => Object.values(item.summary.values)), ...people.flatMap(item => Object.values(item.name)),
      ...patches, ...releases.map(item => item.platform), ...records.map(item => item.channel),
    ];
    const versions = patches.filter(patch => patchParts(patch)).sort(comparePatch);
    return { work, releases, records, evidence, participants, people, date, dates, values, terms, version: versions[0] };
  });
}

export type ArchiveEntry = ReturnType<typeof archiveEntries>[number];

export function browse(entries: ArchiveEntry[], params: URLSearchParams, locale: string,
  title: (entry: ArchiveEntry) => string, kindTerms: (kind: Work['kind']) => string) {
  const category = params.get('kind') ?? 'all';
  const kinds = Object.hasOwn(categories, category) ? categories[category as keyof typeof categories] : [];
  const subtype = params.get('subtype');
  const query = (params.get('q') ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const from = params.get('from'), to = params.get('to'), people = params.getAll('agent');
  const selectedFacets = facets.flatMap(key => {
    const value = params.get(key);
    return value && key !== 'episode' && key !== 'act' ? [[key, value] as const] : [];
  });
  const order = params.get('sort');
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  const alphabetic = (a: ArchiveEntry, b: ArchiveEntry) => collator.compare(title(a), title(b)) || a.work.id.localeCompare(b.work.id);
  const matching = entries.filter(entry => {
    if (kinds.length && !kinds.some(kind => kind === entry.work.kind)) return false;
    if (category === 'game' && subtype && entry.work.kind !== subtype) return false;
    const personWorld = params.get('personWorld'), role = params.get('role');
    if ((people.length || personWorld || role) && !entry.participants.some(p =>
      (!people.length || people.includes(p.key) || people.includes(p.agent.canonicalAgentId)) &&
      (!personWorld || p.world===personWorld) && (!role || p.role===role))) return false;
    if (selectedFacets.some(([key, value]) => !entry.values[key].includes(value))) return false;
    if ((from || to) && !entry.dates.some(date => (!from || date >= from) && (!to || date <= to))) return false;
    const haystack = [...entry.terms, entry.work.kind, kindTerms(entry.work.kind)].join(' ').toLowerCase();
    return query.every(term => haystack.includes(term));
  });
  return matching.sort((a, b) => {
    if (order === 'title') return alphabetic(a, b);
    const left = order === 'patch' ? a.version : a.date, right = order === 'patch' ? b.version : b.date;
    if (!left || !right) return Number(!left) - Number(!right) || alphabetic(a, b);
    const delta = order === 'patch' ? comparePatch(left, right) : left.localeCompare(right);
    return (order === 'oldest' || order === 'patch' ? delta : -delta) || alphabetic(a, b);
  });
}
