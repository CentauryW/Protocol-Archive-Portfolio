import {navigateWithWorkSource} from './loreNavigation';
import {useLabels} from './archiveLabels';
import {useLayoutEffect,useRef} from 'react';
import {useTranslation} from 'react-i18next';
import {agents,lore} from './data';
import {counts,type Participation} from './agentLore';
import {detailHref,position} from './archiveDetailModel';
import {localized} from './i18n';
import {roles} from './evidenceSchema';
import {openWork} from './loreReading';
import type {Agent} from './model';
import './agent-lore.css';

const unique = <T,>(list:T[])=>[...new Set(list)];
const views=['works','evidence','claims'] as const;
type View=typeof views[number];
const dates=new Map(lore.data.works.map(w=>{
  const releases=lore.releasesByWork.get(w.id)??[];
  const first=(list:typeof releases)=>list.map(r=>(r.publishedAt??r.patchDate)?.slice(0,10)).filter(Boolean).sort()[0];
  return [w.id,first(releases.filter(r=>r.editionKind==='original'))??first(releases)];
}));
function compareDate(a:string|undefined,b:string|undefined,latest=false){
  if(!a||!b)return Number(!a)-Number(!b);
  return (latest?-1:1)*a.localeCompare(b);
}
function entries(rows:Participation[],view:View,lang:string,role:string,search:string,latest:boolean){
  const buckets=new Map<string,Participation[]>();
  for(const row of rows){
    if(role&&role!==row.role)continue;
    if(view==='works'?row.target.kind==='claim':row.target.kind!==(view==='claims'?'claim':'evidence'))continue;
    const key=view==='works'?row.workIds[0]:row.target.id;
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key)!.push(row);
  }
  return [...buckets].map(([id,links])=>{
    const claim=view==='claims'?lore.claims.get(id):undefined;
    const item=view==='evidence'?lore.evidence.get(id):undefined;
    const support=claim?.links.filter(l=>l.stance==='supports' && lore.qualifyingSupport.get(claim.id)?.has(l.evidenceId))
      .map(l=>lore.evidence.get(l.evidenceId)!.workId).sort((a,b)=>compareDate(dates.get(a),dates.get(b))||a.localeCompare(b));
    const workId=support?.[0]??links[0].workIds[0]??'';
    const work=lore.works.get(workId)!;
    const title=localized(claim?.statement.values??item?.summary.values??work.title,lang,work.originalLanguage??undefined);
    const refs=[...new Map(links.flatMap(l=>l.refs).map(r=>[JSON.stringify([r.evidenceId,r.citation.id]),r])).values()];
    const first=refs.find(ref=>links.some(l=>l.releaseIds.includes(ref.releaseId)))??refs[0];
    return {id,workId,title,historicalTrace:!!claim&&!support?.length,date:claim&&!support?.length?undefined:dates.get(workId),links,refs,claim,
      position:view==='evidence'&&first?position(first.citation):Infinity,
      axis:first?JSON.stringify([first.releaseId,first.citation.locator.kind]):'',
      query:claim?{claim:id}:item?{evidence:id,...(first&&links.some(l=>l.releaseIds.includes(first.releaseId))?{release:first.releaseId}:{})}:{}};
  }).filter(row=>[row.title,...row.refs.flatMap(r=>Object.values(lore.evidence.get(r.evidenceId)!.summary.values))].join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a,b)=>compareDate(a.date,b.date,latest)||a.workId.localeCompare(b.workId)||a.axis.localeCompare(b.axis)||a.position-b.position||a.id.localeCompare(b.id));
}
export function ProfileLore({item,compact,query,setQuery}:{item:Agent;compact:boolean;query:string;setQuery:(query:string)=>void}){
  const {t,i18n}=useTranslation(), tr=(k:string)=>t('lore.'+k);
  const {locator}=useLabels();
  const root=useRef<HTMLElement>(null);
  const params=new URLSearchParams(query), base='#/agents/'+item.id;
  function change(key:string,value:string){
    if(value)params.set(key,value);else params.delete(key);
    history.replaceState(history.state,'',base+'?'+params);
    setQuery(params.toString());
  }
  const current=lore.agentLore.byPerson.get(item.id)??[];
  const unknown=lore.agentLore.byPerson.get('unknown/'+item.canonicalAgentId)??[];
  const stats=counts(current), unknownStats=counts(unknown);
  const view=views.find(v=>v===params.get('view'))??'works';
  const lang=i18n.language,role=params.get('role')??'',search=params.get('q')??'',latest=params.get('sort')==='latest';
  const restoration='profile-lore:'+location.hash;
  function remember(){
    if(!root.current)return;
    try{sessionStorage.setItem(restoration,JSON.stringify({
      opened:Array.from(root.current.querySelectorAll<HTMLDetailsElement>('details[data-key]')).filter(d=>d.open).map(d=>d.dataset.key),
      focus:(document.activeElement as HTMLElement)?.dataset.focus,scroll:root.current.closest('main')?.scrollTop
    }));}catch{/* Storage is optional. */}
  }
  useLayoutEffect(()=>{
    if(compact)return;
    try{
      const saved=JSON.parse(sessionStorage.getItem(restoration)??'null');
      if(!saved||!root.current)return;
      for(const d of root.current.querySelectorAll<HTMLDetailsElement>('details[data-key]'))d.open=saved.opened.includes(d.dataset.key);
      Array.from(root.current.querySelectorAll<HTMLElement>('[data-focus]')).find(e=>e.dataset.focus===saved.focus)?.focus({preventScroll:true});
      root.current.closest('main')?.scrollTo(0,saved.scroll);
    }catch{/* A fresh profile starts at the top. */}
  },[item.id]);
  const workTitle=(id:string)=>localized(lore.works.get(id)!.title,lang);
  function section(rows:Participation[],group:string){
    const results=entries(rows,view,lang,role,search,latest);
    const ids=unique(results.map(r=>r.workId).filter(id=>id && !lore.works.get(id)?.referenceForWorkId));
    const limitKey='limit-'+group;
    const limit=Math.max(32,Number(params.get(limitKey))||32);
    function jump(workId:string,query:Record<string,string>,label:string,key:string){
      if(!workId)return <span>{label}</span>;
      return <a href={detailHref(workId,query)} data-focus={group+'/'+key} onClick={e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();remember();openWork(workId,{profile:true,hash:location.hash,ids:ids.includes(workId)||lore.works.get(workId)?.referenceForWorkId?ids:[...ids,workId]},query);
      }}>{label}</a>;
    }
    return <div className={'lore-results '+(view==='works'&&params.get('mode')==='cards'?'lore-grid':'')}>{!results.length&&<p>{tr('empty')}</p>}
      {results.slice(0,limit).map(r=><article key={r.id}><small>{r.date??tr('undated')} · {unique(r.links.map(l=>tr(l.role))).join(' / ')}</small>
        <h4>{jump(r.workId,Object.fromEntries(Object.entries(r.query).filter((e):e is [string,string]=>!!e[1])),r.historicalTrace?tr('trace')+' · '+r.title:r.title,r.id)}</h4>
        {r.claim&&<p>{t('detail.history.'+r.claim.historicalStatus)} · {t('detail.level.'+(r.claim.evidenceLevel??'unknown'))}</p>}
        <details data-key={group+'/'+r.id}><summary>{tr(r.historicalTrace?'trace':r.claim?'chain':'locations')}</summary>
          {r.historicalTrace&&<p>{r.claim?.rationale} · {t('detail.issue.missing qualifying support')}</p>}
          {r.claim?r.claim.links.map(edge=>{
            const ev=lore.evidence.get(edge.evidenceId)!;
            return <p key={ev.id}>{t('detail.stance.'+edge.stance)} · {jump(ev.workId,{claim:r.id},workTitle(ev.workId),r.id+ev.id)} · {localized(ev.summary.values,lang)}</p>;
          }):r.refs.map(ref=><p key={ref.evidenceId+'/'+ref.citation.id}>
            {jump(ref.workId,{evidence:ref.evidenceId,release:ref.releaseId},localized(lore.evidence.get(ref.evidenceId)!.summary.values,lang),r.id+ref.evidenceId+ref.citation.id)}
            {' · '+unique(r.links.filter(l=>l.refs.some(c=>c.evidenceId===ref.evidenceId&&c.citation.id===ref.citation.id)).map(l=>tr(l.role))).join(' / ')}
            {!r.links.some(l=>l.releaseIds.includes(ref.releaseId))&&' · '+tr('rangeUnknown')}{' · '+locator(ref.citation)} · {lore.records.get(ref.sourceId)!.channel}
          </p>)}</details></article>)}{results.length>limit&&<button className="outline" onClick={()=>change(limitKey,String(limit+32))}>{t('arc.more')}</button>}</div>;
  }
  if(compact)return <section className="lore"><p>{views.map(v=>tr(v)+' '+stats[v]).join(' · ')}</p>
    {entries(current,'works',lang,'','',false).slice(0,3).map(r=><p key={r.id}><a href={detailHref(r.workId)}>{r.title}</a><br/>{r.date??tr('undated')} · {unique(r.links.map(l=>tr(l.role))).join(' / ')}</p>)}
    {!stats.works&&<p>{tr('empty')}</p>}<p>{tr('unknown')} · {views.map(v=>tr(v)+' '+unknownStats[v]).join(' · ')}</p><a href={base+'?tab=lore'}>{tr('allLore')}</a></section>;
  const other=agents.find(a=>a.canonicalAgentId===item.canonicalAgentId&&a.id!==item.id);
  const back=params.get('source');
  const historicalPeople=lore.agentLore.history.filter(r=>r.target.kind==='claim' && lore.agentLore.links.get(r.id)?.status!=='superseded');
  return <section className="lore" ref={root}>
    <small>DEMO</small>
    {other&&<a className="outline world-identity" data-world={other.world} href={'#/agents/'+other.id+'?'+params} onClick={event=>{
      if(!back||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();navigateWithWorkSource(event.currentTarget.hash,back);
    }}>{t(other.world+'Earth')} →</a>}
    <div className="lore-controls">{views.map(v=><button className="outline" aria-pressed={view===v} key={v} onClick={()=>change('view',v)}>{tr(v)} <b>{stats[v]}</b></button>)}</div>
    <div className="lore-controls"><input type="search" aria-label={t('arc.search')} placeholder={t('arc.search')} value={search} onChange={e=>change('q',e.target.value)}/>
      <select aria-label={tr('role')} value={role} onChange={e=>change('role',e.target.value)}><option value="">{tr('allRoles')}</option>{[...roles,'legacy'].map(k=><option key={k} value={k}>{tr(k)}</option>)}</select>
      <select aria-label={t('arc.sort')} value={latest?'latest':'oldest'} onChange={e=>change('sort',e.target.value)}>{['oldest','latest'].map(k=><option key={k} value={k}>{t('arc.sort.'+k)}</option>)}</select>
      {view==='works'&&<button className="outline" onClick={()=>change('mode',params.get('mode')==='cards'?'list':'cards')}>{t(params.get('mode')==='cards'?'arc.list':'arc.gallery')}</button>}</div>
    {view==='claims'&&<small>{tr('claimDate')}</small>}
    <h3>{t(item.world+'Earth')}</h3>{section(current,'current')}
    <details data-key="unknown" open><summary>{tr('unknown')} · {unknownStats[view]}</summary>{section(unknown,'unknown')}</details>
    {view==='claims'&&[item.id,'unknown/'+item.canonicalAgentId].map(key=>{
      const matching=historicalPeople.filter(r=>r.key===key);
      return matching.length>0&&<details key={key} data-key={'history/'+key}><summary>{t('detail.history')} · {key===item.id?t(item.world+'Earth'):tr('unknown')}</summary>{section(matching,'history/'+key)}</details>;
    })}
  </section>;
}
