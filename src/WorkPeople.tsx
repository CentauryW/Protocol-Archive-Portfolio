import {navigateWithWorkSource} from './loreNavigation';
import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {agents,gameById,lore} from './data';
import {counts,type Participation,type Person} from './agentLore';
import {localized} from './i18n';
import {roles} from './evidenceSchema';
import './agent-lore.css';

function identities(rows:Participation[]){
  return [...new Map(rows.map(r=>[r.key,r])).values()];
}
type PreviewSelection = {person:Person;anchor:HTMLButtonElement};
const PreviewContext = createContext<{active?:PreviewSelection;select:(value:PreviewSelection)=>void}|null>(null);

export function PersonPreviewProvider({workId,releaseId,remember,children}:{
  workId:string;releaseId?:string;remember:(anchor:HTMLButtonElement)=>void;children:ReactNode;
}){
  const [selection,setSelection]=useState<PreviewSelection & {hash:string}>();
  const active=selection?.hash===location.hash?selection:undefined;
  function close(restore=true){
    setSelection(undefined);
    if(restore)active?.anchor.focus({preventScroll:true});
  }
  return <PreviewContext.Provider value={{active,select:value=>setSelection({...value,hash:location.hash})}}>
    {children}
    {active&&<PersonPreview key={active.anchor.dataset.personTrigger} {...active} workId={workId}
      releaseId={releaseId} remember={()=>remember(active.anchor)} close={close}/>}
  </PreviewContext.Provider>;
}

function PersonPreview({person,anchor,workId,releaseId,remember,close}:PreviewSelection & {
  workId:string;releaseId?:string;remember:()=>void;close:(restore?:boolean)=>void;
}){
  const {t,i18n}=useTranslation();
  const dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null);
  function dismissPreview(restore=true){
    dialog.current?.close();
    close(restore);
  }
  const onClose=useRef(dismissPreview);
  onClose.current=dismissPreview;
  useLayoutEffect(()=>{
    const node=dialog.current!;
    const narrow=matchMedia('(max-width: 655px)');
    function position(){
      if(narrow.matches)return;
      const rect=anchor.getBoundingClientRect();
      const {offsetWidth:width,offsetHeight:height}=node;
      const gap=10,edge=12;
      const left=rect.right+gap+width<=innerWidth-edge?rect.right+gap:
        rect.left-gap-width>=edge?rect.left-gap-width:rect.left;
      const top=left===rect.left
        ? rect.bottom+gap+height<=innerHeight-edge?rect.bottom+gap:rect.top-gap-height
        : rect.top;
      node.style.left=Math.max(edge,Math.min(left,innerWidth-width-edge))+'px';
      node.style.top=Math.max(edge,Math.min(top,innerHeight-height-edge))+'px';
    }
    function open(){
      if(node.open)node.close();
      node.dataset.mode=narrow.matches?'modal':'anchored';
      if(narrow.matches)node.showModal();else node.show();
      position();
      closeButton.current?.focus({preventScroll:true});
    }
    function dismiss(event:MouseEvent){
      const target=event.target as Element;
      if(target.closest('[data-person-trigger]'))return;
      const bounds=node.getBoundingClientRect();
      const outside=!node.contains(target)||event.clientX<bounds.left||event.clientX>bounds.right||
        event.clientY<bounds.top||event.clientY>bounds.bottom;
      if(outside)onClose.current();
    }
    function escape(event:KeyboardEvent){
      if(event.key==='Escape'){event.preventDefault();onClose.current();}
    }
    function focusOutside(event:FocusEvent){
      if(!narrow.matches&&!node.contains(event.target as Node)&&event.target!==anchor)onClose.current(false);
    }
    open();
    const observer=new ResizeObserver(position);
    observer.observe(node);
    narrow.addEventListener('change',open);
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,true);
    document.addEventListener('click',dismiss,true);
    document.addEventListener('keydown',escape,true);
    document.addEventListener('focusin',focusOutside);
    return ()=>{
      document.removeEventListener('focusin',focusOutside);
      document.removeEventListener('keydown',escape,true);
      document.removeEventListener('click',dismiss,true);
      window.removeEventListener('scroll',position,true);
      window.removeEventListener('resize',position);
      narrow.removeEventListener('change',open);
      observer.disconnect();
      if(node.open)node.close();
    };
  },[anchor]);
  const {agent,world}=person;
  const canonical=agent.canonicalAgentId, game=gameById.get(canonical), lang=i18n.language;
  const name=localized(agent.name,lang,agent.originalLanguage);
  const rows=lore.agentLore.byCanonical.get(canonical)??[];
  const participation=[...(lore.agentLore.byWork.get(workId)??[]),...lore.agentLore.history.filter(row=>
    row.target.kind==='claim'&&row.workIds.includes(workId)&&lore.agentLore.links.get(row.id)?.status==='current')];
  const verified=[...new Set(participation.filter(row=>row.key===person.key&&row.role!=='legacy'&&
    (row.target.kind==='claim'||row.releaseIds.includes(releaseId??''))).map(row=>row.role))];
  const params=new URLSearchParams({tab:'lore',source:location.hash});
  const href=(id:string)=>'#/agents/'+id+'?'+params;
  const works=(set:Participation[])=>new Set(set.flatMap(r=>r.workIds)).size;
  return createPortal(<dialog id="work-person-preview" className="lore-dialog person-preview" data-world={world}
    ref={dialog} aria-labelledby="work-person-preview-name" onCancel={event=>{event.preventDefault();dismissPreview();}}
    onClick={event=>{
      const link=(event.target as Element).closest('a');
      if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      remember();
      navigateWithWorkSource(link.hash,location.hash);
    }}>
    <header className="person-preview-heading">
      <img width="52" height="52" alt="" src={import.meta.env.BASE_URL+agent.portrait}/>
      <div><h3 id="work-person-preview-name">{name}</h3>
        <div className="world-identity" data-world={world}>{t(world==='unknown'?'lore.unknown':'arc.world.'+world)}</div>
        {game&&<small>{localized(game.role,lang)}</small>}</div>
      <button className="icon-button" ref={closeButton} type="button" aria-label={t('close')} onClick={()=>dismissPreview()}><X size={17}/></button>
    </header>
    {game&&<p>{localized(game.description,lang)}</p>}
    <section className="person-preview-participation"><h4>{t('lore.verifiedParticipation')}</h4>
      <p>{verified.length?verified.map(role=>t('lore.'+role)).join(' · '):t('lore.noVerifiedParticipation')}</p></section>
    <div className="person-preview-actions">
      {world==='unknown'?<>
        {agents.filter(a=>a.canonicalAgentId===canonical).map(a=><a key={a.id} href={href(a.id)}>{t(a.world+'Earth')} · {t('lore.works')} {counts(rows.filter(r=>r.key===a.id)).works}</a>)}
        {['unknown','all'].map(group=><a key={group} href={'#/archives?'+new URLSearchParams({agent:canonical,source:location.hash,...(group==='unknown'?{personWorld:'unknown'}:{})})}>{t('lore.'+group)} · {works(group==='unknown'?rows.filter(r=>r.world==='unknown'):rows)}</a>)}
      </>:<a className="outline" href={href(person.key)}>{t('openFullDossier')}</a>}
    </div>
  </dialog>,document.body);
}

