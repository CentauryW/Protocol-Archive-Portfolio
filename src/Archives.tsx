import {returnToSource} from './loreNavigation';
import {openWork,readSnapshot,type BrowseSnapshot} from './loreReading';
import { roles } from './evidenceSchema';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, ArrowRight, ArrowUpRight, AudioLines, BookOpen, ChevronDown, ChevronUp, Clapperboard, FileText, LayoutGrid, List, Mail, MessageSquare, MessagesSquare, Search, X } from 'lucide-react';
import { agents, lore } from './data';
import { localized } from './i18n';
import { archiveEntries, browse, categories, editionLanguages, facets, type ArchiveEntry } from './archiveBrowse';
import { archiveRoute, archivesPath as path, detailHref, readingPosition, sourceLink } from './archiveDetailModel';
import { ArchiveDetail } from './ArchiveDetail';
import './archives.css';

const entries = archiveEntries(lore, agents);
const icons = {
  cinematic: Clapperboard, gameMail: Mail, gameAudio: AudioLines, gameDossier: FileText,
  article: FileText, comic: BookOpen, interview: MessagesSquare, ama: MessagesSquare,
  socialPost: MessageSquare, other: Archive,
};
export function isArchiveRoute() { return archiveRoute(location.hash) !== null; }
const readQuery = () => new URLSearchParams(location.hash.split('?')[1]);
const viewKey = 'protocol-archive-view';
const batch = 32;
const desktop = '(min-width: 1280px) and (min-height: 420px)';
const demo = true;

function Cover({ entry }: { entry: ArchiveEntry }) {
  const kind = entry.work.kind;
  const Icon = icons[kind];
  return <div className="arc-cover" data-kind={kind} aria-hidden="true"><div className="arc-cover-frame">
    {kind === 'gameAudio' ? <svg viewBox="0 0 180 52" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 24v4m8-7v10m8-14v18m8-23v28m8-20v12m8-25v38m8-30v22m8-16v10m8-19v28m8-32v36m8-38v40m8-28v16m8-31v46m8-35v24m8-18v12m8-23v34m8-29v24m8-21v18m8-25v32m8-24v16m8-12v8m8-7v6"/>
    </svg> : <Icon size={46} strokeWidth={1.15}/>}
  </div></div>;
}

