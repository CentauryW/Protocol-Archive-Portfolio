import type { Archive } from './archive.ts';
import { historicalClaim, indexAgentLore } from './agentLore.ts';
import { evidenceSchema } from './evidenceSchema.ts';
import type { Claim, ClaimEvidence, Evidence, EvidenceArchive, SourceRecord, Work } from './evidenceSchema.ts';

function requireValue(condition: unknown, owner: string, message: string): asserts condition {
  if (!condition) throw Error(owner + ': ' + message);
}
function byId<T extends {id: string}>(rows: T[]) {
  const index = new Map<string,T>();
  for (const row of rows) {
    requireValue(!index.has(row.id), row.id, 'duplicate ID');
    index.set(row.id, row);
  }
  return index;
}
function reverse<T>(rows: T[], keys: (row: T) => string[]) {
  const index = new Map<string,T[]>();
  for (const row of rows) for (const key of new Set(keys(row))) {
    if (!index.has(key)) index.set(key, []);
    index.get(key)!.push(row);
  }
  return index;
}
function acyclic(rows: Map<string,string[]>, label: string) {
  const done = new Set<string>(), visiting = new Set<string>();
  function visit(id: string) {
    if (done.has(id)) return;
    requireValue(!visiting.has(id), id, label + ' cycle');
    visiting.add(id);
    for (const parent of rows.get(id) ?? []) visit(parent);
    visiting.delete(id);
    done.add(id);
  }
  for (const id of rows.keys()) visit(id);
}
function reviewedRecord(record: SourceRecord) {
  return record.identityStatus === 'verified' && record.contentCheck === 'direct' && !!record.checkedAt;
}
function primaryBasis(record: SourceRecord) {
  return record.role === 'original' || record.role === 'officialRepublication' ||
    (record.role === 'archive' && !!record.archiveAssessment);
}
function explicitBasis(item: Evidence, work: Work, link: ClaimEvidence) {
  const statement = ['ama','interview','socialPost'].includes(work.kind) || !!item.speaker || !!item.speechIntent || item.kind === 'answer';
  if (statement) return item.speechIntent === 'explicit' && item.speaker?.identityStatus === 'verified' &&
    !!item.speaker.roleAtTime && !!item.context && !!link.developerAssessment &&
    (item.canonStatus === 'notApplicable' || item.canonStatus === 'canon');
  return item.canonStatus === 'canon';
}

