import {useState,useEffect,useRef} from 'react';
import {Search as Icon} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {agents,relationships} from './data';
import {localized} from './i18n';
export function Search({onAgent,onRelation}:{onAgent:(id:string)=>void;onRelation:(id:string)=>void}){
  const {t,i18n}=useTranslation();
  const [query,setQuery]=useState(''),[open,setOpen]=useState(false),[index,setIndex]=useState(0);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.current?.focus();}}
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
  },[]);
  const needle=query.trim().toLocaleLowerCase(i18n.language);
  const match=(values:string[])=>values.some(v=>v.toLocaleLowerCase(i18n.language).includes(needle));
  const results=needle?[...agents.filter(a=>match([a.id,...Object.values(a.name),...Object.values(a.realName??{})])).map(a=>({
    id:a.id,label:localized(a.name,i18n.language,a.originalLanguage),meta:t(a.world+'Earth'),world:a.world,action:onAgent})),
    ...relationships.filter(e=>match([...Object.values(e.title),...Object.values(e.description)])).map(e=>({
    id:e.id,label:localized(e.title,i18n.language,e.originalLanguage),meta:t(e.verificationStatus==='demo'?'demo':e.evidenceLevel),action:onRelation}))]:[];
  function choose(i:number){const row=results[i];if(row){row.action(row.id);setQuery('');setOpen(false);}}
  const shown=open && !!needle;
  return <div className="search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}>
    <Icon size={17}/><input ref={input} role="combobox" aria-label={t('globalSearch')} aria-expanded={shown} aria-controls="search-results"
      aria-activedescendant={shown&&results[index]?'result-'+index:undefined} autoComplete="off" placeholder={t('searchAgentsOrRelationships')}
      value={query} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setIndex(0);setOpen(true);}}
      onKeyDown={e=>{
        if(e.key==='Escape'){setOpen(false);return;}
        if(e.key==='Enter'&&shown){e.preventDefault();choose(index);}
        if(results.length && (e.key==='ArrowDown'||e.key==='ArrowUp')){
          e.preventDefault();setOpen(true);const next=(index+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;
          setIndex(next);document.getElementById('result-'+next)?.scrollIntoView({block:'nearest'});
        }
      }}/><kbd>{t('shortcut')}</kbd>
    {shown&&<div id="search-results" role="listbox" className="results">{results.map((row,i)=><button role="option" aria-selected={i===index} tabIndex={-1} id={'result-'+i} key={i} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(i)}>{row.label}<small className={'world' in row?'world-identity':undefined} data-world={'world' in row?row.world:undefined}>{row.meta}</small></button>)}{!results.length&&<p>{t('noMatches')}</p>}</div>}
  </div>;
}