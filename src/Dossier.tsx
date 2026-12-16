import {navigateWithWorkSource} from './loreNavigation';
import {worldSuffix} from './worldIdentity';
import {AgentArtwork} from './AgentArtwork';
import {imagePath} from './game';
import {ProfileLore} from './ProfileLore';
import {useEffect,useState} from 'react';
import {useTranslation} from 'react-i18next';
import {agents,agentById,events,gameById,gameCatalog} from './data';
import type {Agent,Relationship} from './model';
import {localized} from './i18n';
import {EvidenceList} from './EvidenceList';
import type {ReactNode} from 'react';

interface Props{
 large?:boolean;item:Agent;edges:Relationship[];onRelation:(id:string)=>void;onAgent:(id:string)=>void;
 onEvent:(id:string)=>void;actions:ReactNode;
}
export function Dossier({large=false,item,edges,onRelation,onAgent,onEvent,actions}:Props){
 const {t,i18n}=useTranslation();
 const [compactTab,setTab]=useState('overview');
 const [query,setQuery]=useState(()=>location.hash.split('?')[1]??'');
 useEffect(()=>{const sync=()=>setQuery(location.hash.split('?')[1]??'');window.addEventListener('hashchange',sync);return ()=>window.removeEventListener('hashchange',sync);},[]);
 const params=new URLSearchParams(query);
 const tabs=['overview','relations','lore'];
 const tab=large?(tabs.includes(params.get('tab')??'')?params.get('tab'):'overview'):compactTab;
 function changeTab(key:string){
   if(!large){setTab(key);return;}
   params.set('tab',key);
   const hash='#/agents/'+item.id+'?'+params;
   const source=params.get('source');
   if(source)navigateWithWorkSource(hash,source);else location.hash=hash;
 }
 const local=(value:Agent['biography'])=>localized(value,i18n.language,item.originalLanguage);
 const counterpart=agents.find(a=>a.canonicalAgentId===item.canonicalAgentId && a.world!==item.world);
 const game=gameById.get(item.canonicalAgentId);
 const roleIcon=game&&imagePath(gameCatalog,game,'roleIcon');
 const relatedEvents=events.filter(e=>e.involvedAgentIds.includes(item.id));
 const related=edges.filter(e=>e.sourceAgentId===item.id || e.targetAgentId===item.id);
 return <>
   <div className="profile-image"><AgentArtwork agent={item} view={large?"dossier":"compact"} alt={local(item.name)}/></div><div className="profile-body"><span className="tag world-tag" data-world={item.world}><span aria-hidden="true">{worldSuffix[item.world]} · </span>{t(large?item.world+'Earth':item.world)}</span>{item.world==='omega'&&<small className="world-status">{t('worldUnverified')}</small>}<h2>{local(item.name)}</h2>
     <small>{t(item.verificationStatus)}</small>
     <div className="dossier-tabs">{tabs.map(key=><button key={key} className="outline" aria-pressed={tab===key} onClick={()=>changeTab(key)}>{key==='lore'?t('lore.title'):t(key)}</button>)}</div>
     {tab==='overview'&&<>
       {game&&<section className="game-info"><h3>{t('gameProfile')}</h3><strong>{roleIcon&&<img loading="lazy" width="22" height="22" alt="" src={import.meta.env.BASE_URL+roleIcon}/>} {localized(game.role,i18n.language)}</strong><p>{localized(game.description,i18n.language)}</p></section>}
       <h3>{t('worldRecord')}</h3><p>{t('worldExistence')} · {t('unknown')}</p>
       <dl>{(['realName','origin','agentNumber'] as const).map(key=><div key={key}><dt>{t(key)}</dt><dd>{key==='agentNumber'?(item.agentNumber??t('unknown')):local(item[key])}</dd></div>)}</dl>
       <h3>{t('biography')}</h3><p>{item.biography?local(item.biography):t('biographyPendingVerification')}</p>
       
       {counterpart&&<><h3>{t('counterpartRecord')}</h3><button className="record-link" onClick={()=>onAgent(counterpart.id)}><span className="world-identity" data-world={counterpart.world}>{t(counterpart.world+'Earth')}</span>{counterpart.world==='omega'&&' · '+t('worldUnverified')} →</button></>}
     </>}
     {tab==='relations'&&(related.length?related.map(e=>{
       const other=agentById.get(e.sourceAgentId===item.id?e.targetAgentId:e.sourceAgentId)!;
       return <button key={e.id} className="record-link" onClick={()=>onRelation(e.id)}>{localized(other.name,i18n.language,other.originalLanguage)} · {t(e.relationshipType)} <small>{t(e.verificationStatus==='demo'?'demo':e.evidenceLevel)}</small></button>;
     }):<p>{t('noRelated')}</p>)}
     {tab==='events'&&(relatedEvents.length?relatedEvents.map(e=><button className="record-link" key={e.id} onClick={()=>onEvent(e.id)}>{localized(e.title,i18n.language,e.originalLanguage)}</button>):<p>{t('noRelated')}</p>)}
     {tab==='evidence'&&<EvidenceList ids={item.sourceIds}/>}
     {tab==='lore'&&<ProfileLore item={item} compact={!large} query={query} setQuery={setQuery}/>}
     {actions}
   </div>
 </>;
}