export function parseEvidenceArchive(input: unknown, legacy: Archive) {
  const parsed = evidenceSchema.safeParse(input);
  if (!parsed.success) {
    throw Error(parsed.error.issues.map(issue => {
      const [table, index] = issue.path;
      const rows = input && typeof input === 'object' ? Reflect.get(input, String(table)) : undefined;
      const id = Array.isArray(rows) && typeof index === 'number' ? rows[index]?.id : undefined;
      return [id, issue.path.join('.'), issue.message].filter(Boolean).join(' - ');
    }).join('\n'));
  }
  const data: EvidenceArchive = parsed.data;
  const works = byId(data.works), releases = byId(data.releases), records = byId(data.sourceRecords);
  const evidence = byId(data.evidence), claims = byId(data.claims);
  for (const work of works.values()) {
    if (work.referenceForWorkId) {
      const parent = works.get(work.referenceForWorkId);
      requireValue(parent && !parent.referenceForWorkId, work.id, 'reference must point to a catalog work');
    }
    if (work.originalLanguage && !work.catalogTitle) requireValue(work.originalLanguage in work.title, work.id, 'missing original title');
  }
  for (const release of releases.values()) {
    requireValue(works.has(release.workId), release.id, 'unknown work');
    if (release.derivedFromReleaseId) requireValue(releases.get(release.derivedFromReleaseId)?.workId === release.workId,
      release.id, 'parent release must belong to same work');
  }
  acyclic(new Map(data.releases.map(r => [r.id, r.derivedFromReleaseId ? [r.derivedFromReleaseId] : []])), 'release');
  for (const r of records.values()) {
    requireValue(releases.has(r.releaseId), r.id, 'unknown release');
    if (r.derivedFromRecordId) requireValue(records.has(r.derivedFromRecordId), r.id, 'unknown upstream source');
    if (r.identityStatus === 'verified') requireValue(r.identityBasis, r.id, 'missing publisher identity basis');
    if (r.accessStatus === 'unavailable' || r.accessStatus === 'restricted') requireValue(r.missingReason, r.id, 'missing access explanation');
    if (r.contentCheck === 'direct') requireValue(r.checkedAt, r.id, 'missing date of direct review');
    requireValue(r.url || r.originalUrl || r.externalIds.length || r.missingReason, r.id, 'missing source location or explanation');
    if (r.archiveAssessment) requireValue(r.role === 'archive' && reviewedRecord(r), r.id, 'archive assessment requires reviewed archive');
    for (const permission of Object.values(r.rights)) {
      if (permission.status === 'permitted') requireValue(permission.basis && permission.checkedAt, r.id, 'missing rights basis or date');
    }
  }
  acyclic(new Map(data.sourceRecords.map(r => [r.id, r.derivedFromRecordId ? [r.derivedFromRecordId] : []])), 'source');
  for (const item of evidence.values()) {
    requireValue(works.has(item.workId), item.id, 'unknown work');
    if (item.domain || item.eligibility) requireValue(item.citations.length, item.id, 'citations required for classified evidence');
    if (item.speaker?.identityStatus === 'verified') requireValue(item.speaker.identityBasis, item.id, 'missing speaker identity basis');
    byId(item.citations);
    for (const c of item.citations) {
      const record = records.get(c.sourceRecordId);
      requireValue(record, c.id, 'unknown source record');
      const release = releases.get(record.releaseId)!;
      requireValue(release.workId === item.workId, c.id, 'citation belongs to another work');
      const loc = c.locator;
      if (loc.kind === 'videoRange' || loc.kind === 'audioRange') requireValue(loc.startMs < loc.endMs && loc.endMs <= (release.durationMs ?? Infinity), c.id, 'invalid media range');
      if (loc.kind === 'mediaPoint') requireValue([loc.atMs, ...loc.additionalSamplePointsMs ?? []]
        .every(ms => ms <= (release.durationMs ?? Infinity)), c.id, 'invalid media point');
      if ((loc.kind === 'articleSection' || loc.kind === 'webMetadata') && loc.observation)
        requireValue(record.url || record.originalUrl, c.id, 'observation requires a source page');
      if (record.metadataOnly || loc.kind === 'webMetadata')
        requireValue(loc.kind === 'webMetadata' && item.domain === 'publication', c.id, 'metadata outside publication scope');
      if (loc.kind === 'articlePassage') requireValue(loc.firstParagraph <= loc.lastParagraph, c.id, 'invalid paragraph range');
      if (c.locationReview === 'verified') requireValue(loc.kind !== 'unlocated' && c.checkedAt, c.id, 'missing reviewed locator');
      if (c.quote) requireValue(record.rights.quote?.status === 'permitted', c.id, 'quote rights unchecked');
      if (c.translation) {
        requireValue(record.rights.translation?.status === 'permitted', c.id, 'translation rights unchecked');
        if (c.translation.attribution === 'official') requireValue(c.translation.url, c.id, 'missing official translation source');
      }
    }
  }
  function validCitation(item: Evidence, citation: Evidence['citations'][number]) {
    if (citation.validity === 'withdrawn' || (item.domain && item.eligibility !== 'eligible')) return false;
    if (item.eligibility === 'researchOnly' || item.eligibility === 'blocked') return false;
    if (works.get(item.workId)?.publication === 'indexOnly' &&
        !(item.domain === 'publication' && item.eligibility === 'eligible')) return false;
    return citation.locationReview === 'verified' && reviewedRecord(records.get(citation.sourceRecordId)!);
  }
  function eligibleEvidence(id: string) {
    const item = evidence.get(id);
    return !!item && (!item.domain || item.eligibility === 'eligible') && item.citations.some(c => validCitation(item, c));
  }
  for (const item of evidence.values()) {
    if (item.eligibility === 'eligible') requireValue(item.domain && item.verificationScope && eligibleEvidence(item.id),
      item.id, 'eligibility requires verificationScope and a qualifying citation');
  }
  byId(data.claims.flatMap(c => c.links.flatMap(l => l.id ? [{id:l.id}] : [])));
  const participants = byId(data.participants);
  const identityLinks = byId(data.participantIdentityLinks);
  for (const p of participants.values()) {
    requireValue(works.has(p.workId), p.id, 'workId missing');
    if (p.canonicalAgentId) requireValue(legacy.agents.some(a => a.canonicalAgentId === p.canonicalAgentId), p.id, 'canonicalAgentId unknown');
    const agent = legacy.agents.find(a => a.id === p.agentId);
    if (p.world === 'unknown') requireValue(!p.agentId, p.id, 'unknown world with agentId');
    else requireValue(agent && agent.world === p.world && agent.canonicalAgentId === p.canonicalAgentId && p.worldBasis,
      p.id, 'agentId, canonicalAgentId and worldBasis must support world');
  }
  const confirmedIdentities = new Map<string,string>();
  for (const link of identityLinks.values()) {
    const [a,b] = link.participantIds.map(id => participants.get(id));
    requireValue(a && b && a !== b, link.id, 'participantIds require distinct existing instances');
    if (link.evidenceLevel === 'confirmed') {
      const pair = JSON.stringify([...link.participantIds].sort());
      requireValue(!confirmedIdentities.has(pair) || confirmedIdentities.get(pair) === link.kind,
        link.id, 'participantIds have contradictory confirmed identity links');
      confirmedIdentities.set(pair, link.kind);
    }
    if (link.kind === 'sameIndividual') requireValue(
      !(a.agentId && b.agentId && a.agentId !== b.agentId) &&
      !(a.canonicalAgentId && b.canonicalAgentId && a.canonicalAgentId !== b.canonicalAgentId), link.id, 'participantIds have incompatible identities');
    if (link.kind === 'differentIndividuals' && a.agentId) requireValue(a.agentId !== b.agentId, link.id, 'participantIds share a verified agentId');
    for (const id of link.evidenceIds) requireValue(evidence.has(id), link.id, 'unknown evidenceIds: ' + id);
  }
  for (const l of data.agentLinks) if (l.participantId) {
    const p = participants.get(l.participantId);
    requireValue(p && ('agentId' in l.person ? p.agentId === l.person.agentId :
      p.canonicalAgentId === l.person.canonicalAgentId), l.id, 'participantId inconsistent with person');
    const workIds = l.target.kind === 'claim' ? claims.get(l.target.id)?.links.map(edge => evidence.get(edge.evidenceId)?.workId) :
      [l.target.kind === 'work' ? l.target.id : evidence.get(l.target.id)?.workId];
    requireValue(workIds?.includes(p.workId) && l.citations.some(ref => evidence.get(ref.evidenceId)?.workId === p.workId),
      l.id, 'participantId outside cited work');
  }
  const legacyIds = {
    agentIds: new Set(legacy.agents.map(r => r.id)), canonicalAgentIds: new Set(legacy.agents.map(r => r.canonicalAgentId)),
    relationshipIds: new Set(legacy.relationships.map(r => r.id)), eventIds: new Set(legacy.events.map(r => r.id)),
    theoryIds: new Set(legacy.theories.map(r => r.id)),
  };
  const publicationIssues = new Map<string,string[]>();
  const qualifyingSupport = new Map<string,Set<string>>();
  const archiveClaimIds = new Set<string>();
  const agentsById = byId(legacy.agents);
  const disputed = new Set(data.claims.flatMap(c => c.conflictingClaimIds));
  const replaced = new Set(data.claims.flatMap(c => c.supersedesClaimIds));
  const order = new Map<string,string[]>();
  for (const claim of claims.values()) {
    for (const key of Object.keys(legacyIds) as (keyof typeof legacyIds)[]) {
      for (const id of claim[key]) requireValue(legacyIds[key].has(id), claim.id, 'unknown ' + key + ': ' + id);
    }
    for (const id of [...claim.conflictingClaimIds, ...claim.supersedesClaimIds]) requireValue(id !== claim.id && claims.has(id), claim.id, 'invalid related claim ' + id);
    if (claim.conflictingClaimIds.length || disputed.has(claim.id)) requireValue(claim.historicalStatus === 'contested', claim.id, 'open conflict must be contested');
    if (replaced.has(claim.id)) requireValue(['superseded','revised'].includes(claim.historicalStatus), claim.id, 'replaced claim needs historical status');
    const issues: string[] = [];
    if (claim.reviewStatus !== 'verified' || !claim.rationale || !claim.evidenceLevel) issues.push('claim review incomplete');
    if (claim.historicalStatus === 'contested') issues.push('unresolved conflict');
    if (claim.worldScope !== 'unknown' && claim.worldReview !== 'verified') issues.push('world attribution pending');
    if (claim.worldScope === 'alpha' || claim.worldScope === 'omega') {
      requireValue(claim.agentIds.every(id => agentsById.get(id)?.world === claim.worldScope), claim.id, 'agent outside declared world');
    }
    if (claim.storyTime?.basis === 'inferred' && claim.evidenceLevel === 'confirmed') issues.push('inferred chronology');
    requireValue(new Set(claim.links.map(l => l.evidenceId)).size === claim.links.length, claim.id, 'duplicate evidence link');
    if (claim.domain && !claim.applicability) issues.push('applicability pending');
    for (const id of claim.applicability?.releaseIds ?? []) {
      requireValue(releases.has(id) && claim.links.some(link => evidence.get(link.evidenceId)?.citations.some(c =>
        link.citationIds.includes(c.id) && records.get(c.sourceRecordId)?.releaseId === id)), claim.id, 'applicability.releaseIds lack cited release: ' + id);
    }
    let supported = false;
    for (const link of claim.links) {
      const item = evidence.get(link.evidenceId);
      requireValue(item, claim.id, 'unknown evidence ' + link.evidenceId);
      const citations = byId(item.citations);
      requireValue(new Set(link.citationIds).size === link.citationIds.length, claim.id, 'duplicate citation selection');
      const selected = link.citationIds.map(id => {
        const citation = citations.get(id);
        requireValue(citation, claim.id, 'unknown citation on linked evidence');
        return citation;
      });
      if (!selected.length || !selected.every(c => validCitation(item, c))) {
        issues.push('unreviewed basis: ' + item.id);
        continue;
      }
      if (works.get(item.workId)?.publication === 'indexOnly' && claim.domain !== 'publication') {
        issues.push('restricted work basis: ' + item.id);
        continue;
      }
      if (link.stance === 'supports') {
        if ((claim.domain || item.domain) && (claim.domain !== item.domain || item.eligibility !== 'eligible' ||
            (claim.domain === 'worldFact' && item.canonStatus !== 'canon'))) {
          issues.push('incompatible supporting evidence: ' + item.id);
          continue;
        }
        if (claim.domain && ['alpha','omega'].includes(claim.worldScope) &&
            (item.worldReview !== 'verified' || ![claim.worldScope,'both'].includes(item.worldScope))) {
          issues.push('support outside world scope: ' + item.id);
          continue;
        }
        const primary = selected.some(c => primaryBasis(records.get(c.sourceRecordId)!));
        const documentary = item.eligibility === 'eligible' &&
          (item.domain === 'publication' || item.domain === 'depiction' || item.domain === 'characterStatement' || item.domain === 'production');
        const strong = primary && (documentary || explicitBasis(item, works.get(item.workId)!, link));
        if (claim.evidenceLevel === 'theory' || (claim.evidenceLevel === 'implied' && primary) || strong) {
          supported = true;
          if (!qualifyingSupport.has(claim.id)) qualifyingSupport.set(claim.id,new Set());
          qualifyingSupport.get(claim.id)!.add(item.id);
        }
      }
    }
    if (!supported) issues.push('missing qualifying support');
    if (!issues.length) archiveClaimIds.add(claim.id);

    // Preserve the stricter legacy publication index and its qualification messages.
    if (claim.applicability?.status === 'historical' || claim.historicalStatus === 'superseded' ||
        claim.historicalStatus === 'revised') issues.push('historical claim only');
    if (claim.domain && claim.historicalStatus === 'undetermined') issues.push('historical validity undetermined');
    if (claim.applicability?.status === 'unknown') issues.push('current applicability unknown');
    publicationIssues.set(claim.id, issues);
    if (claim.eventOrder) {
      const {firstEventId, secondEventId, relation} = claim.eventOrder;
      requireValue(firstEventId !== secondEventId && legacyIds.eventIds.has(firstEventId) && legacyIds.eventIds.has(secondEventId), claim.id, 'invalid event order');
      if (!issues.length && (!claim.domain || isCurrentFact(claim)) && relation !== 'sameTime') {
        const [from,to] = relation === 'before' ? [firstEventId,secondEventId] : [secondEventId,firstEventId];
        order.set(from, [...order.get(from) ?? [], to]);
      }
    }
  }
  acyclic(order, 'event order');
  acyclic(new Map(data.claims.map(c => [c.id,c.supersedesClaimIds])), 'supersession');
  const claimsByEvidence = reverse(data.claims, c => c.links.map(l => l.evidenceId));
  const recordsByExternalId = reverse(data.sourceRecords, r => r.externalIds.map(key => JSON.stringify([key.namespace,key.type,key.value])));
  // Location matches are editorial leads. Different passages can overlap intentionally.
  const evidenceByLocation = reverse(data.evidence, item => item.citations.flatMap(c => {
    if (c.locator.kind === 'unlocated') return [];
    const record = records.get(c.sourceRecordId)!;
    const target = record.externalIds.length ? record.externalIds.map(key => [key.namespace,key.type,key.value]) :
      [record.url ?? record.originalUrl ?? record.id];
    return target.map(key => JSON.stringify([record.releaseId,key,c.locator]));
  }));
  function materialCounts(claimId: string) {
    const claim = claims.get(claimId);
    requireValue(claim, claimId, 'unknown claim');
    const workIds = new Set<string>(), sourceIds = new Set<string>();
    for (const link of claim.links) {
      const item = evidence.get(link.evidenceId)!;
      workIds.add(item.workId);
      for (const c of item.citations) if (link.citationIds.includes(c.id)) sourceIds.add(c.sourceRecordId);
    }
    return { works: workIds.size, evidence: claim.links.length, sourceRecords: sourceIds.size };
  }
  const isArchiveClaim = (id: string) => archiveClaimIds.has(id);
  function isCurrentFact(claim: Claim) {
    return archiveClaimIds.has(claim.id) && claim.domain === 'worldFact' && claim.evidenceLevel === 'confirmed' &&
      claim.applicability?.status === 'current' && claim.historicalStatus === 'current';
  }
  function isLegacyClaimTrace(id: string) {
    const c = claims.get(id);
    return !!c && !c.domain && !c.applicability && historicalClaim(c.historicalStatus, publicationIssues.get(id)!);
  }
  const agentLore = indexAgentLore(data, legacy.agents, id => {
    if (isArchiveClaim(id)) return publicationIssues.get(id)!.length ? 'historical' : 'current';
    return isLegacyClaimTrace(id) ? 'historical' : 'research';
  }, validCitation);
  const archiveClaims = data.claims.filter(c => isArchiveClaim(c.id));
  const publishableClaims = archiveClaims.filter(c => !publicationIssues.get(c.id)!.length);
  const currentFacts = archiveClaims.filter(isCurrentFact);
  const historicalEvents = archiveClaims.filter(c => c.domain === 'worldFact' && c.factTime === 'occurrence' &&
    c.evidenceLevel === 'confirmed' && c.applicability?.status === 'historical' &&
    (c.historicalStatus === 'undetermined' || c.historicalStatus === 'current'));
  const claimsByWork = reverse(archiveClaims, c => c.links.map(l => evidence.get(l.evidenceId)!.workId));

  type PersonScope = 'common'|'alpha'|'omega';
  function inScope(record: Evidence | Claim, scope: PersonScope) {
    return scope === 'common' || (record.worldReview === 'verified' &&
      (record.worldScope === scope || record.worldScope === 'both'));
  }
  function personStory(canonicalId: string, scope: PersonScope) {
    return (agentLore.byCanonical.get(canonicalId) ?? []).filter(row =>
      row.role !== 'officialMention' && (scope === 'common' || row.world === scope) &&
      (row.target.kind === 'claim'
        ? isCurrentFact(claims.get(row.target.id)!) && inScope(claims.get(row.target.id)!, scope)
        : row.refs.some(ref => {
          const item = evidence.get(ref.evidenceId)!;
          return item.domain === 'worldFact' && item.eligibility === 'eligible' && item.canonStatus === 'canon' && inScope(item, scope);
        })));
  }
  const historyByCanonical = reverse(agentLore.history, row => [row.agent.canonicalAgentId]);
  function personRelatedMaterials(canonicalId: string, scope: PersonScope) {
    return [...agentLore.byCanonical.get(canonicalId) ?? [], ...historyByCanonical.get(canonicalId) ?? []].filter(row => {
      if ((scope !== 'common' && row.world !== scope) || agentLore.links.get(row.id)?.status === 'superseded' ||
          row.workIds.some(id => works.get(id)?.publication === 'indexOnly')) return false;
      if (row.target.kind === 'claim') return isArchiveClaim(row.target.id) && inScope(claims.get(row.target.id)!, scope);
      return row.refs.some(ref => inScope(evidence.get(ref.evidenceId)!, scope));
    });
  }
  function claimCitations(id: string) {
    const claim = claims.get(id);
    if (!claim || !isArchiveClaim(id)) return [];
    return claim.links.flatMap(link => evidence.get(link.evidenceId)!.citations
      .filter(c => link.citationIds.includes(c.id)).map(c => ({
        evidenceId: link.evidenceId, stance: link.stance, citation: c, source: records.get(c.sourceRecordId)!,
      })));
  }
  return { data, works, releases, evidence, claims, records, publicationIssues, qualifyingSupport, agentLore,
    participants, identityLinks, eligibleEvidence, personStory, personRelatedMaterials, claimsByWork, claimCitations,
    isArchiveClaim, isLegacyClaimTrace, archiveClaims, currentFacts, historicalEvents, publicWorks: data.works.filter(w=>!w.referenceForWorkId), publishableClaims,
    referencesByWork: reverse(data.works, w=>w.referenceForWorkId ? [w.referenceForWorkId] : []),
    publicEvidenceByWork: reverse(data.evidence.filter(e => eligibleEvidence(e.id)).map(e =>
      ({...e, citations: e.citations.filter(c => validCitation(e, c))})), e => [e.workId]),
    releasesByWork: reverse(data.releases, r => [r.workId]), evidenceByWork: reverse(data.evidence, e => [e.workId]),
    recordsByRelease: reverse(data.sourceRecords, r => [r.releaseId]),
    evidenceByRecord: reverse(data.evidence, e => e.citations.map(c => c.sourceRecordId)),
    claimsByEvidence, recordsByExternalId, evidenceByLocation, materialCounts,
    claimsByAgent: reverse(data.claims, c => agentLore.claimPeople(c.id).flatMap(p => p.world !== 'unknown' ? [p.agent.id] : [])), claimsByEvent: reverse(data.claims, c => c.eventIds),
    claimsByRelationship: reverse(data.claims, c => c.relationshipIds), claimsByTheory: reverse(data.claims, c => c.theoryIds),
  };
}

