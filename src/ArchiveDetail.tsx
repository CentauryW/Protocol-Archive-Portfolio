import {saveWorkState,savedWorkState,returnToSource} from './loreNavigation';
import {WorkPeople,PersonRefs,AvatarGroup,PersonPreviewProvider} from './WorkPeople';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {useLabels,time} from './archiveLabels';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Clapperboard, FileText, Headphones, Mail, MessagesSquare } from 'lucide-react';
import { lore } from './data';
import { localized } from './i18n';
import { detailHref, located, position, readingPosition, releaseCitations, sourceLink, youtubePlayer } from './archiveDetailModel';
import type { Citation, Release, SourceRecord } from './evidenceSchema';
import { loadYouTubeApi, type YouTubeController } from './archiveVideo';
import './archive-detail.css';

const demo = true;
const published = new Set(lore.archiveClaims.map(c => c.id));
const tabs = ['evidence', 'claims', 'sources','people'] as const;
type Tab = typeof tabs[number];
const outward = { target: '_blank', rel: 'noreferrer' };

function SourceLinks({record}: {record: SourceRecord}) {
  const {label} = useLabels();
  const original = sourceLink(record.originalUrl ?? (record.role === 'original' ? record.url : undefined));
  const url = sourceLink(record.url);
  const file = record.externalIds.find(item=>item.namespace==='demo-local' && item.type==='textFile')?.value;
  const local = file && /^[a-z0-9-]+\.txt$/.test(file) ? import.meta.env.BASE_URL+'records/'+file : undefined;
  return <div className="ad-row portfolio-provenance">
    {local && <a href={local} {...outward}>{label('portfolioSource')} <ArrowUpRight size={13}/></a>}
    {original && <a href={original.href} {...outward}>{label('originalSource')} <ArrowUpRight size={13}/></a>}
    {url && url.href !== original?.href && <a href={url.href} {...outward}>{label('role.' + record.role)} <ArrowUpRight size={13}/></a>}
  </div>;
}

function CitationReference({citation}: {citation:Citation}) {
  const {arc,label,locator} = useLabels();
  const record = lore.records.get(citation.sourceRecordId)!;
  return <div className="ad-citation-header">
    <small className="muted">{record.channel} · {locator(citation)} · {label('state.' + citation.locationReview)}
      {' · '}{arc(record.accessStatus)}</small>
    <SourceLinks record={record}/>
  </div>;
}

function SourceDetails({ record }: {record: SourceRecord}) {
  const {label,arc,language} = useLabels();
  return <section className="ad-block">
    <h3>{record.channel} <small>{label('role.' + record.role)}</small></h3>
    <SourceLinks record={record}/>
    <dl className="ad-facts">
      <dt>{arc('identity')}</dt><dd>{arc('identity.' + record.identityStatus)} {record.identityBasis}</dd>
      <dt>{arc('access')}</dt><dd>{arc(record.accessStatus)} {record.missingReason}</dd>
      <dt>{arc('content')}</dt><dd>{record.metadataOnly ? label('metadataOnly') : arc(record.contentCheck)} {record.checkedAt}</dd>
      {record.pageLanguage && <><dt>{arc('language')}</dt><dd>{language(record.pageLanguage)}</dd></>}
      {record.observedAt && <><dt>{label('observed')}</dt><dd>{record.observedAt}</dd></>}
      {record.archivedAt && <><dt>{label('archived')}</dt><dd>{record.archivedAt}</dd></>}
      {record.archiveAssessment && <><dt>{label('archiveAssessment')}</dt><dd>{record.archiveAssessment.completeness} · {record.archiveAssessment.authenticity} · {record.archiveAssessment.reviewedAt}</dd></>}
      <dt>{label('rights')}</dt><dd>{Object.keys(record.rights).length ? Object.entries(record.rights).map(([kind, right]) =>
        <div key={kind}>{label('usage.' + kind)} · {label('permission.' + right.status)} {right.basis} {right.attribution} {right.checkedAt}</div>) : label('permission.unreviewed')}</dd>
    </dl>
  </section>;
}

