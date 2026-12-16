import type {Mode,World,RelationType,EvidenceLevel} from './model';
export const dossierWidthLimits={min:230,max:450};
export interface Preferences {
  mode:Mode;world:World|'all';relation:RelationType|'all';evidence:EvidenceLevel[];demo:boolean;favorites:string[];dossierWidth:number;
}
const defaults:Preferences={mode:'force',world:'all',relation:'all',evidence:['confirmed','implied'],demo:true,favorites:[],dossierWidth:290};
export function restorePreferences(raw:string|null):Preferences{
  let value;
  try{value=JSON.parse(raw??'null');}catch{return defaults;}
  if(!value || typeof value!=='object')return defaults;
  const member=<T extends string>(input:unknown,choices:readonly T[],fallback:T):T=>
    choices.includes(input as T)?input as T:fallback;
  const levels:EvidenceLevel[]=['confirmed','implied','theory'];
  return {
    mode:member(value.mode,['force','dual','ego'],defaults.mode),
    world:member(value.world,['all','alpha','omega'],defaults.world),
    relation:member(value.relation,['all','ally','conflict','historical','personal','mysterious','colleague'],defaults.relation),
    evidence:Array.isArray(value.evidence)?levels.filter(key=>value.evidence.includes(key)):defaults.evidence,
    demo:typeof value.demo==='boolean'?value.demo:defaults.demo,
    dossierWidth:typeof value.dossierWidth==='number'&&Number.isFinite(value.dossierWidth)
      ?Math.min(dossierWidthLimits.max,Math.max(dossierWidthLimits.min,Math.round(value.dossierWidth)))
      :defaults.dossierWidth,
    favorites:Array.isArray(value.favorites)?value.favorites.filter((id:unknown)=>typeof id==='string' && /^(agent|edge):.+/.test(id)):[],
  };
}