function PersonLink({person,trigger,avatar=false}:{person:Person;trigger:string;avatar?:boolean}){
  const {t,i18n}=useTranslation();
  const preview=useContext(PreviewContext)!;
  const name=localized(person.agent.name,i18n.language,person.agent.originalLanguage);
  const label=name+' · '+t('arc.world.'+person.world);
  const id=trigger+'/'+person.key;
  const expanded=preview.active?.anchor.dataset.personTrigger===id;
  return <button type="button" className="lore-person" data-world={person.world} data-person-trigger={id}
    aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={expanded}
    aria-controls={expanded?'work-person-preview':undefined} onClick={event=>preview.select({person,anchor:event.currentTarget})}>
    {avatar?<img loading="lazy" alt="" width="30" height="30" src={import.meta.env.BASE_URL+person.agent.portrait}/>:label}
  </button>;
}
export function AvatarGroup({workId,releaseId,href}:{workId:string;releaseId?:string;href:string}){
  const ref=useRef<HTMLDivElement>(null),[limit,setLimit]=useState(4),{t}=useTranslation();
  const rows=identities((lore.agentLore.byWork.get(workId)??[]).filter(r=>r.target.kind!=='claim'&&r.releaseIds.includes(releaseId??'')));
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    const observer=new ResizeObserver(()=>setLimit(Math.min(8,Math.max(1,Math.floor((el.clientWidth-130)/38)))));
    observer.observe(el);return ()=>observer.disconnect();
  },[rows.length]);
  return <div className="lore-avatars" ref={ref}>{rows.slice(0,limit).map(r=><PersonLink key={r.key} person={r} trigger="avatar" avatar/>)}
    {rows.length>limit&&<small>+{rows.length-limit}</small>}<a href={href}>{t('lore.people')}</a></div>;
}
export function PersonRefs({kind,id,releaseId}:{kind:'evidence'|'claim';id:string;releaseId?:string}){
  const {t}=useTranslation();
  const rows=[...lore.agentLore.byTarget.get(kind+'/'+id)??[],...lore.agentLore.history.filter(r=>kind==='claim'&&r.target.kind===kind&&r.target.id===id&&lore.agentLore.links.get(r.id)?.status!=='superseded')];
  return <div className="lore-controls">{rows.filter(r=>kind==='claim'||r.releaseIds.includes(releaseId??'')).map(r=><span key={r.id}>{t('lore.'+r.role)} · <PersonLink person={r} trigger={kind+'/'+id+'/'+r.id}/></span>)}</div>;
}
export function WorkPeople({workId,releaseId,workHref,params}:{workId:string;releaseId?:string;params:URLSearchParams;workHref:(id:string,q:Record<string,string>)=>string}){
  const {t,i18n}=useTranslation(),tr=(k:string)=>t('lore.'+k);
  const all=params.get('scope')==='all',role=params.get('role')??'';
  function change(key:string,value:string){
    const q=new URLSearchParams(params);if(value)q.set(key,value);else q.delete(key);
    location.hash=workHref(workId,Object.fromEntries(q));
  }
  const history=lore.agentLore.history.filter(r=>r.target.kind==='claim'&&r.workIds.includes(workId)&&lore.agentLore.links.get(r.id)?.status!=='superseded');
  const rows=[...lore.agentLore.byWork.get(workId)??[],...history].filter(r=>(!role||r.role===role)&&(all||r.releaseIds.includes(releaseId??'')));
  function section(isClaim:boolean){
    const group=rows.filter(r=>(r.target.kind==='claim')===isClaim);
    return <section><h3>{tr(isClaim?'indirect':group.length && group.every(r=>r.role==='officialMention')?'officialMention':'direct')}</h3>{!group.length&&<p>{tr('empty')}</p>}
      {identities(group).map(p=><article key={p.key}><PersonLink person={p} trigger={isClaim?'claim-index':'direct-index'}/>
        <details><summary>{[...new Set(group.filter(r=>r.key===p.key).map(r=>tr(r.role)))].join(' / ')}</summary>
          {group.filter(r=>r.key===p.key).map(r=><div key={r.id}><strong>{tr(r.role)}</strong>
            {r.role!=='legacy'&&<p>{lore.agentLore.links.get(r.id)?.basis} {lore.agentLore.links.get(r.id)?.notes}</p>}
            {r.target.kind==='claim'&&<p><a href={workHref(workId,{claim:r.target.id})}>{localized(lore.claims.get(r.target.id)!.statement.values,i18n.language)}</a> · {t('detail.history.'+lore.claims.get(r.target.id)!.historicalStatus)}</p>}
            {!r.releaseIds.length&&<small> · {tr('rangeUnknown')}</small>}
            {r.refs.filter(ref=>all||ref.releaseId===releaseId).map(ref=><p key={ref.evidenceId+'/'+ref.citation.id}>
              <a href={workHref(ref.workId,{evidence:ref.evidenceId,release:ref.releaseId})}>{localized(lore.evidence.get(ref.evidenceId)!.summary.values,i18n.language)}</a>
              {' · '+lore.releases.get(ref.releaseId)!.platform} · {t('arc.'+lore.releases.get(ref.releaseId)!.editionKind)}
              {ref.releaseId!==releaseId&&' · '+tr('otherRelease')}</p>)}</div>)}</details></article>)}</section>;
  }
  return <div className="panel lore lore-work"><div className="lore-controls">
    <select aria-label={tr('scope')} value={all?'all':'current'} onChange={e=>change('scope',e.target.value)}>{['current','all'].map(k=><option key={k} value={k}>{tr(k+'Release')}</option>)}</select>
    <select aria-label={tr('role')} value={role} onChange={e=>change('role',e.target.value)}><option value="">{tr('allRoles')}</option>{[...roles,'legacy'].map(k=><option key={k} value={k}>{tr(k)}</option>)}</select></div>
    {section(false)}{section(true)}</div>;
}