function ReleaseFacts({release}: {release: Release}) {
  const {label,arc,language,edition} = useLabels();
  const parent = release.derivedFromReleaseId && lore.releases.get(release.derivedFromReleaseId);
  const fields = [
    [label('publisher'), release.publisher], [label('cut'), release.cut], [label('revision'), release.revision],
    [arc('publicationDate'), release.publishedAt], [label('revised'), release.revisedAt],
    [arc('patch'), [release.patchVersion, release.patchDate].filter(Boolean).join(' · ')],
    [label('duration'), release.durationMs && time(release.durationMs)],
    [label('pageLanguage'), release.pageLanguage && language(release.pageLanguage)],
    [label('audioLanguage'), release.audioLanguages?.map(language).join(' / ')],
    [label('subtitles'), release.subtitleLanguages?.map(language).join(' / ')],
    [label('trackOrigin'), release.trackOrigin && label('track.' + release.trackOrigin)],
    [label('derived'), parent && edition(parent)],
  ];
  return <dl className="ad-facts">{fields.flatMap(([key,value]) => value ? [<dt key={key + 'dt'}>{key}</dt>, <dd key={key + 'dd'}>{value}</dd>] : [])}</dl>;
}

type PlayerRequest = { recordId:string; start?:number; restoreCue?:boolean };

function Player({recordId,url,title,request,onFailure,readPosition}: {
  recordId:string; url:string; title:string; request:PlayerRequest; onFailure:(id:string) => void; readPosition:{current:(()=>number|undefined)|undefined};
}) {
  const {label} = useLabels();
  const [controller, setController] = useState<YouTubeController>();
  const applied = useRef(request.restoreCue?undefined:request);
  const initialStart = useRef(request.start);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const frame = document.createElement('iframe');
    const address = new URL(url);
    address.searchParams.set('enablejsapi', '1');
    address.searchParams.set('origin', location.origin);
    address.searchParams.set('playsinline', '1');
    if (initialStart.current !== undefined) address.searchParams.set('start', String(Math.floor(initialStart.current / 1000)));
    frame.title = host.current?.getAttribute('aria-label') ?? '';
    frame.src = address.href;
    frame.allow = 'encrypted-media; fullscreen; picture-in-picture';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allowFullscreen = true;
    let player: {destroy(): void} | undefined;
    let cancelled = false;
    const fail = () => { if (!cancelled) onFailure(recordId); };
    const timer = window.setTimeout(fail, 15000);
    frame.addEventListener('error', fail);
    container.append(frame);
    void loadYouTubeApi().then(api => {
      if (!cancelled) player = new api.Player(frame, {events:{
        onReady: event => {
          window.clearTimeout(timer);
          if (!cancelled) {
            setController(event.target);
            readPosition.current=()=>event.target.getCurrentTime?.();
          }
        },
        onError: fail,
      }});
    }).catch(fail);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      frame.removeEventListener('error',fail);
      readPosition.current=undefined;
      player?.destroy();
      frame.remove();
    };
  }, [url, recordId, onFailure, readPosition]);
  useEffect(() => {
    if (!controller || applied.current === request || request.start === undefined) return;
    applied.current = request;
    try {
      controller.cueVideoById({videoId:new URL(url).pathname.split('/').at(-1)!,startSeconds:request.start / 1000});
    } catch {
      onFailure(recordId);
    }
  }, [controller, request, url, recordId, onFailure]);
  return <><div ref={host} aria-label={title}/><button className="outline" onClick={() => onFailure(recordId)}>{label('playerFallback')}</button></>;
}

