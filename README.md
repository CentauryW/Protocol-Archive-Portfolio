# Protocol Archive

**Evidence-Based Data Modeling & Interactive Knowledge Graphs**

## Development Status

The original Protocol Archive is still in active development. This public portfolio edition uses original synthetic data to demonstrate the project's working technical architecture and core features. The West Gate demo is a fictional exercise. The final narrative archive remains in development.

## Overview

Protocol Archive began as a private fan archive for VALORANT, a game with characters who may appear in two parallel worlds. A shared name does not establish that two appearances belong to the same individual. The project makes the reasoning behind an archive entry traceable, from a claim back to a cited passage in a particular edition.

This portfolio edition applies the original project's data model, query rules, and interfaces to one fictional exercise at West Gate. It demonstrates how a static archive can track provenance, resolve identities through explicit rules, and show the evidence and time scope behind a claim. Every record, character, relationship, and image in the demo is synthetic.

## Interactive Demo

[Open the online demo](https://centauryw.github.io/Protocol-Archive-Portfolio/)

![Desktop Network showing two worlds and synthetic relationships](docs/screenshots/network-desktop.png)

![Desktop evidence chain showing support, qualifications, and contrary evidence](docs/screenshots/evidence-desktop.png)

Start in **Archives**. Open **West Gate Signal Log → Claims** to trace the handoff to its records. Use **People** to compare Kite's two world-specific profiles and the unresolved call sign. In **Network**, switch to **Dual Worlds** and select a dashed relationship to open its related evidence.

[Desktop Archives](docs/screenshots/archives-desktop.png) · [Identity profile](docs/screenshots/identity-desktop.png) · [Mobile Archives](docs/screenshots/archives-mobile.png) · [Mobile evidence](docs/screenshots/evidence-mobile.png)

Use Node.js 24 and pnpm 11.25.0 from this candidate's source directory.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev --host 127.0.0.1 --port 5173 --strictPort
```

Open [Archives](http://127.0.0.1:5173/#/archives), [the handoff claim](http://127.0.0.1:5173/#/archives/demo-signal-log?claim=demo-claim-handoff), or [Network](http://127.0.0.1:5173/#/network). The first visit uses English. The language menu also offers Simplified Chinese.

## Data Challenges

- **Source and edition.** A first log, its amendment, and an independent audit report the same exercise from different positions. The archive retains the edition and exact passage for each citation.
- **Identity.** Alpha Kite and Omega Kite share a canonical identity. An incoming message uses the Kite call sign without identifying a world, so the archive keeps that appearance unassigned.
- **Evidence and time.** A missing receiver acknowledgment conflicts with a signed record of a physical handoff. The archive preserves both observations and records the scope of each conclusion. A historical occurrence and a statement about the current beacon configuration answer different queries.

## System Architecture

Authored source excerpts and eight JSON tables feed a Zod schema and a cross-record validator. The parser builds indexes for editions, citations, people, and claims. React reads those indexes for the archive and character views. D3 draws the separate synthetic relationship table.

`Work`, `Release`, `SourceRecord`, `Evidence`, `Claim`, `AgentLink`, `Participant`, and `ParticipantIdentityLink` make up the eight tables. Citations and claim-to-evidence links are nested records. The demo loads curated files directly and performs no live ingestion. [Read the data architecture](docs/architecture.md).

## Technical Case Studies

| Case | Question | Reproduce |
|---|---|---|
| **1. Data provenance and reproducibility** | Which edition and paragraph support each claim? | `pnpm case 1` |
| **2. Entity resolution** | Which appearances can be assigned to Alpha Kite, Omega Kite, or neither? | `pnpm case 2` |
| **3. Evidence, uncertainty, and temporal scope** | What happened at West Gate, and which rule applies now? | `pnpm case 3` |

The three cases use the same archive. [Read the cases, expected outputs, and limits](docs/case-studies.md).

## Testing & Reproducibility

```sh
pnpm validate
pnpm typecheck
pnpm test:boundary
pnpm build
pnpm test:browser
```

Validation exercises the three cases through the real schema and query functions, including rejection of an incorrect citation owner, inconsistent identity links, and an uncited release. The build-boundary test rejects unexpected public files and imports from internal directories. The browser test requires an installed Chrome and runs against the production build on loopback. It checks archive search and navigation, the evidence chain and local source excerpts, character scope, network filters, and the language switch.

An internal exporter reads approved files from a fixed Git commit, checks per-file hashes, applies reviewed substitutions, and generates a separate review candidate. Repeated builds from the same inputs are checked by file hash. Export policy and private receipts stay with the private project.

The npm registry audit on December 16, 2026 reported zero advisories across 147 lockfile entries. This is a point-in-time dependency check. The local browser checks used desktop Chrome and an emulated 390-pixel mobile viewport.

## Project Contributions

I started Protocol Archive and defined what it needed to capture, what counted as evidence, and which material could be shared. I reviewed the work in stages and approved the versions and scope used for this portfolio. AI helped with source research, schema and interface design, implementation, documentation, and testing. [Read the contribution statement](docs/contributions.md).

## Current Status & Roadmap

The private original implements a bilingual archive, source and edition navigation, character profiles, evidence queries, and an interactive graph. Its verified baseline retained 60 character-world nodes and zero approved relationship edges. This portfolio edition uses four synthetic character-world nodes and two illustrative edges. The local and hosted demos use the same core validation and query rules.

Planned work on the original project includes expanding the narrative archive, modeling approved relationships from cited evidence, building an interactive timeline, tracking identities across worlds, and improving interface readability. I plan to continue sharing public updates as work progresses. When the full narrative site is ready for public release, I will add its link here. Any original game records or assets will be considered separately for public use and will require a rights review before distribution.

Broader browser and device coverage remains future work.

## Attribution & Disclaimer

This is an independent portfolio project based on a VALORANT fan archive. Riot Games does not sponsor or endorse it. The reference to VALORANT identifies the project background. The West Gate records, Kite and Slate, the relationship edges, and the geometric portraits were created for this demonstration. Screenshots were captured from the synthetic demo. The demo includes no Riot artwork, game dialogue, or third-party archive material. The project's own material is offered without an open-source license. [See attribution and the third-party notices](docs/attribution.md).
