import { z } from 'zod';
import { matchLocale } from './localeMatch.ts';
import { language, localized, text } from './archive.ts';

const obj = z.strictObject;
const review = z.enum(['pending', 'verified']);
const identity = z.enum(['unknown', 'attributed', 'verified']);
const world = z.enum(['alpha', 'omega', 'both', 'unknown']);
const date = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
const externalId = obj({ namespace: text, type: text, value: text });
export type LocalizedText = Record<string, string>;
const legacyText = obj({ language, text });
export function resolveText(values: LocalizedText, requested: string, fallback = 'en') {
  const keys = Object.keys(values);
  const language = matchLocale(requested, keys) ?? matchLocale(fallback, keys) ?? keys[0];
  return { language, text: values[language] };
}
const localText = z.union([
  legacyText.transform(value => ({ ...value, values: { [value.language]: value.text } })),
  localized.transform(values => ({ ...resolveText(values, 'en'), values })),
]);
const translationOrigins = z.record(language, obj({
  attribution: z.enum(['original', 'official', 'editorial', 'unverified']),
  source: text,
})).optional();
const domain = z.enum(['worldFact', 'characterStatement', 'developerStatement', 'production', 'publication', 'depiction']);
const media = { startMs: z.int().nonnegative(), endMs: z.int().positive(),
  toleranceMs: z.int().nonnegative().optional(), track: text.optional(), calibration: text.optional() };
