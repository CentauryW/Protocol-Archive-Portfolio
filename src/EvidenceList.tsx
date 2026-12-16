import {useTranslation} from 'react-i18next';
import {ArrowUpRight} from 'lucide-react';
import {sourceById} from './data';
import {translationFor} from './i18n';

export function EvidenceList({ids}:{ids:string[]}){
  const {t,i18n}=useTranslation();
  if(!ids.length)return <p className="muted">{t('noSourcesLinked')}</p>;
  return <ul className="source-list">{ids.map(id=>{
    const source=sourceById.get(id);
    if(!source)return null;
    return <li key={id}>
      <a href={source.url} target="_blank" rel="noreferrer" lang={source.language}>{source.title} <ArrowUpRight size={12}/></a>
      <blockquote lang={source.language}>{source.originalText}</blockquote>
      {translationFor(source,i18n.language).map(([code,entry])=><section key={code}>
        <small>{t(entry.attribution)} · {code}</small><p lang={code}>{entry.text}</p>
        {entry.url&&<a href={entry.url} target="_blank" rel="noreferrer">{t('translationSource')}</a>}
      </section>)}
      <small>{[source.publicationDate,source.patchVersion,source.timestamp,t(source.verificationStatus)].filter(Boolean).join(' · ')}</small>
    </li>;
  })}</ul>;
}