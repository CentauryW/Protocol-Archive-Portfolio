import type {MouseEvent} from 'react';

type WorkSourceTrail = {source:string; steps:number};
const sourceTrail = ():WorkSourceTrail|undefined => history.state?.workSourceTrail;

export function navigateWithWorkSource(hash:string,source:string){
  if(hash===location.hash)return;
  const previous=sourceTrail();
  const steps=location.hash===source?1:previous?.source===source?previous.steps+1:0;
  const oldURL=location.href;
  history.pushState(steps?{workSourceTrail:{source,steps}}:null,'',hash);
  window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:location.href}));
}

// A source can be several entries behind after changing profile tabs.
export function returnToSource(event:MouseEvent<HTMLAnchorElement>) {
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  type Entry={index:number;url:string};
  const nav=(window as Window & {navigation?:{entries:()=>Entry[];currentEntry:Entry}}).navigation;
  const target=event.currentTarget.href;
  const previous=nav?.entries().filter(e=>e.index<nav.currentEntry.index && e.url===target).at(-1);
  if(nav && previous) history.go(previous.index-nav.currentEntry.index);
  else {
    const trail=sourceTrail();
    if(trail?.source===event.currentTarget.hash)history.go(-trail.steps);
    else location.replace(target);
  }
}

type WorkState={expanded:boolean[];scroll:number;focusTrigger?:string;anchorTop?:number;selector?:boolean;cue?:{recordId:string;start:number};search:string;filter:string;reading:string; evidence:string;claim:string};
const prefix='protocol-archive-detail-state:';
export function savedWorkState(hash:string):WorkState|undefined{
  try{return JSON.parse(sessionStorage.getItem(prefix+hash)??'null')??undefined;}catch{return;}
}
export function saveWorkState(hash:string,state:WorkState){
  try{sessionStorage.setItem(prefix+hash,JSON.stringify(state));}catch{/* Storage is optional. */}
}