export function ArchiveDetail({ workId, params, back, reading:sequence, readingId, outsideReading }: {
  workId:string; params:URLSearchParams; back:string;
  reading:ReturnType<typeof readingPosition>; readingId?:string; outsideReading:boolean;
}) {
  const {label,arc,language,title,edition,locator,lang} = useLabels();
  const work = lore.works.get(workId);
  const releases = lore.releasesByWork.get(workId) ?? [];
  const items = lore.evidenceByWork.get(workId) ?? [];
  const visible = (id: string) => lore.isArchiveClaim(id) || lore.isLegacyClaimTrace(id);
  const claims = [...new Map(items.flatMap(item => lore.claimsByEvidence.get(item.id) ?? [])
    .filter(claim => visible(claim.id)).map(claim => [claim.id, claim])).values()];
  const linkedEvidence = params.get('evidence');
  const linkedClaim = params.get('claim');
  const requestedRelease = params.get('release');
  const initialEvidence = items.find(e=>e.id===linkedEvidence) ?? (work?.publication==='indexOnly' ? items[0] : undefined);
  const firstSource = initialEvidence?.citations[0]?.sourceRecordId;
  const release = releases.find(r => r.id === requestedRelease) ??
    (firstSource ? releases.find(r=>r.id===lore.records.get(firstSource)?.releaseId) : undefined) ?? releases.find(r => r.editionKind === 'original') ?? releases[0];
  const references = lore.referencesByWork.get(workId) ?? [];
  const records = release ? lore.recordsByRelease.get(release.id) ?? [] : [];
  const tab: Tab = params.get('tab')==='people' ? 'people' : params.get('tab') === 'sources' ? 'sources' : params.get('tab') === 'claims' || linkedClaim ? 'claims' : 'evidence';
  const [saved]=useState(()=>savedWorkState(location.hash));
  const [memory, setMemory] = useState({evidence:saved?.evidence??'',claim:saved?.claim??''});
  const [search, setSearch] = useState(saved?.search??'');
  const [filter, setFilter] = useState(saved?.filter??'all');
  const [reading, setReading] = useState(saved?.reading??'compare');
  const [selector, setSelector] = useState(saved?.selector??false);
  const [away, setAway] = useState(false);
  const [unavailablePlayer, setUnavailablePlayer] = useState<string>();
  const [playerRequest, setPlayerRequest] = useState<PlayerRequest>();
  const media = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const details = useRef<HTMLElement>(null);
  const surface=useRef<HTMLDivElement>(null);
  const readPosition=useRef<()=>number|undefined>(undefined);
  const [resume,setResume]=useState(saved?.cue);
  const ranked = items.map(item => {
    const citations = releaseCitations(lore,item,release?.id);
    return {item,citations,position:Math.min(...citations.map(position)),
      count:(lore.claimsByEvidence.get(item.id) ?? []).filter(c => visible(c.id)).length};
  }).sort((a,b) => a.position - b.position || a.item.id.localeCompare(b.item.id));
  const filtered = ranked.filter(row => localized(row.item.summary.values,lang).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (filter === 'all' || (filter === 'linked' ? row.count > 0 : row.position === Infinity)));
  const current = filtered.find(row => row.item.id === (linkedEvidence ?? memory.evidence)) ?? filtered[0];
  const claim = claims.find(c => c.id === (linkedClaim ?? memory.claim)) ?? claims[0];
  const hasText = current?.citations.some(c=>c.quote || c.translation);
  const overview = work?.summary ?? (work?.publication==='indexOnly'
    ? claims.find(c=>c.domain==='publication')?.statement.values ?? work.researchGap : undefined);
  const activeLocator = tab === 'evidence' ? current?.citations.find(located) : undefined;
  const alternate = current && releases.find(r => r.id !== release?.id && releaseCitations(lore,current.item,r.id).some(located));
  const broken = (linkedEvidence && !items.some(e => e.id === linkedEvidence)) ||
    (linkedClaim && !claims.some(c => c.id === linkedClaim)) || (requestedRelease && !releases.some(r => r.id === requestedRelease));
  const video = work?.kind === 'cinematic';
  const duration = release?.durationMs;
  const player = video ? records.map(record => ({record,url:youtubePlayer(record)})).find(entry => entry.url) : undefined;
  const playerFailed = !!player && unavailablePlayer === player.record.id;
  const playable = playerFailed ? undefined : player;
  const requestedPlayer = playable && playerRequest?.recordId === playable.record.id ? playerRequest : undefined;
  const marks = video && duration ? ranked.flatMap(({item,citations}) => citations.flatMap(c => {
    const l = c.locator;
    return located(c) && l.kind === 'videoRange' && l.startMs < l.endMs && l.endMs <= duration ? [{item,c,l}] : [];
  })) : [];
  const Icon = video ? Clapperboard : work?.kind === 'gameAudio' ? Headphones : work?.kind === 'gameMail' ? Mail :
    work?.kind === 'comic' || work?.kind === 'article' ? BookOpen :
    work?.kind === 'interview' || work?.kind === 'ama' ? MessagesSquare : FileText;
  useEffect(() => {
    setPlayerRequest(undefined);
    setUnavailablePlayer(undefined);
  }, [release?.id]);
  useLayoutEffect(() => {
    const main=heading.current?.closest('main');
    if (saved && main) {
      main.querySelectorAll<HTMLDetailsElement>('.ad details').forEach((el,i)=>{if(i<saved.expanded.length)el.open=saved.expanded[i];});
      main.scrollTop=saved.scroll;
      function restoreFocus(){
        const target=Array.from(main!.querySelectorAll<HTMLButtonElement>('[data-person-trigger]'))
          .find(button=>button.dataset.personTrigger===saved?.focusTrigger);
        if(target&&saved?.anchorTop!==undefined)main!.scrollTop+=target.getBoundingClientRect().top-saved.anchorTop;
        (target??heading.current)?.focus({preventScroll:true});
        return !!target;
      }
      if(!restoreFocus()){
        const frame=requestAnimationFrame(restoreFocus);
        return ()=>cancelAnimationFrame(frame);
      }
    } else {
      heading.current?.focus({preventScroll:true});
      main?.scrollTo(0,0);
    }
  }, [workId]);
  useEffect(() => {
    const node = media.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0)),
      {root:node.closest('main')});
    observer.observe(node);
    return () => observer.disconnect();
  }, [workId]);
  function workHref(id:string, query:Record<string,string> = {}) {
    const via = lore.works.get(id)?.referenceForWorkId===workId ? location.hash :
      id===workId && work?.referenceForWorkId ? params.get('via') : null;
    return detailHref(id, {...query,...(readingId?{read:readingId}:{}),...(via?{via}:{})});
  }
  function href(next: Tab, id?: string, releaseId = release?.id) {
    return workHref(workId, {
      ...(releaseId ? {release:releaseId} : {}),
      ...(next === 'sources' || next==='people' ? {tab:next} : {}),
      ...(next === 'evidence' && id ? {evidence:id} : {}),
      ...(next === 'claims' ? id ? {claim:id} : {tab:next} : {}),
    });
  }
  function remember() {
    setMemory({evidence:current?.item.id ?? '',claim:claim?.id ?? ''});
    setSelector(false);
  }
  function chooseFromIndex() {
    remember();
    if (selector) requestAnimationFrame(() => details.current?.focus({preventScroll:true}));
  }
  function selectRelease(id: string) {
    setPlayerRequest(undefined);
    setUnavailablePlayer(undefined);
    if(tab==='people') {
      const q=new URLSearchParams(params);q.set('release',id);location.hash=workHref(workId,Object.fromEntries(q));
    } else location.hash = href(tab, tab === 'claims' ? claim?.id : current?.item.id, id);
  }
  const backLink = <a className="outline ad-back" href={back} onClick={back.startsWith('#/agents/')?returnToSource:undefined}><ArrowLeft size={14}/>{label(work?.referenceForWorkId?'backReference':back.startsWith('#/agents/')?'backAgent':'back')}</a>;
  if (!work) return <div className="ad">{backLink}<h2 ref={heading} tabIndex={-1}>{label('invalidWork')}</h2></div>;
  function readingLink(direction:'previous'|'next', compact:boolean) {
    const id = sequence?.[direction];
    const target = id && lore.works.get(id);
    const Icon = direction === 'previous' ? ArrowLeft : ArrowRight;
    if (!target) return compact ? <button className="icon-button" type="button" disabled aria-label={label(direction)}>
      <Icon size={15} aria-hidden="true"/>
    </button> : null;
    const name = title(target);
    return <a className={compact ? 'icon-button' : 'ad-reading-record'} href={workHref(target.id)}
      title={compact ? name : undefined} aria-label={compact ? label(direction) + ' · ' + name : undefined}>
      <Icon size={15} aria-hidden="true"/>
      {!compact && <span><small>{label(direction)} · {arc(target.kind)}</small><strong>{name}</strong></span>}
    </a>;
  }
  const selected = current?.item;
  const index = tab === 'evidence' ? filtered.map(row => <a className="ad-index-item" key={row.item.id}
    aria-current={selected?.id === row.item.id ? 'true' : undefined} href={href(tab,row.item.id)} onClick={chooseFromIndex}>
    <strong lang={lang}>{localized(row.item.summary.values,lang)}</strong><small>{row.citations.filter(located).map(locator).join(' / ') || label('unlocated')} · {label('claimCount',{count:row.count})}</small>
  </a>) : tab === 'claims' ? claims.map(item => <a className="ad-index-item" key={item.id} lang={lang}
    aria-current={claim?.id === item.id ? 'true' : undefined} href={href(tab,item.id)} onClick={chooseFromIndex}>{localized(item.statement.values,lang)}</a>) :
    releases.map(r => <button className="ad-index-item" key={r.id} aria-pressed={release?.id === r.id} onClick={() => {selectRelease(r.id);chooseFromIndex();}}>{edition(r)}</button>);
  function rememberSource(anchor:HTMLButtonElement){
    const node=surface.current;
    if(!node)return;
    let cue=resume;
    if(requestedPlayer){
      try {
        const seconds=readPosition.current?.();
        if(seconds!==undefined&&Number.isFinite(seconds)&&seconds>=0){
          cue={recordId:requestedPlayer.recordId,start:Math.round(seconds*1000)};
        }
      } catch { /* The player can become unavailable before navigation. */ }
    }
    saveWorkState(location.hash,{scroll:node.closest('main')?.scrollTop??0,search,filter,reading,selector,
      evidence:current?.item.id??'',claim:claim?.id??'',focusTrigger:anchor.dataset.personTrigger,cue,
      anchorTop:requestedPlayer?anchor.getBoundingClientRect().top:undefined,
      expanded:Array.from(node.querySelectorAll('details')).map(d=>d.open)});
  }
  return <PersonPreviewProvider workId={workId} releaseId={release?.id} remember={rememberSource}>
    <div className="ad" ref={surface}>
    <div className="ad-reading-top">
      {backLink}
      {sequence && <nav className="ad-reading-controls" aria-label={label('readingNavigation')}>
        {readingLink('previous',true)}
        <span aria-label={label('readingPosition',{index:sequence.index,total:sequence.total})}>{sequence.index} / {sequence.total}</span>
        {readingLink('next',true)}
      </nav>}
      {outsideReading && <small className="muted">{label('outsideReading')}</small>}
    </div>
    <header className="ad-heading">
      <div><small className="arc-type">{arc(work.kind)} {demo && <span className="tag">DEMO</span>}</small><h2 ref={heading} tabIndex={-1}>{title(work)}</h2></div>
      <label>{label('release')} <select value={release?.id ?? ''} disabled={!releases.length} onChange={event => selectRelease(event.target.value)}>
        {!releases.length && <option value="">{label('noReleases')}</option>}
        {releases.map(r => <option key={r.id} value={r.id}>{edition(r)}</option>)}
      </select></label>
    </header>
    {work.researchGap && <p className="ad-status" role="status"><strong>{arc('indexOnly')}</strong> · {localized(work.researchGap,lang)}</p>}
    {broken && <p role="status" className="ad-status">{label('invalidSelection')}</p>}
    <div className="ad-hero" ref={media} id="ad-media">
      <section className={'panel ad-media' + (video ? ' ad-video' : '')} aria-label={label('media')}>
        <Icon size={24} aria-hidden="true"/>
        <h3>{release?.title ? localized(release.title,lang) : arc(work.kind)}</h3>
        {playable?.url && requestedPlayer && <Player key={playable.record.id} recordId={playable.record.id} url={playable.url} title={title(work)}
          onFailure={setUnavailablePlayer} request={requestedPlayer} readPosition={readPosition}/>}
        {playable && !requestedPlayer && <button className="outline" onClick={() => setPlayerRequest({recordId:playable.record.id})}>{label('loadPlayer')}</button>}
        {playerFailed && <p role="status">{label('playerError')}</p>}
        {(video || work.kind === 'gameAudio') && !player && <p className="muted">{label('noPlayer')}</p>}
        {(work.kind === 'gameMail' || work.kind === 'gameDossier') && <dl className="ad-facts">
          {work.sender && <><dt>{label('sender')}</dt><dd>{work.sender}</dd></>}
          {!!work.recipients?.length && <><dt>{label('recipients')}</dt><dd>{work.recipients.join(' · ')}</dd></>}
        </dl>}
        {!requestedPlayer&&playable&&resume?.recordId===playable.record.id&&
          <button className="outline" onClick={()=>{setPlayerRequest({...resume,restoreCue:true});setResume(undefined);}}>
            {label('resumeAt',{time:time(resume.start,true)})}
          </button>}
        {!video && selected && current && <div className="ad-material-context">
          {selected.speaker && <p>{[selected.speaker.name,selected.speaker.roleAtTime].filter(Boolean).join(' · ')}</p>}
          {current.citations.filter(located).map(c => <p key={c.id} className="muted">{locator(c)}</p>)}
          {(work.kind === 'gameAudio' || work.kind === 'interview' || work.kind === 'ama') && selected.context && <p>{selected.context}</p>}
        </div>}
        {(records.length>5 ? records.filter(r=>r.id===(activeLocator?.sourceRecordId ?? records[0].id)) : records).map(record => <div key={record.id}><SourceLinks record={record}/>
          {record.accessStatus === 'unavailable' && <p className="muted">{arc(record.accessStatus)} · {record.missingReason}</p>}</div>)}
        {!records.length && <p className="muted">{arc('noSources')}</p>}
        {!!marks.length && <div className="ad-track" aria-label={label('track')}>
          <div className="ad-track-axis" aria-hidden="true">{marks.map(({item,c,l}) =>
            <span key={item.id + ':' + c.id} style={{left:(100*l.startMs/duration!)+'%',width:(100*(l.endMs-l.startMs)/duration!)+'%'}}/>)}</div>
          <div className="ad-row">{marks.map(({item,c}) => <a className="outline" key={item.id + ':' + c.id}
            aria-label={locator(c) + ' · ' + localized(item.summary.values,lang)} aria-current={selected?.id === item.id ? 'true' : undefined}
            href={href('evidence',item.id)} onClick={() => {remember();setSearch('');setFilter('all');}}>{locator(c)}</a>)}</div>
        </div>}
      </section>
      <aside className="panel ad-box">
        <h3>{label('overview')}</h3><p className={overview ? '' : 'muted'}>{overview ? localized(overview,lang) : label('noSummary')}</p>
        {!!lore.agentLore.byWork.get(workId)?.length && <AvatarGroup workId={workId} releaseId={release?.id} href={href('people')}/>}
        {work.creator && <p>{work.creator}</p>}
        {work.originalLanguage && <p className="muted">{label('originalLanguage')} · {language(work.originalLanguage)}</p>}
        {release && <ReleaseFacts release={release}/>}
      </aside>
    </div>
    <div className="ad-toolbar" data-away={away} aria-hidden={!away} inert={!away}>
      <strong>{title(work)}</strong><span>{release && edition(release)}</span>
      {activeLocator && <span>{locator(activeLocator)}</span>}<a href="#ad-media" onClick={e => {e.preventDefault();media.current?.scrollIntoView({block:'start'});}}>{label('backMedia')}</a>
    </div>
    <nav className="ad-tabs" aria-label={label('sections')}>{tabs.map(key =>
      <a key={key} className="outline" href={href(key,key === 'evidence' ? current?.item.id : key === 'claims' ? claim?.id : undefined)}
        aria-current={tab === key ? 'page' : undefined} onClick={remember}>{label(key)}</a>)}</nav>
    {tab==='people' ? <WorkPeople workId={workId} releaseId={release?.id} workHref={workHref} params={params}/> : <div className="ad-workspace">
      <aside className="panel ad-index">
        <button className="outline ad-selector" aria-expanded={selector} aria-controls="ad-index-body" onClick={() => setSelector(!selector)}>{label('select.' + tab)}</button>
        <div id="ad-index-body" data-open={selector}>
          {tab === 'evidence' && items.length >= 8 && <div className="ad-search">
            <input type="search" aria-label={label('find')} placeholder={label('find')} value={search} onChange={e => setSearch(e.target.value)}/>
            <select aria-label={label('filter')} value={filter} onChange={e => setFilter(e.target.value)}>
              {['all','linked','unlocated'].map(key => <option key={key} value={key}>{label('filter.' + key)}</option>)}
            </select>
          </div>}
          {index}
        </div>
      </aside>
      <section className="panel ad-box ad-content" aria-label={label(tab)} ref={details} tabIndex={-1}>
        {tab === 'sources' && (release ? <><h3>{edition(release)}</h3><ReleaseFacts release={release}/>
          {!!references.length && <section className="ad-block ad-references"><h3>{label('references')}</h3>
            {references.map(ref=><p key={ref.id}><a href={workHref(ref.id)}>{title(ref)}</a></p>)}</section>}
          {records.length ? records.map(record => <SourceDetails key={record.id} record={record}/>) : <p className="muted">{arc('noSources')}</p>}</> : <p>{label('noReleases')}</p>)}
        {tab === 'evidence' && (selected && current ? <>
          <h3 lang={lang}>{localized(selected.summary.values,lang)}</h3>
          <PersonRefs kind="evidence" id={selected.id} releaseId={release?.id}/>
          <p className="muted">{release && edition(release)} {activeLocator && ' · ' + locator(activeLocator)}</p>
          {!activeLocator && <p className="ad-status">{label('unlocated')} {alternate && <button className="outline" onClick={() => selectRelease(alternate.id)}>{edition(alternate)}</button>}</p>}
          {playable && current.citations.filter(c => c.sourceRecordId === playable.record.id && located(c)).map(c => c.locator.kind === 'videoRange' && !!duration && c.locator.endMs <= duration &&
            <button className="outline" key={c.id} onClick={() => {
              if (c.locator.kind === 'videoRange') setPlayerRequest({recordId:playable.record.id, start:c.locator.startMs});
              media.current?.scrollIntoView({block:'start'});
            }}>{label(requestedPlayer ? 'seek' : 'loadAndSeek')} {locator(c)}</button>)}
          <div className="ad-block">{hasText && <div className="ad-row">{['original','translation','compare'].map(key =>
            <button className="outline" key={key} aria-pressed={reading === key} onClick={() => setReading(key)}>{label('reading.' + key)}</button>)}</div>}
            {(!current.citations.length ? [undefined] : current.citations).map(c => <div className="ad-quote" key={c?.id ?? 'empty'}>
              {c && <CitationReference citation={c}/>}
              {hasText && reading !== 'translation' && (c?.quote ? <><small>{label('reading.original')} · {language(c.quote.language)}</small>
                <blockquote lang={c.quote.language}>{c.quote.text}</blockquote></> : <p className="muted">{label('noQuote')}</p>)}
              {hasText && reading !== 'original' && (c?.translation ? <><small>{label('reading.translation')} · {language(c.translation.language)} · {label('translation.' + c.translation.attribution)}</small>
                <blockquote lang={c.translation.language}>{c.translation.text}</blockquote>
                {sourceLink(c.translation.url) && <a href={c.translation.url} {...outward}>{label('translationSource')}</a>}</> : <p className="muted">{label('noTranslation')}</p>)}
            </div>)}
          </div>
          <details open className="ad-block"><summary>{label('context')}</summary>
            <p><span className="world-identity" data-world={selected.worldScope}>{arc('world.' + selected.worldScope)}</span> · {label('state.' + selected.worldReview)} · {label('canon.' + selected.canonStatus)}</p>
            {selected.speaker && <p>{[selected.speaker.name,selected.speaker.roleAtTime,selected.speaker.teamAtTime,arc('identity.' + selected.speaker.identityStatus),selected.speaker.identityBasis].filter(Boolean).join(' · ')}</p>}
            {selected.speechIntent && <p>{label('speech.' + selected.speechIntent)}</p>}
            {selected.spokenAt && <p>{selected.spokenAt}</p>}
            {selected.context && <p>{selected.context}</p>}
            {current.citations.filter(c => c.context).map(c => <p key={c.id}>{lore.records.get(c.sourceRecordId)?.channel} · {c.context}</p>)}
            {!selected.speaker && !selected.context && !current.citations.some(c => c.context) && <p className="muted">{label('noContext')}</p>}
          </details>
          <details open className="ad-block"><summary>{label('claims')}</summary>
            {current.count ? claims.filter(c => c.links.some(link => link.evidenceId === selected.id)).map(c =>
              <p key={c.id}><a lang={lang} href={href('claims',c.id)} onClick={remember}>{localized(c.statement.values,lang)}</a>
                {' · '}{label('stance.' + c.links.find(link => link.evidenceId === selected.id)!.stance)}</p>) : <p className="muted">{label('noClaims')}</p>}
          </details>
          <details className="ad-block"><summary>{label('verification')}</summary>
            {current.citations.map(c => <div key={c.id}><p>{locator(c)} · {label('state.' + c.locationReview)} {c.checkedAt}</p>
              <SourceDetails record={lore.records.get(c.sourceRecordId)!}/></div>)}

          </details>
        </> : <><p>{label(items.length ? 'noResults' : 'noEvidence')}</p>{!!items.length &&
          <button className="outline" onClick={() => {setSearch('');setFilter('all');}}>{arc('clear')}</button>}</>)}
        {tab === 'claims' && (claim ? <>
          <h3 lang={lang}>{localized(claim.statement.values,lang)}</h3>
          {lore.historicalEvents.includes(claim) && <p className="portfolio-query">{label('portfolioHistorical')}</p>}
          {lore.currentFacts.includes(claim) && <p className="portfolio-query">{label('portfolioCurrent')}</p>}
          <PersonRefs kind="claim" id={claim.id}/>
          <dl className="ad-facts">
            <dt>{label(published.has(claim.id) ? 'level' : 'recordedLevel')}</dt><dd>{label('level.' + (claim.evidenceLevel ?? 'unknown'))}</dd>
            <dt>{label('review')}</dt><dd>{label('state.' + claim.reviewStatus)}</dd>
            {claim.domain && <><dt>{label('domain')}</dt><dd>{label('domain.' + claim.domain)}</dd></>}
            {claim.applicability && <><dt>{label('applicability')}</dt><dd>
              {[label('applicability.' + claim.applicability.status), claim.applicability.period].filter(Boolean).join(' · ')}
            </dd></>}
            <dt>{label('history')}</dt><dd>{label('history.' + claim.historicalStatus)} {claim.validity}</dd>
            <dt>{arc('world')}</dt><dd><span className="world-identity" data-world={claim.worldScope}>{arc('world.' + claim.worldScope)}</span> · {label('state.' + claim.worldReview)}</dd>
          </dl>
          {!lore.isArchiveClaim(claim.id) && <div className="ad-status"><strong>{label('unpublished')}</strong><ul>
            {lore.publicationIssues.get(claim.id)?.map((issue,i) => <li key={i}>{label('issue.' + issue.split(': ')[0], {id:issue.split(': ')[1] ?? ''})}</li>)}</ul></div>}
          {claim.rationale && <section className="ad-block"><h3>{label('assessment')}</h3><p>{claim.rationale}</p></section>}
          <div className="portfolio-stances">{(['supports','qualifies','refutes'] as const).map(stance => {
            const links = claim.links.filter(link => link.stance === stance);
            return links.length > 0 && <section className="ad-block" key={stance} data-stance={stance}><h3>{label('stance.' + stance)}</h3>{links.map(link => {
              const item = lore.evidence.get(link.evidenceId)!;
              const sourceWork = lore.works.get(item.workId)!;
              const citations = item.citations.filter(c => link.citationIds.includes(c.id));
              const targetRelease = citations.length ? lore.records.get(citations[0].sourceRecordId)?.releaseId : undefined;
              return <div className="ad-block" key={item.id}><small>{title(sourceWork)}</small><p><a lang={lang}
                href={item.workId === workId && !targetRelease ? href('evidence',item.id) : workHref(item.workId,{
                  evidence:item.id,...(targetRelease ? {release:targetRelease} : {}),
                })} onClick={() => {remember();setSearch('');setFilter('all');}}>{localized(item.summary.values,lang)}</a></p>
                <p className="muted">{link.id?.includes('-U-') && <strong>{label('crossReview')} · </strong>}{link.rationale}</p>
                {link.developerAssessment && <p>{[link.developerAssessment.wording,link.developerAssessment.applicability,link.developerAssessment.historicalValidity].join(' · ')}</p>}
                {citations.map(c => <p key={c.id}><a href={workHref(item.workId,{evidence:item.id,release:lore.records.get(c.sourceRecordId)!.releaseId})} onClick={() => {remember();setSearch('');setFilter('all');}}>
                  {lore.records.get(c.sourceRecordId)?.channel} · {locator(c)}</a></p>)}
              </div>;
            })}</section>;
          })}</div>
          {(['conflictingClaimIds','supersedesClaimIds'] as const).map(key => {
            const relatedIds = new Set([...claim[key], ...lore.data.claims.filter(c => c[key].includes(claim.id)).map(c => c.id)]);
            const related = [...relatedIds].map(id => lore.claims.get(id)!).filter(c => visible(c.id));
            return related.length > 0 && <section className="ad-block" key={key}><h3>{label(key)}</h3>{related.map(other => {
              const otherWorks = other.links.map(link => lore.evidence.get(link.evidenceId)?.workId);
              const target = otherWorks.includes(workId) ? workId : otherWorks.find(Boolean);
              return <p key={other.id} lang={lang}>{target ?
                <a href={workHref(target,{claim:other.id})} onClick={remember}>{localized(other.statement.values,lang)}</a> : localized(other.statement.values,lang)}</p>;
            })}</section>;
          })}
        </> : <p>{label('noClaims')}</p>)}
      </section>
    </div>}
    {(sequence?.previous || sequence?.next) && <nav className="ad-reading-bottom" aria-label={label('readingNeighbors')}>
      {readingLink('previous',false)}
      {readingLink('next',false)}
    </nav>}
    </div>
  </PersonPreviewProvider>;
}