// Validate the actual static inputs before Vite copies any of their bytes.
export function assertProductionArchive(index: ReturnType<typeof parseEvidenceArchive>) {
  const restricted = new Set(index.data.works.filter(w => w.publication === 'indexOnly').map(w => w.id));
  for (const w of index.data.works) if (restricted.has(w.id)) {
    requireValue(!w.sender && !w.recipients?.length && !w.summary && (!w.worldScope || w.worldScope === 'unknown'),
      w.id, 'indexOnly narrative fields must stay in research');
  }
  for (const r of index.data.releases) if (restricted.has(r.workId) && (r.publishedAt || r.patchDate)) {
    requireValue(index.recordsByRelease.get(r.id)?.some(reviewedRecord), r.id, 'indexOnly release date needs a reviewed source');
  }
  for (const item of index.data.evidence) {
    requireValue(item.eligibility !== 'researchOnly' && item.eligibility !== 'blocked', item.id, 'eligibility withheld from production');
    if (item.domain) requireValue(item.eligibility === 'eligible', item.id, 'domain requires reviewed eligibility in production');
    if (item.domain) requireValue(item.citations.every(c => c.locationReview === 'verified' && c.validity !== 'withdrawn' &&
      reviewedRecord(index.records.get(c.sourceRecordId)!)), item.id, 'citations include material outside reviewed production scope');
    if (restricted.has(item.workId)) requireValue(item.domain === 'publication' && item.eligibility === 'eligible',
      item.id, 'indexOnly permits verified publication evidence');
  }
  for (const c of index.data.claims) {
    if (c.domain || c.applicability) requireValue(index.isArchiveClaim(c.id), c.id, 'claim ineligible for production archive');
    if (c.links.some(l => restricted.has(index.evidence.get(l.evidenceId)!.workId))) {
      requireValue(c.domain === 'publication' && index.isArchiveClaim(c.id), c.id, 'indexOnly claim outside release metadata');
    }
  }
  for (const p of index.data.participants) requireValue(!restricted.has(p.workId), p.id, 'indexOnly participant');
  for (const l of index.data.agentLinks) {
    const workIds = l.target.kind === 'work' ? [l.target.id] : l.target.kind === 'evidence' ?
      [index.evidence.get(l.target.id)!.workId] : index.claims.get(l.target.id)!.links.map(edge => index.evidence.get(edge.evidenceId)!.workId);
    requireValue(!workIds.some(id => restricted.has(id)) &&
      !l.citations.some(ref => restricted.has(index.evidence.get(ref.evidenceId)!.workId)), l.id, 'indexOnly AgentLink');
  }
}