function Preview({ entry, close, open, wide, bodyRef, initialExpanded }: {
  entry: ArchiveEntry; close: () => void; open: (expanded:boolean) => void; wide: boolean; initialExpanded:boolean; bodyRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(initialExpanded);
  const dialog = useRef<HTMLDialogElement>(null);
  const detailsLink = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    detailsLink.current?.focus({preventScroll:true});
    return () => { if (node.open) node.close(); };
  }, [wide]);
  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [entry, wide, bodyRef]);

  const title = localized(entry.work.title, i18n.language, entry.work.originalLanguage ?? undefined);
  const tr = (key: string) => t('arc.' + key);
  const languageNames = new Intl.DisplayNames(i18n.language, {type: 'language'});
  const body = <>
    <header className="arc-preview-header">
      <div className="arc-preview-bar"><strong>{tr('preview')}</strong>
        {demo && <span className="tag">DEMO</span>}
        <button className="icon-button" aria-label={t('close')} onClick={close}><X size={16}/></button>
      </div>
      <div className="arc-preview-intro">
        <h2 id="arc-preview-title">{title}</h2>
        <a ref={detailsLink} className="outline arc-detail-link" href={detailHref(entry.work.id)} onClick={event => {
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            event.preventDefault();
            open(expanded);
          }
        }}>{t('detail.open')} <ArrowRight size={16} aria-hidden="true"/></a>
      </div>
    </header>
    <div className="arc-preview-body" ref={bodyRef} tabIndex={0} role="region" aria-label={tr('previewContents')}>
      <Cover entry={entry}/>
      <small className="arc-type">{tr(entry.work.kind)}</small>
      <p className="muted">{[entry.date, ...entry.values.patch].filter(Boolean).join(' · ') || tr('undated')}</p>
      {entry.work.researchGap && <p className="ad-status">{localized(entry.work.researchGap,i18n.language)}</p>}
      {entry.work.summary && <section><h3>{t('detail.overview')}</h3>
        <p>{localized(entry.work.summary, i18n.language, entry.work.originalLanguage ?? undefined)}</p>
      </section>}
      <section>
        <h3>{t('arc.evidenceCount', {count:entry.evidence.length})}</h3>
        {entry.evidence.slice(0,3).map(item => <p key={item.id} lang={i18n.language}>{localized(item.summary.values,i18n.language)}</p>)}
        {entry.evidence.length > 3 && <>
          <button className="outline arc-evidence-toggle" aria-expanded={expanded} aria-controls="arc-more-evidence"
            onClick={() => setExpanded(!expanded)}>
            {expanded ? tr('collapseEvidence') : t('arc.expandEvidence',{count:entry.evidence.length-3})}
            {expanded ? <ChevronUp size={14} aria-hidden="true"/> : <ChevronDown size={14} aria-hidden="true"/>}
          </button>
          <div id="arc-more-evidence" hidden={!expanded}>
            {expanded && entry.evidence.slice(3).map(item => <p key={item.id} lang={i18n.language}>{localized(item.summary.values,i18n.language)}</p>)}
          </div>
        </>}
      </section>
      {entry.releases.length > 0 && <section><h3>{tr('editions')}</h3>
        {entry.releases.slice(0,2).map(release => {
          const record = entry.records.find(item => item.releaseId === release.id);
          const url = sourceLink(record?.originalUrl ?? record?.url);
          const languages = editionLanguages(release);
          return <div className="arc-edition" key={release.id}>
            <strong>{[tr(release.editionKind), release.platform].join(' · ')}</strong>
            {languages.length > 0 && <p className="muted">{languages.map(code => displayLanguage(languageNames, code)).join(' / ')}</p>}
            {record && <div className="arc-source">
              {url ? <a href={url.href} target="_blank" rel="noreferrer">{record.channel} <ArrowUpRight size={13}/></a> : <strong>{record.channel}</strong>}
              <p className="muted">{tr(record.accessStatus)}</p>
            </div>}
          </div>;
        })}
        <p className="muted">{t('arc.releaseSourceCount', {releases:entry.releases.length,sources:entry.records.length})}</p>
      </section>}
      {!entry.records.length && <p className="muted">{tr('noSources')}</p>}
    </div>
  </>;
  return wide ? <aside className="arc-preview panel" aria-labelledby="arc-preview-title">{body}</aside> :
    <dialog ref={dialog} className="arc-preview panel" aria-labelledby="arc-preview-title"
      onCancel={event => {event.preventDefault(); close();}}
      onClick={event => {if (event.target === event.currentTarget) close();}}>{body}</dialog>;
}

function displayLanguage(names: Intl.DisplayNames, code: string) {
  try { return names.of(code) ?? code; }
  catch { return code; }
}

