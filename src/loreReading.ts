import {archiveRoute,detailHref} from './archiveDetailModel';
export type BrowseSnapshot = {
  hash: string; view: string; limit: number; workId: string; ids:string[];
  filtersOpen: boolean; peopleOpen: boolean; expanded:boolean;
  scroll: {catalog:number; filters:number; preview:number}; focus: 'card' | 'preview';
};
type ProfileSnapshot = {hash:string;ids:string[];profile:true};
type Context = BrowseSnapshot | ProfileSnapshot;
const contexts = new Map<string,Context>();
const storageKey = 'protocol-archive-reading-';

export function readSnapshot(id: string | null) {
  if (!id) return;
  const cached = contexts.get(id);
  if (cached) return cached;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey + id) ?? 'null') as Context | null;
    if (saved && Array.isArray(saved.ids) && (archiveRoute(saved.hash)?.work === null || ('profile' in saved && /^#\/agents\/[^/?]+\?/.test(saved.hash)))) return saved;
  } catch { /* A direct link can fall back to the normal directory. */ }
}

export function openWork(workId:string, context:Context, query:Record<string,string> = {}) {
  const id = Array.from(crypto.getRandomValues(new Uint32Array(3)), value => value.toString(36)).join('-');
  contexts.set(id,context);
  try { sessionStorage.setItem(storageKey+id,JSON.stringify(context)); } catch { /* Keep the in-page context. */ }
  location.hash = detailHref(workId,{...query,read:id});
}
