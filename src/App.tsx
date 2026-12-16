import {archiveRoute} from './archiveDetailModel';
import {navigateWithWorkSource,returnToSource} from './loreNavigation';
import {AgentLibrary} from './AgentLibrary';
import {Archives, isArchiveRoute} from './Archives';
import {Search} from './Search';
import {EvidenceList} from './EvidenceList';
import {Dossier} from './Dossier';
import {useTranslation} from 'react-i18next';
import {localized,languages,chooseLanguage} from './i18n';
import type {Localized} from './model';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, ChevronDown, CircleHelp, Crosshair, Database, Globe2, Layers3, Maximize, Minus, Network, Plus, Settings2, Shield, Users, X } from 'lucide-react';
import { agents, agentById, events, lore, relationships, theories } from './data';
import { Graph } from './Graph';
import { evidenceTypes, relationTypes } from './model';
import type { Agent, EvidenceLevel, Mode, RelationType } from './model';
import { dossierWidthLimits } from './settings';
import { usePreferences, type Preferences } from './preferences';

const navigation = [
  ['network',Network],['agents',Users],
  ['worlds',Globe2],['timeline',Activity],
  ['archives',Database],['mysteries',CircleHelp],
  ['collection',Bookmark],
] as const;
type Page = typeof navigation[number][0];
const modes = [['force'],['dual'],['ego']] as const;
const asset = (agent:Agent)=>import.meta.env.BASE_URL+agent.portrait;

