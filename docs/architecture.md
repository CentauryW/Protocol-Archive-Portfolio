# Data Architecture

## From a record to an interface

The demo reads a small collection of authored JSON files in [`src/data/lore`](../src/data/lore). Local text excerpts sit in [`public/records`](../public/records). Each `SourceRecord` identifies one excerpt and belongs to a specific `Release`. A citation provides its numbered paragraph. The local excerpt link is resolved from the synthetic source identifier.

```mermaid
flowchart LR
  A[Authored JSON and local excerpts] --> B[Zod and cross-record validation]
  B --> C[Edition, evidence, and people indexes]
  C --> D[React archive and profiles]
  E[Synthetic relationship table] --> F[D3 network]
  C --> G[Archive, historical, and current queries]
```

## Eight tables

| Table | Demo rows | Purpose |
|---|---:|---|
| `Work` | 3 | Two catalog entries and one auxiliary reference attached to the signal log |
| `Release` | 4 | First and amended editions of the log, the receiver audit, and the reference card |
| `SourceRecord` | 4 | The edition, source channel, review fields, and identifier of each local excerpt |
| `Evidence` | 7 | An observation with reviewed citation locators and a stated world scope |
| `Claim` | 2 | A historical handoff and a statement about the current beacon configuration |
| `AgentLink` | 4 | A person's participation or mention linked to the supporting citation |
| `Participant` | 4 | A work-local occurrence with a known or unknown world assignment |
| `ParticipantIdentityLink` | 1 | An explicit assertion that Alpha Kite and Omega Kite are distinct people |

`Citation` is nested in `Evidence`. `ClaimEvidence` is nested in `Claim` and preserves each evidence item's stance. IDs are assigned independently of titles, editions, and interface locale. The demo's graph edges come from [a separate relationship table](../src/data/relationships.json).

## Validation and query paths

[`evidenceSchema.ts`](../src/evidenceSchema.ts) parses shapes, statuses, and locator types. [`evidenceArchive.ts`](../src/evidenceArchive.ts) checks that references exist, citations point to a release of the owning work, identity links agree with known assignments, and each eligible claim has admissible support. The same parser prepares indexes used in the interface. [`agentLore.ts`](../src/agentLore.ts) groups related material by canonical identity and separates known and unknown world assignments. [`archiveBrowse.ts`](../src/archiveBrowse.ts) builds the searchable catalog and excludes auxiliary works from catalog results.

The UI uses the archive claim index for navigation. Historical occurrences and current facts use separate eligibility predicates. The former selects confirmed historical occurrences while the latter requires explicitly current applicability and validity. The demo yields one row in each query. Both are tied to their original evidence and are independently reproducible in [the case runner](../scripts/cases.mjs).

This implementation uses static JSON, in-memory indexes, React, Vite, and D3. Source review and identity decisions remain editorial. The fixture does not measure model accuracy or exercise a live ingestion pipeline.
