import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ArrowUpRight,Search} from 'lucide-react';
import {agents,gameById,gameCatalog} from './data';
import {localized} from './i18n';
import {AgentArtwork} from './AgentArtwork';

export function AgentLibrary({onOpen}:{onOpen:(id:string)=>void}){
 const {t,i18n}=useTranslation();
 const [world,setWorld]=useState('alpha'),[role,setRole]=useState(''),[term,setTerm]=useState('');
 const roles=new Map(gameCatalog.agents.filter(a=>a.roleId).map(a=>[a.roleId,localized(a.role,i18n.language)]));
 const filtered=agents.filter(a=>{
   const game=gameById.get(a.canonicalAgentId);
   return a.world===world&&(!role||game?.roleId===role)&&Object.values(a.name).some(n=>n.toLocaleLowerCase(i18n.language).includes(term.trim().toLocaleLowerCase(i18n.language)));
 });
 return <><div className="library-controls"><label><Search size={16}/><input aria-label={t('filterName')} placeholder={t('filterName')} value={term} onChange={e=>setTerm(e.target.value)}/></label>
 <select aria-label={t('role')} value={role} onChange={e=>setRole(e.target.value)}><option value="">{t('allRoles')}</option>{[...roles].map(([id,label])=><option key={id} value={id!}>{label}</option>)}</select>
 <select aria-label={t('worldLabel')} className="world-identity" data-world={world} value={world} onChange={e=>setWorld(e.target.value)}>{['alpha','omega'].map(w=><option key={w} className="world-identity" data-world={w} value={w}>{t(w+'Earth')}</option>)}</select></div>
 <div className="library-grid">{filtered.map(a=>{
   const game=gameById.get(a.canonicalAgentId);
   return <button key={a.id} className="library-card" onClick={()=>onOpen(a.id)}><AgentArtwork agent={a} view="card"/>
   <div className="library-card__caption"><small>{game&&localized(game.role,i18n.language)} · <span className="world-identity" data-world={a.world}>{t(a.world+'Earth')}</span>{a.world==='omega'&&' · '+t('worldUnverified')}</small><strong>{localized(a.name,i18n.language)}</strong></div><ArrowUpRight size={16}/></button>;
 })}</div>{!filtered.length&&<p>{t('noMatches')}</p>}</>;
}