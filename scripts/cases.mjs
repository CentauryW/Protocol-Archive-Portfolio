import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArchive } from '../src/archive.ts';
import { archiveEntries } from '../src/archiveBrowse.ts';
import { assertProductionArchive, parseEvidenceArchive } from '../src/evidenceArchive.ts';
import { worldRecords } from '../src/game.ts';
import { arrange } from '../src/layout.ts';

const read = name => JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url)));
const tables = (folder, names) => Object.fromEntries(names.map(name => [name, read(folder + name)]));
const catalog = read('game/agents');
const base = tables('', ['agents', 'relationships', 'sources', 'events', 'theories']);
const raw = tables('lore/', ['works', 'releases', 'sourceRecords', 'evidence', 'claims',
  'agentLinks', 'participants', 'participantIdentityLinks']);
const legacy = parseArchive({ ...base, agents: worldRecords(base.agents, catalog) });
const index = parseEvidenceArchive(raw, legacy);

function dataProvenance() {
  const catalogIds = archiveEntries(index, legacy.agents).map(row => row.work.id);
  assert.deepEqual(catalogIds, ['demo-signal-log', 'demo-receiver-audit']);
  const editions = index.releasesByWork.get('demo-signal-log');
  assert.equal(editions.length, 2);
  assert.equal(editions[1].derivedFromReleaseId, editions[0].id);
  assert.equal(index.referencesByWork.get('demo-signal-log')[0].id, 'demo-reference-card');
  const locations = raw.evidence.flatMap(row => row.citations.map(citation => {
    const record = index.records.get(citation.sourceRecordId);
    const file = record.externalIds.find(entry => entry.namespace === 'demo-local')?.value;
    assert.match(file, /^[a-z0-9-]+\.txt$/);
    assert.equal(citation.locator.kind, 'articlePassage');
    const source = readFileSync(new URL('../public/records/' + file, import.meta.url), 'utf8');
    assert.match(source, new RegExp('^\\[' + citation.locator.firstParagraph + '\\] ', 'm'));
    return `${row.id} -> ${record.releaseId} / ${file} [${citation.locator.firstParagraph}]`;
  }));
  const wrong = structuredClone(raw);
  wrong.evidence[0].citations[0].sourceRecordId = 'demo-source-receiver-audit';
  assert.throws(() => parseEvidenceArchive(wrong, legacy), /citation belongs to another work/);
  return { catalogIds, locations, rejected: 'citation belongs to another work' };
}

function entityResolution() {
  const kite = index.data.participants.filter(row => row.canonicalAgentId === 'demo-kite');
  assert.deepEqual(kite.map(row => row.world), ['alpha', 'omega', 'unknown']);
  assert.ok(!kite[2].agentId);
  const alpha = index.personRelatedMaterials('demo-kite', 'alpha');
  const omega = index.personRelatedMaterials('demo-kite', 'omega');
  const common = index.personRelatedMaterials('demo-kite', 'common');
  assert.ok(alpha.length && omega.length);
  assert.ok(common.some(row => row.participantId === 'demo-participant-unknown' && row.world === 'unknown'));
  assert.ok([...alpha, ...omega].every(row => row.participantId !== 'demo-participant-unknown'));
  const wrong = structuredClone(raw);
  wrong.participantIdentityLinks.push({
    ...wrong.participantIdentityLinks[0], id: 'demo-conflicting-link', kind: 'sameIndividual',
  });
  assert.throws(() => parseEvidenceArchive(wrong, legacy), /contradictory confirmed identity links/);
  const points = arrange(legacy.agents, legacy.relationships, 'dual');
  assert.ok(points.some(point => point.x < 0) && points.some(point => point.x > 0));
  return {
    kite: kite.map(row => ({ world: row.world, agentId: row.agentId ?? null })),
    nodes: legacy.agents.length, syntheticEdges: legacy.relationships.length,
    rejected: 'contradictory confirmed identity links',
  };
}

function temporalScope() {
  const chain = index.claimCitations('demo-claim-handoff');
  const stances = chain.map(row => row.stance);
  assert.deepEqual(stances, ['supports', 'supports', 'qualifies', 'refutes']);
  const historicalOccurrences = index.historicalEvents.map(row => row.id);
  const currentFacts = index.currentFacts.map(row => row.id);
  assert.deepEqual(historicalOccurrences, ['demo-claim-handoff']);
  assert.deepEqual(currentFacts, ['demo-claim-training-only']);
  const wrong = structuredClone(raw);
  wrong.claims[1].applicability.releaseIds = ['demo-log-first'];
  assert.throws(() => parseEvidenceArchive(wrong, legacy), /releaseIds lack cited release/);
  return { stances, historicalOccurrences, currentFacts, rejected: 'releaseIds lack cited release' };
}

export function verifyCases(selected) {
  assertProductionArchive(index);
  assert.ok(catalog.agents.every(agent => agent.id.startsWith('demo-') &&
    Object.values(agent.urls).every(value => !value || /^demo-[a-z]+-icon$/.test(value))));
  assert.ok(legacy.agents.every(agent => /^(alpha|omega)-demo-/.test(agent.id) &&
    /^assets\/portraits\/(kite|slate)\.png$/.test(agent.portrait) && !agent.artwork && !agent.background));
  assert.ok(legacy.relationships.every(edge => edge.verificationStatus === 'demo'));
  assert.ok(Object.values(raw).flat().every(row => row.id.startsWith('demo-')));
  assert.ok(raw.sourceRecords.every(record => !record.url && !record.originalUrl));
  const cases = [dataProvenance, entityResolution, temporalScope];
  if (selected !== undefined) {
    assert.match(selected, /^[123]$/);
    return cases[Number(selected) - 1]();
  }
  return Object.fromEntries(cases.map((run, index) => [index + 1, run()]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(verifyCases(process.argv[2]), null, 2));
}
