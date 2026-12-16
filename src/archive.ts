import { z } from 'zod';

export const text = z.string().trim().min(1);
export const language = text.refine(code => {
  try { return new Intl.Locale(code).baseName === code; } catch { return false; }
}, 'Expected a canonical language tag');
export const localized = z.record(language, text).refine(value => Object.keys(value).length > 0);
const world = z.enum(['alpha','omega']);
const status = z.enum(['verified','pending','demo']);
const refs = z.array(text);
const url = z.httpUrl();
const asset = text.regex(/^assets\/(?!.*\.\.)(?!.*\\\\)[\w./-]+$/);
const described = {id:text, title:localized, description:localized, originalLanguage:language};
const verified = {sourceIds:refs, verificationStatus:status};
const schema = z.object({
  agents:z.array(z.object({
    id:text, canonicalAgentId:text, world, agentNumber:text.nullable(), originalLanguage:language,
    name:localized, realName:localized.nullable(), origin:localized.nullable(), role:localized.nullable(),
    portrait:asset, artwork:asset.nullable(), background:asset.nullable(), biography:localized.nullable(), ...verified,
  })),
  relationships:z.array(z.object({
    ...described,...verified, sourceAgentId:text,targetAgentId:text,
    relationshipType:z.enum(['ally','conflict','historical','personal','mysterious','colleague']),
    evidenceLevel:z.enum(['confirmed','implied','theory']), directional:z.boolean(), eventIds:refs,
  })),
  sources:z.array(z.object({
    id:text,type:text,title:text,url,publicationDate:z.iso.date().nullable(),patchVersion:text.nullable(),
    timestamp:text.nullable(),language,originalText:text,translations:z.record(language,z.discriminatedUnion('attribution',[
      z.object({text,attribution:z.literal('official'),url}),
      z.object({text,attribution:z.literal('unofficial'),url:url.optional()}),
    ])),description:localized,verificationStatus:status,
  })),
  events:z.array(z.object({...described,world:z.enum(['alpha','omega','both']).nullable(),
    involvedAgentIds:refs,sourceIds:refs,publicationDate:z.iso.date().nullable(),inUniverseDate:text.nullable(),
    chronologyCertainty:z.enum(['confirmed','approximate','unknown']),
  })),
  theories:z.array(z.object({...described,supportingSourceIds:refs,opposingSourceIds:refs,relatedAgentIds:refs,
    relatedEventIds:refs,verificationStatus:z.enum(['pending','verified']).default('pending'),alternatives:z.array(localized),status:z.enum(['unresolved','under-review','resolved','rejected']),
  })),
});
export type Archive = z.infer<typeof schema>;
export function publishable(edge:Archive['relationships'][number], verifiedSources:ReadonlySet<string>) {
  return edge.verificationStatus==='demo' || (edge.verificationStatus==='verified' &&
    edge.sourceIds.length>0 && edge.sourceIds.every(id=>verifiedSources.has(id)));
}
export function parseArchive(input:unknown):Archive {
  const data=schema.parse(input);
  const errors:string[]=[];
  const ids=(rows:{id:string}[])=>new Set(rows.map(row=>row.id));
  for(const [table,rows] of Object.entries(data)){
    if(ids(rows).size!==rows.length)errors.push(table+' contains duplicate IDs');
  }
  const entities=new Map(data.agents.map(a=>[a.id,a]));
  const worlds=new Set<string>();
  const sourceIds=ids(data.sources), eventIds=ids(data.events), agentIds=ids(data.agents);
  const checked=ids(data.sources.filter(s=>s.verificationStatus==='verified'));
  function references(owner:string,values:string[],target:Set<string>){
    for(const value of values)if(!target.has(value))errors.push(owner+' references missing '+value);
  }
  function cited(owner:string,values:string[]){
    if(!values.length)errors.push(owner+' requires evidence');
    references(owner,values,checked);
  }
  for(const row of [...data.agents,...data.relationships,...data.events,...data.theories]){
    for(const [key,value] of Object.entries(row)){
      if(value && typeof value==='object' && !Array.isArray(value) && !(row.originalLanguage in value))errors.push(row.id+' lacks original language in '+key);
    }
  }
  for(const a of data.agents){
    const key=a.world+'/'+a.canonicalAgentId;
    if(worlds.has(key))errors.push('Duplicate world identity '+key);
    worlds.add(key);
    const prefix=/^(alpha|omega)-/.exec(a.id)?.[1];
    if(prefix && prefix!==a.world)errors.push(a.id+' conflicts with its world');
    references(a.id,a.sourceIds,sourceIds);
    if(a.verificationStatus==='verified')cited(a.id,a.sourceIds);
  }
  for(const e of data.relationships){
    references(e.id,[e.sourceAgentId,e.targetAgentId],agentIds);
    references(e.id,e.sourceIds,sourceIds);references(e.id,e.eventIds,eventIds);
    if(e.verificationStatus==='verified')cited(e.id,e.sourceIds);
  }
  for(const e of data.events){
    references(e.id,e.involvedAgentIds,agentIds);cited(e.id,e.sourceIds);
    if(e.world && e.world!=='both' && e.involvedAgentIds.some(id=>entities.get(id)?.world!==e.world))
      errors.push(e.id+' has participants outside its declared world');
  }
  for(const t of data.theories){
    cited(t.id,t.supportingSourceIds);references(t.id,t.opposingSourceIds,sourceIds);
    references(t.id,t.relatedAgentIds,agentIds);references(t.id,t.relatedEventIds,eventIds);
  }
  if(errors.length)throw new Error(errors.join('\n'));
  return data;
}