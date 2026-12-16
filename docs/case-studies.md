# Technical Case Studies

All three cases follow one fictional training exercise. At 14:05, Kite and Slate meet at Alpha West Gate to pass a training marker. A receiver fails to record an acknowledgment. The desk later checks a signed receipt, and the amended log also records the beacon's present configuration.

## Case 1 — Data Provenance & Reproducibility

**Question.** Which version of the log says what, and can a reader return to the exact passage?

The [release records](../src/data/lore/releases.json) link the amended edition to the first edition while assigning each version its own stable ID. [Source records](../src/data/lore/sourceRecords.json) attach an authored excerpt to a release. A citation in [the evidence table](../src/data/lore/evidence.json) carries a source ID, locator type, and paragraph number. [The parser](../src/evidenceArchive.ts) rejects inconsistent work ownership. [The case runner](../scripts/cases.mjs) also reads the local excerpt and checks that the cited paragraph exists.

Run `pnpm case 1`. The output lists two catalog works and seven citation paths. For example, `demo-checkpoint-note` resolves to `demo-log-first / west-gate-log-first.txt [1]`. Reassigning its citation to the receiver audit is rejected with `citation belongs to another work`.

In Archives, open West Gate Signal Log. Switch editions, select a passage located in that edition, then choose **Read synthetic source** on its citation. Use **Versions & sources** to reach the auxiliary card. **Limit.** The excerpts and checks are local. They verify links and ownership, with editorial decisions determining reliability.

## Case 2 — Entity Resolution

**Question.** When three records use the call sign Kite, which appearances can be assigned to an individual?

[Participants](../src/data/lore/participants.json) store work-local instances. Alpha Kite and Omega Kite share the canonical key `demo-kite` and have distinct world-specific IDs. A third occurrence retains the canonical key and an unknown world, with an empty world-specific ID. [The identity link](../src/data/lore/participantIdentityLinks.json) records that the two known participants are different individuals. [The parser](../src/evidenceArchive.ts) validates claims about identity. [The people index](../src/agentLore.ts) retrieves records at the appropriate scope.

Run `pnpm case 2`. The output shows `alpha-demo-kite`, `omega-demo-kite`, and `null` for the unresolved occurrence. It also checks four nodes and two synthetic edges. Adding a confirmed `sameIndividual` assertion to the already confirmed `differentIndividuals` pair is rejected with `contradictory confirmed identity links`.

Open **Receiver Audit → Related people**. The unresolved Kite opens a profile chooser, where the known Alpha and Omega profiles remain distinct. **Limit.** This is rule-driven validation of editorial assertions. The code uses neither candidate ranking nor a learned identity model.

## Case 3 — Evidence, Uncertainty & Temporal Scope

**Question.** Can the archive preserve contrary telemetry while distinguishing a past event from a rule in effect now?

[Claim links](../src/data/lore/claims.json) preserve the stance for each selected citation. The first log and the signed receipt support the handoff. The checkpoint card limits the exercise scope. The receiver audit reports failure based on missing acknowledgment, which remains evidence against the claim. The archive keeps the editorial rationale and the limits of the receiver's observation. A separate claim describes the current setting of the beacon.

Run `pnpm case 3`. The historical handoff has stances `supports, supports, qualifies, refutes`. The historical occurrence query returns `demo-claim-handoff`. The current fact query returns `demo-claim-training-only`. Changing that current claim's applicability to an uncited release is rejected.

Open the two claims in the signal log to see the separate query labels and follow each evidence link. **Limit.** These are explicit editorial judgments, not probability estimates. The validation rules check evidence and scope consistency. They cannot determine whether a source is true.