export function App() {
  const [prefs,update]=usePreferences();
  const {t,i18n}=useTranslation();
  const lang=i18n.language;
  const local=(value:Localized|null,original="en")=>localized(value,lang,original);
  const name=(agent:Agent)=>local(agent.name,agent.originalLanguage);
  const world=(value:string)=>value==='alpha'?t('alphaEarth'):t('omegaEarth');
  const readProfile=()=>{const id=window.location.hash.slice('#/agents/'.length).split('?')[0];return window.location.hash.startsWith('#/agents/')&&agentById.has(id)?id:'';};
  const [profile,setProfile]=useState(readProfile);
  const readProfileSource=()=>new URLSearchParams(location.hash.split('?')[1]).get('source')??'';
  const [profileSource,setProfileSource]=useState(readProfileSource);
  const sourceWork=lore.works.get(archiveRoute(profileSource)?.work??'');
  const returnWork=useRef<HTMLAnchorElement>(null);
  useLayoutEffect(()=>{
    const link=returnWork.current;
    if(link){
      link.closest('main')?.scrollTo(0,0);
      link.focus({preventScroll:true});
    }
  },[profile,profileSource]);
  const [page,setPage]=useState<Page>(()=>readProfile()?'agents':location.hash==='#/network'?'network':'archives');
  useEffect(()=>{
    function route(){
      const id=readProfile();
      setProfile(id);
      setProfileSource(id?readProfileSource():'');
      if(location.hash==='#/network')setPage('network');
      else if(isArchiveRoute() || !location.hash)setPage('archives');
      else if(id){setSelected(id);setPage('agents');}
      else setPage(current=>current==='archives'?'network':current);
    }
    window.addEventListener('hashchange',route);
    return()=>window.removeEventListener('hashchange',route);
  },[]);
  function clearProfile(){if(window.location.hash.startsWith('#/agents/') || isArchiveRoute())window.history.replaceState(null,'',location.pathname+location.search);setProfile('');}
  function navigate(id:Page){
    if(id==='archives' && isArchiveRoute())return;
    if(id==='archives')window.location.hash='/archives';
    else {
      clearProfile();
      if(id==='network')window.location.hash='/network';
    }
    setPage(id);
    setEventId('');
  }
  const [requested,setSelected]=useState(readProfile);
  const [eventId,setEventId]=useState('');
  const [collapsed,setCollapsed]=useState(false);
  const [activeEdge,setActiveEdge]=useState('');
  const [settings,setSettings]=useState(false);
  const [history,setHistory]=useState<string[]>([]);
  const [depth,setDepth]=useState(1);
  const [revision,setRevision]=useState(0);
  const [camera,setCamera]=useState({action:'reset',sequence:0});
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{document.documentElement.lang=lang;},[lang]);
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){setSettings(false);setExpanded(false);}
    };
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[]);
  const filtered=useMemo(()=>{
    const nodes=agents.filter(item=>prefs.world==='all'||item.world===prefs.world);
    const ids=new Set(nodes.map(item=>item.id));
    const edges=relationships.filter(edge=>ids.has(edge.sourceAgentId)&&ids.has(edge.targetAgentId)
      &&(prefs.relation==='all'||edge.relationshipType===prefs.relation)
      &&(edge.verificationStatus==='demo'?prefs.demo:prefs.evidence.includes(edge.evidenceLevel)));
    const linked=new Set(edges.flatMap(e=>[e.sourceAgentId,e.targetAgentId]));
    return {nodes:prefs.relation==="all"?nodes:nodes.filter(a=>linked.has(a.id)),edges};
  },[prefs.world,prefs.relation,prefs.evidence,prefs.demo]);
  const selected=page!=="network"||filtered.nodes.some(a=>a.id===requested)?requested:"";
  const agent=agentById.get(selected);
  const visible=useMemo(()=>{
    if(prefs.mode!=='ego')return filtered;
    const center=filtered.nodes.find(item=>item.id===selected);
    if(!center)return filtered;
    const ids=new Set([center.id]);
    for(let index=0;index<depth;index++){
      const current=new Set(ids);
      for(const edge of filtered.edges){
        if(current.has(edge.sourceAgentId))ids.add(edge.targetAgentId);
        if(current.has(edge.targetAgentId))ids.add(edge.sourceAgentId);
      }
    }
    return {nodes:[center,...filtered.nodes.filter(item=>item.id!==center.id&&ids.has(item.id))],
      edges:filtered.edges.filter(edge=>ids.has(edge.sourceAgentId)&&ids.has(edge.targetAgentId))};
  },[filtered,prefs.mode,selected,depth]);
  const relation=visible.edges.find(edge=>edge.id===activeEdge);
  function select(id:string){
    if(prefs.mode==='ego'&&selected&&selected!==id)setHistory(previous=>[...previous,selected]);
    setSelected(id);setActiveEdge('');setCollapsed(false);
  }
  function openAgent(id:string,source=''){
    select(id);setProfile(id);setProfileSource(source);setPage('agents');
    const hash='#/agents/'+id;
    if(source)navigateWithWorkSource(hash+'?'+new URLSearchParams({source}),source);
    else window.location.hash=hash;
  }
  function openEdge(id:string){clearProfile();
    const edge=relationships.find(item=>item.id===id);
    if(!edge)return;
    const primary=agentById.get(edge.sourceAgentId);
    const target=agentById.get(edge.targetAgentId);
    if(prefs.world!=='all'&&(primary?.world!==prefs.world||target?.world!==prefs.world))update('world','all');
    if(prefs.relation!=='all'&&prefs.relation!==edge.relationshipType)update('relation','all');
    if(edge.verificationStatus!=='demo'&&!prefs.evidence.includes(edge.evidenceLevel))update('evidence',[...prefs.evidence,edge.evidenceLevel]);
    if(edge.verificationStatus==='demo')update('demo',true);
    select(edge.sourceAgentId);setActiveEdge(id);setPage('network');
  }
  function changeWorld(next:Preferences['world']){
    update('world',next);setActiveEdge('');
    if(agent&&next!=='all'&&agent.world!==next){
      const counterpart=agents.find(item=>item.world===next&&item.canonicalAgentId===agent?.canonicalAgentId);
      const fallback=agents.find(item=>item.world===next);
      if(counterpart||fallback)select((counterpart??fallback)!.id);
    }
  }
  function toggleFavorite(id:string){
    update('favorites',prefs.favorites.includes(id)?prefs.favorites.filter(value=>value!==id):[...prefs.favorites,id]);
  }
  const toggleEvidence=(level:EvidenceLevel)=>{setActiveEdge('');update('evidence',prefs.evidence.includes(level)?prefs.evidence.filter(value=>value!==level):[...prefs.evidence,level]);};
  const sourceList=(ids:string[])=><EvidenceList ids={ids}/>;
  function openEvent(id:string){clearProfile();setEventId(id);setPage('timeline');}
  function favoriteButton(id:string){
    const saved=prefs.favorites.includes(id);
    return <button className="outline full" onClick={()=>toggleFavorite(id)} aria-pressed={saved}><Bookmark size={15} fill={saved?'currentColor':'none'}/>{saved?t('savedToCollection'):t('saveToCollection')}</button>;
  }
  function agentDetails(item:Agent){return <Dossier large={page==="agents"} key={item.id} item={item} edges={page==='network'?filtered.edges:relationships.filter(e=>prefs.demo||e.verificationStatus!=='demo')} onAgent={id=>{const other=agentById.get(id)!;if(page==='agents'){openAgent(id,sourceWork?profileSource:'');return;}if(page==='network'&&prefs.world!=='all')changeWorld(other.world);select(id);}} onRelation={openEdge} onEvent={openEvent} actions={<>{page==='network'&&<button className="outline full" onClick={()=>openAgent(item.id)}>{t('openFullDossier')}</button>}</>}/>;}
  const pageEyebrow=page==='network'?t('protocolDatabase'):t('protocolRecords');
  const pageSubtitle=page==='network'?t('exploreAgentConnectionsAcrossAlphaAndOmegaEarth'):page==='archives'?t('arc.subtitle'):t('valorantLoreArchive');
  return <div className="app">
    <header className="top">
      <button className="brand" onClick={()=>navigate('archives')} aria-label={t("home")}><Database className="brand-mark" size={28} aria-hidden="true"/><span><strong>PROTOCOL ARCHIVE</strong><small>{t('unofficialFanProject')}</small></span></button>
      <Search onAgent={openAgent} onRelation={openEdge}/>
      <div className="top-actions"><span className="tag global-demo">{t("demoDataset")}</span><label className="outline language"><Globe2 size={15}/><select aria-label={t("language")} value={lang} onChange={event=>chooseLanguage(event.target.value)}>{languages.map(({code,label})=><option key={code} value={code} lang={code}>{label}</option>)}</select></label><button className="icon-button" aria-label={t('settings')} aria-expanded={settings} onClick={()=>setSettings(!settings)}><Settings2 size={18}/></button></div>
    </header>
    {settings&&<section className="settings panel"><div className="panel-heading"><strong>{t('settings')}</strong><button className="icon-button" aria-label={t('close')} onClick={()=>setSettings(false)}><X size={16}/></button></div><label><input type="checkbox" checked={prefs.demo} onChange={event=>update('demo',event.target.checked)}/> {t('showDemoLinks')}</label></section>}
    <div className="shell">
      <aside className="sidebar"><div className="side-label">{t('archiveIndex')}</div><nav aria-label={t('archiveNavigation')}>{navigation.filter(([id])=>id==='archives'||id==='network'||id==='agents').reverse().map(([id,Icon])=><button key={id} className={page===id?'current':''} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}><Icon size={17}/><span>{t(id)}</span>{page===id&&<ChevronDown size={13} className="nav-arrow"/>}</button>)}</nav><div className="side-foot"><Shield size={16}/><span>{t('unofficialFanProject')}</span></div></aside>
      <main>
        <div className="intro"><div className="eyebrow"><span/>{pageEyebrow}</div><h1>{page==='network'?t('relationshipNetwork'):t(page).toLocaleUpperCase(lang)}</h1><p>{pageSubtitle}</p></div>
        {page==='archives'?<Archives/>:page==='network'?<div className={"columns"+(collapsed?" collapsed":"")+(expanded?" expanded":"")} style={{"--dossier-width":prefs.dossierWidth+"px"} as React.CSSProperties}>
          <div className="panel network-toolbar">
            <div className="mode-row"><div className="modes" aria-label={t('graphMode')}>{modes.map(([id])=><button key={id} className={prefs.mode===id?'on':''} aria-pressed={prefs.mode===id} onClick={()=>{update('mode',id as Mode);setHistory([]);}}>{id==='force'?<Network size={15}/>:id==='dual'?<Globe2 size={15}/>:<Crosshair size={15}/>} {t(id)}</button>)}</div><button className="icon-button" aria-label={expanded?t('exitFullScreen'):t('fullScreen')} onClick={()=>setExpanded(!expanded)}>{expanded?<X size={17}/>:<Maximize size={16}/>}</button></div>
            <div className="filters">
              <label>{t('world')}<select className="world-identity" data-world={prefs.world} aria-label={t('worldLabel')} value={prefs.world} onChange={event=>changeWorld(event.target.value as Preferences['world'])}><option className="world-identity" data-world="unknown" value="all">{t('allWorlds')}</option><option className="world-identity" data-world="alpha" value="alpha">{world('alpha')}</option><option className="world-identity" data-world="omega" value="omega">{world('omega')}</option></select></label>
              <label>{t('relation')}<select aria-label={t('relationType')} value={prefs.relation} onChange={event=>{setActiveEdge('');update('relation',event.target.value as Preferences['relation']);}}><option value="all">{t('allTypes')}</option>{(Object.keys(relationTypes) as RelationType[]).map(key=><option key={key} value={key}>{t(key)}</option>)}</select></label>
              <div className="filter-actions">
                <label className="resize">{t('panelWidth')}<input type="range" min={dossierWidthLimits.min} max={dossierWidthLimits.max} value={prefs.dossierWidth} disabled={collapsed||expanded} onChange={event=>update('dossierWidth',event.target.valueAsNumber)}/></label>
                <details className="layers"><summary><Layers3 size={15}/>{t('evidenceLayers')}<ChevronDown size={13}/></summary><div className="layer-menu">{(Object.keys(evidenceTypes) as EvidenceLevel[]).map(key=><label key={key}><input type="checkbox" checked={prefs.evidence.includes(key)} onChange={()=>toggleEvidence(key)}/>{t(key)}</label>)}<label><input type="checkbox" checked={prefs.demo} onChange={event=>update('demo',event.target.checked)}/>{t("demo")}</label></div></details>
              </div>
            </div>
            {prefs.mode==='ego'&&<div className="ego-bar"><button className="outline" disabled={!history.some(id=>filtered.nodes.some(n=>n.id===id))} onClick={()=>{const previous=history.filter(id=>filtered.nodes.some(n=>n.id===id)).at(-1);if(previous){setSelected(previous);setActiveEdge('');setHistory(history.slice(0,history.lastIndexOf(previous)));}}}><ArrowLeft size={14}/>{t('previousCenter')}</button><select aria-label={t('degreesOfSeparation')} value={depth} onChange={event=>setDepth(Number(event.target.value))}><option value={1}>{t('1Degree')}</option><option value={2}>{t('2Degrees')}</option></select></div>}
          </div>
          <section className="panel network-panel">
            <div className="canvas">
              <div className="canvas-heading"><span><i/>{t('networkView')}</span><span>{visible.nodes.length} {t('nodes')} / {visible.edges.length} {t('links')}</span></div>
              {visible.nodes.some(node=>node.world==='omega')&&<p className="graph-world-note">{t('worldUnverified')}</p>}
              <Graph nodes={visible.nodes} edges={visible.edges} mode={prefs.mode} selected={selected} activeEdge={relation?.id??''} revision={revision} camera={camera} lang={lang} onNode={select} onEdge={id=>{setActiveEdge(id);setCollapsed(false);}} onOpen={id=>{setExpanded(false);openAgent(id);}}/>
              {visible.edges.some(edge=>edge.verificationStatus==='demo')&&<div className="demo-note"><span>{t("demo")}</span>{t('dashedDemoLinksAreInterfaceTestData')}</div>}
              <div className="zoom">{[['in',Plus,t('zoomIn')],['out',Minus,t('zoomOut')],['fit',Maximize,t('fitView')],['reset',Crosshair,t('resetViewAndLayout')]].map(([action,Icon,label])=><button key={action as string} className="icon-button" aria-label={label as string} onClick={()=>{if(action==='reset')setRevision(value=>value+1);setCamera(value=>({action:action as string,sequence:value.sequence+1}));}}><Icon size={17}/></button>)}</div>
            </div>
            <details className="legend" open><summary><Layers3 size={15}/>{t('graphLegend')}<ChevronDown size={14}/></summary><div className="legend-content">{Object.entries(relationTypes).map(([key,label])=><span key={key}><i style={{background:label}}/>{t(key)}</span>)}</div><div className="legend-content evidence-legend">{Object.keys(evidenceTypes).map(key=><span key={key}><i className={key}/>{t(key)}</span>)}</div></details>
          </section>
          <aside className="panel detail"><button className="outline collapse" aria-expanded={!collapsed} aria-label={t(collapsed?"expandPanel":"collapsePanel")} onClick={()=>setCollapsed(!collapsed)}>{collapsed?"«":"»"}</button>{!collapsed&&<><div className="panel-heading"><Crosshair size={15}/>{relation?t('relationRecord'):t('agentDossier')}</div>
            {relation?<div className="profile-body"><button className="record-link" onClick={()=>setActiveEdge('')}><ArrowLeft size={14}/>{t('backToAgent')}</button><span className="tag">{relation.verificationStatus==='demo'?t('demo'):t(relation.evidenceLevel)}</span><h2>{local(relation.title,relation.originalLanguage)}</h2><p>{[relation.sourceAgentId,relation.targetAgentId].map(id=>{const item=agentById.get(id);return item?name(item):id;}).join(relation.directional?' → ':' ↔ ')}</p><p className="muted">{local(relation.description,relation.originalLanguage)}</p><p><a href={relation.id==='demo-handoff-edge'?'#/archives/demo-signal-log?claim=demo-claim-handoff':'#/archives/demo-receiver-audit?tab=people'}>{t('portfolio.trace')}</a></p><small>{t(relation.verificationStatus)}</small>{events.filter(e=>relation.eventIds.includes(e.id)).map(e=><button className="record-link" key={e.id} onClick={()=>openEvent(e.id)}>{local(e.title,e.originalLanguage)}</button>)}</div>:agent?agentDetails(agent):<p className="profile-body muted">{t("selectRecord")}</p>}</>}
          </aside>
        </div>:<section className="panel secondary">
          {page==='agents'&&(profile&&agent?<article className="agent-file"><nav className="agent-file-nav" aria-label={t('lore.profileNavigation')}>
            {sourceWork&&<a className="outline agent-return-work" ref={returnWork} href={profileSource} onClick={returnToSource}>
              <ArrowLeft size={14} aria-hidden="true"/>{t('lore.returnArchive')}
              <span className="agent-return-title" title={local(sourceWork.title,sourceWork.originalLanguage??undefined)}>
                {local(sourceWork.title,sourceWork.originalLanguage??undefined)}
              </span></a>}
            <button className="outline" onClick={clearProfile}><ArrowLeft size={14} aria-hidden="true"/>{t('lore.agentDirectory')}</button>
          </nav>{agentDetails(agent)}</article>:<AgentLibrary onOpen={id=>openAgent(id)}/>)}
          {page==='collection'&&<div className="directory">
            <div className="record-grid">{agents.filter(item=>prefs.favorites.includes('agent:'+item.id)).map(item=><button className={'agent-card'+(selected===item.id?' picked':'')} key={item.id} onClick={()=>select(item.id)}><img loading="lazy" src={asset(item)} alt=""/><strong>{name(item)}</strong><small className="world-identity" data-world={item.world}>{world(item.world)}</small></button>)}
            {page==='collection'&&relationships.filter(edge=>prefs.favorites.includes('edge:'+edge.id)).map(edge=><button key={edge.id} className="record-link" onClick={()=>openEdge(edge.id)}>{local(edge.title,edge.originalLanguage)} <ArrowRight size={15}/></button>)}
            {page==='collection'&&!prefs.favorites.length&&<p className="muted">{t('noSavedRecords')}</p>}</div>
            {agent&&prefs.favorites.includes('agent:'+agent.id)&&<div className="panel">{agentDetails(agent)}</div>}
          </div>}
          {page==='worlds'&&<div className="world-cards">{(['alpha','omega'] as const).map(key=><article key={key} data-world={key}><Globe2 size={25}/><h2 className="world-identity">{world(key)}</h2><p className="muted">{t('worldSpecificLoreIsPendingVerification')}</p><button className="outline" onClick={()=>{changeWorld(key);update('mode','dual');setPage('network');}}>{t('viewInNetwork')} <ArrowRight size={14}/></button></article>)}</div>}
          {page==='timeline'&&(events.length?<>{eventId&&<button className="outline" onClick={()=>setEventId('')}>{t('allEvents')}</button>}{events.filter(e=>!eventId||e.id===eventId).map(event=><article key={event.id}><h2>{local(event.title,event.originalLanguage)}</h2><p>{local(event.description,event.originalLanguage)}</p><p>{t('publication')} · {event.publicationDate??'—'} / {t('inUniverse')} · {event.inUniverseDate??t('unknown')}</p>{!eventId&&<button className="outline" onClick={()=>openEvent(event.id)}>{t('eventDetail')}</button>}{eventId&&event.involvedAgentIds.map(id=><button className="record-link" key={id} onClick={()=>openAgent(id)}>{name(agentById.get(id)!)}</button>)}{sourceList(event.sourceIds)}</article>)}</>:<p className="muted">{t('noEventsCataloguedTimelineToolsAreInDevelopment')}</p>)}
          {page==='mysteries'&&(theories.length?theories.map(theory=><article key={theory.id}><span className="tag">{t('theory')} · {t(theory.status)} · {t(theory.verificationStatus)}</span><h2>{local(theory.title,theory.originalLanguage)}</h2><p>{local(theory.description,theory.originalLanguage)}</p><h3>{t('supportingEvidence')}</h3>{sourceList(theory.supportingSourceIds)}<h3>{t('opposingEvidence')}</h3>{sourceList(theory.opposingSourceIds)}<h3>{t('alternativeExplanations')}</h3><ul>{theory.alternatives.map(value=>local(value,theory.originalLanguage)).map((value,index)=><li key={index}>{value}</li>)}</ul><h3>{t('relatedRecords')}</h3>{theory.relatedAgentIds.map(id=>{const item=agentById.get(id);return item&&<button className="record-link" key={id} onClick={()=>openAgent(id)}>{name(item)}</button>;})}{events.filter(event=>theory.relatedEventIds.includes(event.id)).map(event=><button key={event.id} className="record-link" onClick={()=>openEvent(event.id)}>{local(event.title,event.originalLanguage)}</button>)}</article>):<p className="muted">{t('noResearchRecordsCataloguedResearchToolsAreInDevelopment')}</p>)}
        </section>}
        <footer>{t('fanCredit')}</footer>
      </main>
    </div>
  </div>;
}