const entryById = new Map(entries.map(entry => [entry.work.id,entry]));
export function Archives() {
  const {t,i18n} = useTranslation();
  const [navigation,setNavigation] = useState(() => ({hash:location.hash,from:''}));
  useEffect(() => {
    const update = (event:HashChangeEvent) => setNavigation({hash:location.hash,from:new URL(event.oldURL).hash});
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const route = archiveRoute(navigation.hash);
  if (route && route.work !== null) {
    const read = route.params.get('read');
    const context = readSnapshot(read);
    const ids = context?.ids.filter(id=>entryById.has(id)) ?? browse(entries,new URLSearchParams(),i18n.language,
      entry => localized(entry.work.title,i18n.language,entry.work.originalLanguage ?? undefined),
      kind => t('arc.'+kind)).map(entry=>entry.work.id);
    const parent = lore.works.get(route.work)?.referenceForWorkId;
    const from = route.params.get('via');
    const back = parent ? (from && archiveRoute(from)?.work===parent ? from : detailHref(parent,{tab:'sources'})) :
      context?.hash ?? path;
    return <ArchiveDetail key={route.work} workId={route.work} params={route.params} back={back}
      reading={readingPosition(ids,route.work)} readingId={context && read ? read : undefined} outsideReading={!!context && !ids.includes(route.work)}/>;
  }
  const previous = archiveRoute(navigation.from);
  const saved = readSnapshot(previous?.params.get('read') ?? null);
  const context = saved && !('profile' in saved) ? saved : undefined;
  const selected = context?.ids.includes(previous?.work ?? '') ? previous?.work ?? undefined : context?.workId;
  return <ArchiveDirectory restored={context?.hash === location.hash ? context : undefined} restoreWork={selected}/>;
}

function ArchiveDirectory({restored,restoreWork}: {restored?:BrowseSnapshot;restoreWork?:string}) {
  const returning = restored && restoreWork !== restored.workId;
  const root = useRef<HTMLDivElement>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const filters = useRef<HTMLElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(() => matchMedia(desktop).matches);
  useEffect(() => {
    const media = matchMedia(desktop);
    const change = () => setWide(media.matches);
    media.addEventListener('change', change);
    change();
    return () => media.removeEventListener('change', change);
  }, []);
  function catalogScroll() {
    return wide ? catalog.current : root.current?.closest('main');
  }
  function selectedCard() {
    return root.current?.querySelector<HTMLButtonElement>('.arc-item[aria-expanded="true"]');
  }
  useLayoutEffect(() => {
    const previous = restored;
    if (!previous) return;
    const scroller = catalogScroll();
    if (scroller) scroller.scrollTop = previous.scroll.catalog;
    if (filters.current) filters.current.scrollTop = previous.scroll.filters;
    if (preview.current && !returning) preview.current.scrollTop = previous.scroll.preview;
    const card = selectedCard();
    if (returning) card?.scrollIntoView({block:'nearest'});
    const link = root.current?.querySelector<HTMLAnchorElement>('.arc-preview .arc-detail-link');
    (wide && previous.focus === 'card' ? card : link)?.focus({preventScroll:true});
  }, []);

  const {t, i18n} = useTranslation();
  const tr = (key: string) => t('arc.' + key);
  const [params, setParams] = useState(readQuery);
  const [view, setView] = useState(() => {
    if (restored) return restored.view;
    try { return localStorage.getItem(viewKey) === 'list' ? 'list' : 'gallery'; } catch { return 'gallery'; }
  });
  const [filtersOpen, setFiltersOpen] = useState(restored?.filtersOpen ?? false);
  const [peopleOpen, setPeopleOpen] = useState(restored?.peopleOpen ?? false);
  const [limit, setLimit] = useState(() => {
    const index = restored?.ids.indexOf(restoreWork ?? '') ?? -1;
    return Math.max(restored?.limit ?? batch,Math.ceil((index+1)/batch)*batch);
  });
  const [entry, setEntry] = useState<ArchiveEntry | undefined>(()=>restored && entryById.get(restoreWork ?? restored.workId));
  function enter(item: ArchiveEntry, focus: BrowseSnapshot['focus'], expanded:boolean) {
    openWork(item.work.id,{hash:location.hash,view,limit,workId:item.work.id,ids:rows.map(row=>row.work.id),
      filtersOpen,peopleOpen,focus,expanded,scroll:{
        catalog:catalogScroll()?.scrollTop ?? 0,
        filters:filters.current?.scrollTop ?? 0,
        preview:preview.current?.scrollTop ?? 0,
      }});
  }
  function close() {
    const card = selectedCard();
    const scroller = catalogScroll();
    const top = scroller?.scrollTop;
    setEntry(undefined);
    requestAnimationFrame(() => {
      if (scroller && top !== undefined) scroller.scrollTop = top;
      card?.focus({preventScroll:true});
    });
  }
  useEffect(() => {
    const restore = () => { if (archiveRoute(location.hash)?.work === null) { setParams(readQuery()); setLimit(batch); setEntry(undefined); } };
    window.addEventListener('hashchange', restore);
    return () => window.removeEventListener('hashchange', restore);
  }, []);
  useEffect(() => {
    if (!entry) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && wide && !event.defaultPrevented) close();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [entry, wide]);

  function update(changes?: Record<string, string | string[]>) {
    const next = changes ? new URLSearchParams(params) : new URLSearchParams();
    for (const [key, values] of Object.entries(changes ?? {})) {
      next.delete(key);
      for (const value of [values].flat()) if (value) next.append(key, value);
    }
    const query = next.toString();
    history.replaceState(history.state, '', path + (query ? '?' + query : ''));
    catalogScroll()?.scrollTo(0,0);
    setParams(next);
    setLimit(batch);
    setEntry(undefined);
  }
  function changeView(value: string) {
    setView(value);
    try { localStorage.setItem(viewKey, value); } catch { /* Keep the session preference. */ }
  }
  const lang = i18n.language;
  const languageNames = new Intl.DisplayNames(lang, {type: 'language'});
  const title = (item: ArchiveEntry) => localized(item.work.title, lang, item.work.originalLanguage ?? undefined);
  const rows = browse(entries, params, lang, title, kind => t('arc.' + kind, {lng: 'en'}) + ' ' + t('arc.' + kind, {lng:'zh-Hans'}));
  const options = useMemo(() => Object.fromEntries(facets.map(key => [
    key, [...new Set(entries.flatMap(item => item.values[key]))].sort((a, b) => a.localeCompare(b, undefined, {numeric:true})),
  ])), []);
  const people = useMemo(() => [...new Map(entries.flatMap(item => item.participants.map(p => [p.key,p] as const))).values()], []);
  const agentIds = params.getAll('agent');
  const kind = params.get('kind') ?? 'all';
  const activeFilters = [...params.keys()].some(key => key !== 'sort' && key!=='source');
  const facetLabel = (key: string, value: string) => key === 'language' ? displayLanguage(languageNames, value) : key === 'patch' ? value :
    tr((['world', 'identity', 'location'].includes(key) ? key + '.' : '') + value);
  const pageSort = params.get('sort') ?? 'latest';

  return <div className="arc" ref={root}>
    <div className="arc-search">
      {params.get('source')?.startsWith('#/archives/')&&<a className="outline" href={params.get('source')!} onClick={returnToSource}>{t('lore.backWork')}</a>}
      <Search size={19} aria-hidden="true"/>
      <input type="search" value={params.get('q') ?? ''} onChange={event => update({q:event.target.value})}
        aria-label={tr('search')} placeholder={tr('searchPlaceholder')}/>
    </div>
    <div className="arc-layout">
      <aside className="arc-sidebar" ref={filters} tabIndex={wide ? 0 : undefined} aria-label={tr('filters')}>
        <button className="outline arc-filter-toggle" aria-expanded={filtersOpen} aria-controls="arc-filter-panel"
          onClick={() => setFiltersOpen(!filtersOpen)}>{tr('filters')} <ChevronDown size={15}/></button>
        <div id="arc-filter-panel" className={filtersOpen ? 'arc-filters is-open' : 'arc-filters'}>
          <h2>{tr('categories')}</h2>
          <ul className="arc-categories">{Object.keys(categories).filter(value=>value==='all' || entries.some(entry=>(categories[value as keyof typeof categories] as readonly string[]).includes(entry.work.kind))).map(value =>
            <li key={value}><button aria-pressed={kind === value}
              onClick={() => update({kind:value === 'all' ? '' : value, subtype:''})}>{tr('category.' + value)}</button>
              {value === 'game' && kind === value && <ul>{categories.game.map(subtype => <li key={subtype}>
                <button aria-pressed={params.get('subtype') === subtype}
                  onClick={() => update({subtype:params.get('subtype') === subtype ? '' : subtype})}>{tr(subtype)}</button>
              </li>)}</ul>}
            </li>)}</ul>
          <div className="arc-filter-fields">
            <h2>{tr('filters')}</h2>
            <details className="arc-people" open={peopleOpen} onToggle={event => setPeopleOpen(event.currentTarget.open)}><summary>{tr('agents')}{agentIds.length ? ' (' + agentIds.length + ')' : ''}</summary>
              {people.length ? people.map(p => <label key={p.key}><input type="checkbox"
                checked={agentIds.includes(p.key) || agentIds.includes(p.agent.canonicalAgentId)}
                onChange={event => update({agent:event.target.checked ? [...agentIds,p.key] :
                  agentIds.filter(id=>id!==p.key && id!==p.agent.canonicalAgentId)})}/>
                {localized(p.agent.name,lang)} · {tr('world.'+p.world)}</label>) : <p className="muted">{tr('noFacet')}</p>}
            </details>
            {([['personWorld',['alpha','omega','unknown']],['role',[...roles,'legacy']]] as const).map(([key,options])=>
              <label key={key}>{t('lore.'+key)}<select value={params.get(key)??''} onChange={e=>update({[key]:e.target.value})}>
              <option value="">{tr('any')}</option>{options.map(v=><option key={v} value={v}>{key==='role'?t('lore.'+v):tr('world.'+v)}</option>)}</select></label>)}
            {facets.filter(key=>options[key].length>0).map(key => <label key={key}>{tr(key)}
              <select aria-label={tr(key)} disabled={!options[key].length} value={params.get(key) ?? ''}
                onChange={event => update({[key]:event.target.value})}>
                <option value="">{tr(options[key].length ? 'any' : 'noFacet')}</option>
                {options[key].map(value => <option key={value} value={value} className={key === 'world' ? 'world-identity' : undefined}
                  data-world={key === 'world' ? value : undefined}>{facetLabel(key, value)}</option>)}
              </select></label>)}
            <fieldset className="arc-date-range">
              <legend>{tr('publicationDate')}</legend>
              {(['from', 'to'] as const).map(key => <label key={key}>{tr('date.' + key)}
                <input type="date" aria-label={tr(key)} disabled={!entries.some(item => item.date)}
                  value={params.get(key) ?? ''} onChange={event => update({[key]:event.target.value})}/></label>)}
            </fieldset>
          </div>
        </div>
      </aside>
      <section className="arc-results" aria-label={tr('results')}>
        <div className="arc-toolbar">
          <div className="arc-count" aria-live="polite">{t('arc.count', {total: rows.length})}</div>
          {demo && <span className="arc-demo" role="status">{tr('demo')}</span>}
          {activeFilters && <button className="outline" onClick={() => update({q:'',kind:'',subtype:'',agent:[],role:'',personWorld:'',from:'',to:'',
            ...Object.fromEntries(facets.map(key => [key, '']))})}>{tr('clear')}</button>}
          <select aria-label={tr('sort')} value={pageSort} onChange={event => update({sort:event.target.value})}>
            {['latest', 'oldest', 'title', 'patch'].map(value => <option key={value} value={value}
              disabled={value === 'patch' && !entries.some(item => item.version)}>{tr('sort.' + value)}</option>)}
          </select>
          <div className="arc-views" role="group" aria-label={tr('view')}>
            {([['gallery', LayoutGrid], ['list', List]] as const).map(([value, Icon]) => <button key={value}
              className="icon-button" aria-label={tr(value)} title={tr(value)} aria-pressed={view === value} onClick={() => changeView(value)}><Icon size={17}/></button>)}
          </div>
        </div>
        <div className="arc-catalog" ref={catalog} tabIndex={wide ? 0 : undefined} role="region" aria-label={tr('catalog')}>
        {rows.length ? <ul className={'arc-items arc-items--' + view}>{rows.slice(0, limit).map(item =>
          <li key={item.work.id}><button className="arc-item" aria-expanded={entry === item}
            aria-describedby={entry === item && wide ? 'arc-enter-hint' : undefined} onClick={() => {
              if (entry === item) {
                enter(item,'card',preview.current?.querySelector('.arc-evidence-toggle')?.getAttribute('aria-expanded') === 'true');
              } else setEntry(item);
            }}>
            {view === 'gallery' && <Cover entry={item}/>}
            <span className="arc-item-info">
              <small className="arc-type">{tr(item.work.kind)}{item.work.publication==='indexOnly' && ' · '+tr('indexOnly')}</small>
              <strong>{title(item)}</strong>
              <small className="arc-meta">{item.work.publication==='indexOnly' ? tr('patchOnly') : [item.date, ...item.values.patch].filter(Boolean).join(' · ')}</small>
              {view === 'list' ? <>
                {!!item.values.language.length && <small className="arc-meta">{item.values.language.map(code => displayLanguage(languageNames, code)).join(' / ')}</small>}
                {!!item.values.identity.length && <small className="arc-meta">{item.values.identity.map(value => facetLabel('identity', value)).join(' / ')}</small>}
              </> : !!item.people.length && <small className="arc-meta">{item.people.map(agent => localized(agent.name, lang, agent.originalLanguage)).join(' · ')}</small>}
            </span>
            <span className="arc-enter" aria-hidden="true">{tr('enter')} <ArrowRight size={14}/></span>
          </button></li>)}</ul> : <div className="arc-empty">
            <Archive size={42} strokeWidth={1.1} aria-hidden="true"/>
            <h2>{tr(entries.length ? 'noMatches' : 'empty')}</h2>
            <p>{tr(entries.length ? 'noMatchesCopy' : 'emptyCopy')}</p>
          </div>}
        {rows.length > limit && <button className="outline arc-more" onClick={() => setLimit(limit + batch)}>{tr('more')}</button>}
        </div>
      </section>
      <span className="arc-sr-only" id="arc-enter-hint">{tr('enter')}</span>
      {entry ? <Preview key={entry.work.id} entry={entry} close={close} wide={wide} bodyRef={preview}
        initialExpanded={!returning && restored?.workId === entry.work.id && !!restored.expanded}
        open={expanded => enter(entry,'preview',expanded)}/> : wide &&
        <aside className="arc-preview panel arc-preview-empty" aria-label={tr('preview')}>
          <p>{tr('choosePreview')}</p>
        </aside>}
    </div>
  </div>;
}
