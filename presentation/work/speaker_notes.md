# CampusFind full speaker notes

## 1. Title Slide

[SS · 0:20] We are Team 3, Section 44_B2. CampusFind helps people compare multilingual lost and found reports, then turns a possible lead into private ownership review and a human-confirmed return.
Transition: I will begin with the problem and our objectives.

## 2. Problem Statement & Objectives

[SS · 0:55] A lost report and a found report may describe the same object using different languages or everyday terms. CampusFind accepts English, Bangla and Banglish so those differences do not automatically hide a useful lead. But retrieving a similar description creates another problem: two black wallets can look equally plausible. Public details help discovery, while hidden identifying details help a person establish ownership. Our objectives follow that distinction. We bring reporting and search into one place-first interface, explain the public evidence behind a lead, keep proof private, and support a human-reviewed handover. We do not claim that matching alone prevents every false claim.
Transition: These objectives define our users and the scope of the system.

## 3. Requirements & Scope

[SS · 0:50] We support three practical users: the student who lost something, the finder who holds it, and campus desk staff who can help review and return it. The essential functions are account access, report publication and search, understandable match suggestions, private claims, ownership review, and confirmed pickup. The quality requirements are privacy, multilingual input, accessible use and deployable builds. Our delivered scope also includes the minimum staff desk and an illustrative place explorer. We explicitly exclude semantic image matching, institutional identity verification and a complete Bangla interface. Supporting Bengali report content does not mean the whole interface is translated.
Transition: Next I will show the components behind these requirements.

## 4. System Architecture

[SS · 0:55] The frontend is a framework-free application with small ES modules. Hono exposes the APIs, and Drizzle models records stored in libSQL or local SQLite. The campus API remains the system of record across reports, places and recovery, so the explorer does not create a second lifecycle. The matcher combines public text and context. Its provider interface supports cloud embeddings, optional local ONNX or the lexical fallback used today. Sharp processes media and blurs sensitive public variants. The local Three.js bundle loads only for the explorer. Node and Vercel entry points share the backend. The diagram slot is intentionally reserved.
Transition: Neha will explain the design decisions behind consistent, private recovery.

## 5. System Design

[NJN · 0:45] Four decisions matter. Hybrid matching adds context to public text, while missing metadata earns no points. Every claim links the claimant’s own lost report to one found report. Transactions and unique winner indexes prevent conflicting approvals and close both reports together. Public comparisons and private proof stay separate; photos and proof do not contribute to the campus score. The pickup code expires after twenty-four hours and locks after five wrong attempts. Renewal requires the finder or staff. These slots remain empty for the team’s diagrams.
Transition: I will connect those decisions to the implemented modules.

## 6. Implementation

[NJN · 0:30] These are captures of the running application. Report pages explain public match evidence. Recovery handles private claims and reviewer actions through protected routes. Places loads the illustrative explorer, while the account module exposes the staff desk. These screens use real records in the disposable demo. The seeded item artwork is illustrative, as disclosed in our report.
Transition: I will now demonstrate one complete recovery.

## 7. System Demonstration

[NJN · 2:00, including interaction pauses] Before presenting, start a fresh demo and sign in with separate student and finder browser profiles. Keep the student’s private proof and code off the shared screen.
0:00–0:15: Show the Farmgate grey canvas backpack reports. Say: Here are the lost and found descriptions of one prepared demo case. The grey Farmgate case is separate from the already-returned library backpack.
0:15–0:35: Open Matches and compare public details. Say: The explanation supports a possible lead, not a verdict about ownership.
0:35–0:55: In the private student profile, select the corresponding lost report and submit the prepared ownership detail. Say: The claimant provides a detail that is absent from public matching.
0:55–1:20: In the finder profile, compare the private details and approve. Say: This is a human decision; the matching engine cannot approve it.
1:20–1:40: Refresh the student profile privately to obtain the code, then project the finder view. Say: Only the approved claimant receives an active code.
1:40–2:00: Enter that code in the finder profile and confirm both reports are Returned. Say: One completed handover closes the loop for both people. If anything breaks, play the backup recording immediately and narrate the same steps.
Transition: Mim will explain what we measured and where the evidence stops.

## 8. Testing & Results

[JFM · 1:10] Fresh verification passed 261 of 263 unit checks; two production showcase provisioning regressions remain. Zones, TypeScript, build, and static contrast checks passed. The local restart-and-handover gate passed separately; it does not cover showcase provisioning. The full 3D browser gate timed out after twenty minutes. A separate Chromium and Firefox subset completed all four desktop/mobile recovery flows and twenty-eight axe scans with no serious or critical violations. However, seven Firefox font-preload warnings failed its strict warning gate, so browser acceptance remains partial. Cached offline ONNX checks passed thirty-seven tests, verifying runtime integration rather than neural accuracy. In lexical evaluation, all thirty positive queries found a relevant top-five lead; twenty ranked it first. Six of ten absent-item queries still received leads. These small synthetic, correlated descriptions do not establish field accuracy.
Transition: Those limits guide our conclusion and future work.

## 9. Conclusion & Future Work

[JFM · 0:55] CampusFind demonstrates a complete loop: multilingual reporting, understandable lead comparison, private proof review and a handover that resolves both reports. The matcher assists discovery while a person decides ownership. Evaluation is synthetic and similar objects still produce wrong leads. Semantic image matching is not delivered. Current seeded item images are illustrations, so the brief’s requested real-photo screenshots could not be supplied without changing fixtures. Next, we would run an independent bilingual student pilot using unseen objects and absent-item cases. That evidence would guide matcher and alert calibration. Other priorities are complete Bangla translation and reliable notification retries. These are future improvements.
Transition: I will finish with our proposed work areas and shared contribution.

## 10. Individual Contributions

[JFM · 1:00] These cards show balanced proposed presentation work areas. The repository confirms that the modules and deliverables exist, but it does not independently establish who authored each one. The team should confirm the personal assignments before presenting this as a historical authorship record. Shadman’s proposed area covers the interface, reporting, places and responsive design. Neha’s covers the API, authentication, claims, pickup protection and data model. My proposed area covers multilingual matching, provider integration, media privacy and verification evidence. Each card has four deliverables and equal visual weight. All members contributed equally across design, implementation and testing, as required by the brief. Our speaking blocks are also balanced. Thank you; we are ready to discuss the design and its limitations.
Transition: All members are available for the five-minute question-and-answer discussion.