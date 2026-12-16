import type { Agent } from './model.ts';
import type { AgentLink, EvidenceArchive, Evidence, Citation } from './evidenceSchema.ts';

export type Person = {agent:Agent; world:Agent['world']|'unknown'; key:string};
export type Participation = Person & {
  id:string; participantId?:string; role:AgentLink['role']|'legacy'; target:AgentLink['target']; workIds:string[];
  refs:{workId:string; evidenceId:string; releaseId:string; sourceId:string; citation:Citation}[];
  historical:boolean; releaseIds:string[];
};
const unique = <T,>(values:T[]) => [...new Set(values)];
function grouped<T>(rows:T[], keys:(row:T)=>string[]) {
  const groups = new Map<string,T[]>();
  for (const row of rows) for (const key of unique(keys(row))) {
    const bucket = groups.get(key);
    if (bucket) bucket.push(row); else groups.set(key,[row]);
  }
  return groups;
}
export function counts(rows:Participation[]) {
  const ids = (kind:AgentLink['target']['kind']) => unique(rows.filter(r=>r.target.kind===kind).map(r=>r.target.id)).length;
  return {works:unique(rows.filter(r=>r.target.kind!=='claim').flatMap(r=>r.workIds)).length,
    evidence:ids('evidence'), claims:ids('claim'), releases:unique(rows.flatMap(r=>r.releaseIds)).length,
    sources:unique(rows.flatMap(r=>r.refs.map(ref=>ref.sourceId))).length, links:unique(rows.filter(r=>r.role!=='legacy').map(r=>r.id)).length};
}
// An otherwise reviewed, retired proposition can be consulted through its surviving
// citations even when none still qualify as supporting evidence.
export function historicalClaim(status:string,reasons:string[]) {
  if(!reasons.length)return false;
  const retired=status==='revised'||status==='superseded';
  return reasons.every(s=>s==='historical claim only'||s==='unresolved conflict'||(retired&&s==='missing qualifying support'));
}
export function indexAgentLore(data:EvidenceArchive, agents:Agent[], claimState:(id:string)=>'current'|'historical'|'research', validCitation:(item:Evidence, citation:Citation)=>boolean) {
  const agentsById = new Map(agents.map(a=>[a.id,a]));
  const canonical = new Map(agents.map(a=>[a.canonicalAgentId,a]));
  const works = new Map(data.works.map(w=>[w.id,w]));
  const evidence = new Map(data.evidence.map(e=>[e.id,e]));
  const claims = new Map(data.claims.map(c=>[c.id,c]));
  const sources = new Map(data.sourceRecords.map(s=>[s.id,s]));
  const links = new Map(data.agentLinks.map(l=>[l.id,l]));
  if (links.size!==data.agentLinks.length) throw Error('duplicate AgentLink ID');
  function person(p:AgentLink['person']):Person {
    const known = 'agentId' in p;
    const agent = known ? agentsById.get(p.agentId) : canonical.get(p.canonicalAgentId);
    if (!agent) throw Error('unknown AgentLink identity: ' + JSON.stringify(p));
    return {agent,world:known?agent.world:'unknown',key:known?agent.id:'unknown/'+agent.canonicalAgentId};
  }
  const successors = new Set<string>(), active = new Set<string>();
  const structuredClaims = new Set<string>();
  const rows:Participation[] = [];
  const history:Participation[] = [];
  const publicationIssues=new Map<string,string[]>();
  for (const l of links.values()) {
    const fail = (reason:string):never => { throw Error(l.id+' — '+reason); };
    const p = person(l.person), {kind,id} = l.target;
    const claim = kind==='claim' ? claims.get(id) : undefined;
    if (!(kind==='claim'?claim:kind==='work'?works.get(id):evidence.get(id))) fail('unknown target');
    if ((kind==='claim')!==l.role.startsWith('claim')) fail('role incompatible with target');
    if (l.role==='officialMention' && (l.participantId || p.world!=='unknown' || kind!=='work'))
      fail('official mention requires a common identity and work target');
    if (kind==='claim') structuredClaims.add(id);
    const refs = l.citations.map(ref=>{
      const item = evidence.get(ref.evidenceId);
      const citation = item?.citations.find(c=>c.id===ref.citationId);
      if (!item || !citation) throw Error(l.id+' — unknown citation');
      if (kind==='work' && item.workId!==id || kind==='evidence' && item.id!==id ||
        claim && !claim.links.some(edge=>edge.evidenceId===item.id && edge.citationIds.includes(citation.id))) fail('citation outside target');
      const source = sources.get(citation.sourceRecordId)!;
      if (l.role==='officialMention' && (item.domain!=='developerStatement' || item.kind!=='answer' ||
          item.speaker?.identityStatus!=='verified' || !source.speakerAuthority || source.role!=='original'))
        fail('official mention requires an attributed original answer');
      return {workId:item.workId,evidenceId:item.id,citation,releaseId:source.releaseId,sourceId:source.id};
    });
    if (unique(refs.map(r=>JSON.stringify([r.evidenceId,r.citation.id]))).length!==refs.length) fail('duplicate citation');
    const reasons:string[]=[];
    if (l.review==='pending') reasons.push('participation pending');
    if (!refs.length || refs.some(r=>!validCitation(evidence.get(r.evidenceId)!, r.citation))) reasons.push('unreviewed association basis');
    if (l.replaces) {
      const old = links.get(l.replaces);
      if (!old || old.status!=='superseded' || successors.has(old.id) || old.target.kind!==kind || old.target.id!==id || old.role!==l.role ||
        person(old.person).agent.canonicalAgentId!==p.agent.canonicalAgentId || reasons.length) fail('invalid replacement');
      successors.add(l.replaces);
      const seen = new Set([l.id]);
      let predecessor = old;
      while(predecessor) {
        if(seen.has(predecessor.id)) fail('revision cycle');
        seen.add(predecessor.id);
        predecessor = links.get(predecessor.replaces ?? '');
      }
    }
    const key = JSON.stringify([p.key,l.participantId,kind,id,l.role]);
    if (l.status==='current' && active.has(key)) fail('duplicate current association');
    if (l.status==='current') active.add(key);
    const state = claim ? claimState(id) : 'current';
    if (state==='research') reasons.push('unpublished claim');
    publicationIssues.set(l.id,reasons);
    if (reasons.length) continue;
    const row = {...p,participantId:l.participantId,id:l.id,role:l.role,target:l.target,refs,
      releaseIds:l.applicability==='citedReleases'?unique(refs.map(r=>r.releaseId)):[],
      workIds:claim ? unique(claim.links.map(e=>evidence.get(e.evidenceId)!.workId)) : [kind==='work'?id:evidence.get(id)!.workId],
      historical:l.status==='superseded'||state==='historical'};
    (row.historical?history:rows).push(row);
  }
  for (const l of links.values()) if(l.status==='superseded'&&!successors.has(l.id)) throw Error(l.id+' — missing successor');
  for (const c of data.claims) {
    if (structuredClaims.has(c.id)||claimState(c.id)==='research') continue;
    const people = unique(c.agentIds).map(agentId=>person({agentId}));
    for (const canonicalAgentId of unique(c.canonicalAgentIds)) {
      if (!people.some(p=>p.agent.canonicalAgentId===canonicalAgentId)) people.push(person({canonicalAgentId}));
    }
    const historical = claimState(c.id)==='historical';
    for(const p of people) (historical?history:rows).push({...p,id:JSON.stringify([c.id,p.key]),role:'legacy',target:{kind:'claim',id:c.id},
      refs:[],releaseIds:[],historical,workIds:unique(c.links.map(l=>evidence.get(l.evidenceId)!.workId))});
  }
  const byWork = grouped(rows,r=>r.workIds), byPerson = grouped(rows,r=>[r.key]);
  const byCanonical = grouped(rows,r=>[r.agent.canonicalAgentId]);
  const byTarget = grouped(rows,r=>[r.target.kind+'/'+r.target.id]);
  const byRelease=grouped(rows,r=>r.releaseIds), byRole=grouped(rows,r=>[r.role]);
  return {links,rows,history,publicationIssues,byRelease,byRole,byWork,byPerson,byCanonical,byTarget,claimPeople:(id:string)=>byTarget.get('claim/'+id)??[]};
}