const scope = { worldScope: world, worldReview: review };
const languageList = z.array(language).nullable().optional();
const idList = z.array(text).default([]);
const usage = z.enum(['quote', 'translation', 'screenshot', 'thumbnail', 'embed', 'republication']);
const observation = obj({
  first: z.int().nonnegative(), last: z.int().nonnegative(), reviewedAt: date,
  observedTextSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).refine(lines => lines.first <= lines.last, 'invalid observation range');
const locator = z.discriminatedUnion('kind', [
  obj({ kind: z.literal('videoRange'), ...media }),
  obj({ kind: z.literal('audioRange'), ...media }),
  obj({ kind: z.literal('mediaPoint'), atMs: z.int().nonnegative(), precision: text,
    additionalSamplePointsMs: z.array(z.int().nonnegative()).optional() }),
  obj({ kind: z.enum(['articleSection','webMetadata']), section: text, observation: observation.optional() }),
  obj({ kind: z.literal('comicPage'), page: z.int().positive(), panel: z.int().positive().optional() }),
  obj({ kind: z.literal('articlePassage'), section: text, sentence: z.int().positive().optional(), language: language.optional(), rule: text.optional(), firstParagraph: z.int().positive(), lastParagraph: z.int().positive() }),
  obj({ kind: z.literal('gameItem'), archiveLocation: text.optional(), patchVersion: text, itemType: text, location: text, entry: text.optional(), passage: text.optional() }),
  obj({ kind: z.enum(['redditReply','discussion']), platform: text.optional(), respondent: text.optional(), permalink: z.httpUrl().optional(), editStatus: text.optional(), missingContext: text.optional(), threadId: text, replyId: text, parentId: text.optional() }),
  obj({ kind: z.literal('discordMessage'), serverId: z.string().regex(/^\d+$/), channelId: z.string().regex(/^\d+$/), messageId: z.string().regex(/^\d+$/) }),
  obj({ kind: z.literal('wikiNote'), page: text, revision: text, section: text, note: text.optional() }),
  obj({ kind: z.literal('socialPost'), platform: text, postId: text, parentId: text.optional() }),
  obj({ kind: z.literal('unlocated'), reason: text }),
]);
const citation = obj({
  id: text, sourceRecordId: text, validity: z.enum(['valid','withdrawn']).optional(), locator, locationReview: review, checkedAt: date.optional(),
  context: text.optional(), quote: localText.optional(),
  translation: obj({ language, text, attribution: z.enum(['official', 'unofficial', 'unknown']), url: z.httpUrl().optional() }).optional(),
});
const work = obj({
  id: text, kind: z.enum(['cinematic','article','comic','gameMail','gameAudio','gameDossier','interview','ama','socialPost','other']),
  referenceForWorkId: text.optional(),
  title: localized, publication: z.enum(['public','indexOnly']).optional(), archiveStatus: text.optional(), researchGap: localized.optional(), titleOrigins: translationOrigins, originalLanguage: language.nullable(), creator: text.optional(), catalogTitle: z.boolean().optional(),
  worldScope: world.optional(), summary: localized.optional(),
  sender: text.optional(), recipients: z.array(text).optional(),
});
const release = obj({
  id: text, workId: text, platform: text, publisher: text.nullable(), editionKind: z.enum(['original','regional','recut','revision','auxiliary']),
  title: localized.optional(), region: text.optional(), cut: text.optional(), revision: text.optional(),
  publishedAt: date.optional(), revisedAt: date.optional(), patchVersion: text.optional(), patchDate: z.iso.date().optional(),
  durationMs: z.int().positive().optional(), pageLanguage: language.optional(), audioLanguages: languageList,
  subtitleLanguages: languageList, trackOrigin: z.enum(['human','automatic','unknown']).optional(),
  derivedFromReleaseId: text.optional(),
});
const sourceRecord = obj({
  id: text, releaseId: text, role: z.enum(['original','officialRepublication','archive','translation','secondary']),
  metadataOnly: z.literal(true).optional(), verificationScope: text.optional(), speakerAuthority: text.optional(), channel: text, identityStatus: identity, identityBasis: text.optional(),
  accessStatus: z.enum(['public','restricted','unavailable','unknown']),
  contentCheck: z.enum(['unchecked','direct','indirectOnly']), checkedAt: date.optional(), observedAt: date.optional(),
  archivedAt: date.optional(), missingReason: text.optional(), url: z.httpUrl().optional(), originalUrl: z.httpUrl().optional(),
  externalIds: z.array(externalId).default([]), pageLanguage: language.optional(), derivedFromRecordId: text.optional(),
  archiveAssessment: obj({ completeness: text, authenticity: text, reviewedAt: date }).optional(),
  rights: z.partialRecord(usage, obj({ status: z.enum(['unreviewed','permitted','prohibited']), basis: text.optional(),
    attribution: text.optional(), checkedAt: date.optional() })),
});
const evidence = obj({
  id: text, workId: text, kind: z.enum(['scene','dialogue','passage','answer','message']),
  summary: localText, summaryOrigins: translationOrigins, domain: domain.optional(),
  eligibility: z.enum(['eligible','researchOnly','blocked']).optional(), verificationScope: text.optional(), ...scope, canonStatus: z.enum(['unassessed','canon','nonCanon','notApplicable','disputed']),
  citations: z.array(citation), context: text.optional(), spokenAt: date.optional(),
  speaker: obj({ name: text, identityStatus: identity, identityBasis: text.optional(), roleAtTime: text.optional(), teamAtTime: text.optional() }).optional(),
  speechIntent: z.enum(['explicit','hint','opinion','joke','inspiration','unusedConcept','unclear']).optional(),
});
const claimEvidence = obj({
  id: text.optional(), evidenceId: text, stance: z.enum(['supports','qualifies','refutes']), rationale: text, citationIds: idList,
  developerAssessment: obj({ wording: text, applicability: text, historicalValidity: text }).optional(),
});
const claim = obj({
  id: text, statement: localText, statementOrigins: translationOrigins, domain: domain.optional(),
  applicability: obj({ status: z.enum(['current','historical','unknown']), period: text.optional(), statedAt: date.optional(),
    releaseIds: idList }).optional(), ...scope, reviewStatus: review, evidenceLevel: z.enum(['confirmed','implied','theory']).nullable(),
  rationale: text.optional(), links: z.array(claimEvidence), historicalStatus: z.enum(['undetermined','current','revised','superseded','contested']),
  validity: text.optional(), supersedesClaimIds: idList, conflictingClaimIds: idList,
  agentIds: idList, canonicalAgentIds: idList, relationshipIds: idList, eventIds: idList, theoryIds: idList,
  factTime: z.enum(['occurrence','periodState','relativeOrder','interpretation']).optional(),
  storyTime: obj({ expression: text, precision: z.enum(['year','month','day','instant','unknown']),
    basis: z.enum(['official','inferred','unknown']) }).optional(),
  eventOrder: obj({ firstEventId: text, relation: z.enum(['before','after','sameTime']), secondEventId: text }).optional(),
});
export const roles = ['appearance','mention','officialMention','speaker','addressee','sender','recipient','claimSubject','claimObject'] as const;
const agentLink = obj({
  id: text,
  participantId: text.optional(),
  person: z.union([obj({agentId:text}), obj({canonicalAgentId:text})]),
  target: obj({kind:z.enum(['work','evidence','claim']), id:text}),
  role: z.enum(roles), review, basis:text,
  citations:z.array(obj({evidenceId:text,citationId:text})),
  applicability:z.enum(['citedReleases','unconfirmed']),
  status:z.enum(['current','superseded']), replaces:text.optional(), notes:text.optional()
});
export type AgentLink = z.infer<typeof agentLink>;
const participant = obj({
  id: text, workId: text, label: localized, canonicalAgentId: text.optional(),
  agentId: text.optional(), world: z.enum(['alpha','omega','unknown']), worldBasis: text.optional(),
});
const participantIdentityLink = obj({
  id: text, participantIds: z.tuple([text, text]), kind: z.enum(['sameIndividual','differentIndividuals']),
  evidenceLevel: z.enum(['confirmed','implied']), evidenceIds: z.array(text).min(1), basis: text,
});
export type Participant = z.infer<typeof participant>;
export type ParticipantIdentityLink = z.infer<typeof participantIdentityLink>;
export const evidenceSchema = obj({
  participants: z.array(participant).default([]), participantIdentityLinks: z.array(participantIdentityLink).default([]),
  agentLinks:z.array(agentLink).default([]),
  works: z.array(work), releases: z.array(release), evidence: z.array(evidence), claims: z.array(claim), sourceRecords: z.array(sourceRecord),
});
export type EvidenceArchive = z.infer<typeof evidenceSchema>;
export type Work = z.infer<typeof work>;
export type Release = z.infer<typeof release>;
export type Evidence = z.infer<typeof evidence>;
export type Claim = z.infer<typeof claim>;
export type SourceRecord = z.infer<typeof sourceRecord>;
export type Citation = z.infer<typeof citation>;
export type ClaimEvidence = z.infer<typeof claimEvidence>;
