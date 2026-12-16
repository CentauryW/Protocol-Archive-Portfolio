import type {Agent,Localized} from './model';
export type Kind='icon'|'bust'|'full'|'background'|'roleIcon';
export interface GameAgent {
 id:string;uuid:string;name:Localized;description:Localized;role:Localized;roleId:string|null;
 urls:Record<Kind,string|null>;
}
export interface Catalog {
 agents:GameAgent[];
 assets:Record<string,{variants:Partial<Record<Kind,string>>}>;
}
export function imagePath(catalog:Catalog,row:GameAgent,kind:Kind){
 const url=row.urls[kind];
 return url ? catalog.assets[url]?.variants[kind]??null : null;
}
export function worldRecords(manual:Agent[],catalog:Catalog):Agent[]{
 const records=new Map(manual.map(a=>[a.id,a]));
 for(const row of catalog.agents)for(const world of ['alpha','omega'] as const){
   const id=world+'-'+row.id;
   const existing=records.get(id);
   const base:Agent=existing??{id,world,canonicalAgentId:row.id,name:row.name,originalLanguage:'en',agentNumber:null,
     realName:null,origin:null,role:null,biography:null,portrait:'assets/portraits/kite.png',artwork:null,background:null,
     verificationStatus:'pending',sourceIds:[]};
   records.set(id,{...base,name:row.name,portrait:imagePath(catalog,row,'icon')??base.portrait,
     artwork:base.artwork??imagePath(catalog,row,'full'),background:base.background??imagePath(catalog,row,'background')});
 }
 return [...records.values()].sort((a,b)=>a.canonicalAgentId.localeCompare(b.canonicalAgentId)||a.world.localeCompare(b.world));
}