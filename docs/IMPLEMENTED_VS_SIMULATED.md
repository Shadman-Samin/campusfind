# Implemented, simulated and deferred

| Capability | Status | Evidence / boundary |
|---|---|---|
| Campus auth, reports, bilingual matching, claim and pickup flow | Implemented and preserved | Existing 207-test baseline and Firefox workflows; existing APIs remain available |
| Place directory, feeds, discovery and following | Implemented | `/api/network/places`, reports, sightings and follow records |
| Offline 2D Explorer | Implemented | Keyboard-selectable SVG, real counts, place/category/item filters; schematic label |
| Separate lifecycle entities | Implemented | Network reports, candidates, sightings, claims, custody, handovers, disputes and immutable events |
| Namespace isolation and replay | Implemented | Generation-scoped signed demo sessions; deterministic real API scripts; transactional reset |
| Demo safety | Implemented | Explicit `DEMO_MODE=true`, defaults off; production startup guard; demo credentials rejected off |
| Public match evidence | Implemented | Stored score, normalized signals, weights, contributions, attributes and limitations |
| Text matching | Implemented fallback | Existing bilingual lexical engine; the network demonstration makes no neural inference claim |
| Image comparison | Implemented, limited | 64-bit perceptual fingerprint of sanitized public photo; no semantic image model; no field image accuracy evaluation |
| Private blind verification | Implemented | Hashed answer, constant-size comparison, three-attempt limit, increasing cooldown, account/claim/peer rate limits, safe audit |
| Protected messages and notifications | Implemented | Claim-scoped messages, safe masking, unread state, preferences and deduplication; separate completion update |
| Organization desk | Implemented minimum | Explicit organization membership, custody intake/storage/release, claim decisions and authorized handover |
| Disputes and competing claims | Implemented | Separate records and decisions; unique winning claim for found and lost reports; concurrent approval test |
| Handover | Implemented | Authorized ordinary handover or optional high-entropy one-use, five-minute text token |
| Architecture view | Implemented | Repository file/technology/flow panel with status labels |
| Scenarios A, B/C, D, E | Simulated actors and fixtures, real operations | Real endpoints, matching, database, notifications and events; fixed demo clock |
| Organization partnerships | Simulated only | Place names are real context; no endorsement, verification or real partnership is asserted |
| Email | Simulated static safe preview | No delivery, SMTP queue, provider or delivery claim in the network context |
| Sensitive text protection | Best effort | Contact-number/email masking in public text and messages; no comprehensive NID/address/serial classifier |
| Upload protection | Implemented, limited | Sharp validation, metadata removal and blur for ID/card/wallet categories; no OCR or automatic content understanding |
| Advanced organization analytics | Deferred | Real operational queues exist; advanced KPI/aging charts are not implemented |
| QR encoding/scanning | Deferred | Text token and ordinary handover work. QR UI was not substituted with a fake image |
| 3D venue and external services | Cut by gate | No half-day 3D budget or complete SHOULD gate; no speculative infrastructure |
| Real-campus accuracy and hosting performance | Not measured | Synthetic evaluation only; deployment target not supplied |

Network records are an additive recovery context in the same database. Old campus reports are intentionally not automatically copied into it, and the campus interface retains its existing design. Full campus-page redesign, live migration of historical records into the new lifecycle, a persistent email outbox and advanced dashboard analytics remain outside this delivery. These are explicit deviations from the broader master brief, not implied completed features.
