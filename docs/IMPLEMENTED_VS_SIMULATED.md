# Implemented, simulated and planned

Recovery delivery: November 29, 2026, `development`. Implementation status and verification status are separate; the completed checks and measured limits are recorded below. See [TESTING.md](TESTING.md), [VISUAL_QA.md](VISUAL_QA.md) and [PERFORMANCE.md](PERFORMANCE.md) for observed results.

| Capability | Status | Evidence and boundary |
|---|---|---|
| Campus authentication, reports, bilingual matching, claims and pickup | Implemented and preserved | Existing campus APIs, records and `/index.html` remain available; the network does not automatically migrate historical campus records |
| Beacon network interface | Implemented | Search-first home, grouped place/item suggestions, directory/place feeds, item mosaic/detail, four-step report form and public preview in `public/network.*` |
| Local design system | Implemented | `tokens.css`, local Bricolage Grotesque/Instrument Sans/JetBrains Mono/Noto Sans Bengali, SVG icons, persisted themes and reduced-motion alternatives; final rendered accessibility/performance gates remain under review |
| Network schematic | Implemented | Selectable local SVG with real report counts and place details; schematic, not to scale; an excerpt of MRT Line 6, not a complete transit map |
| Venue zones | Implemented | Eight persistent illustrative Farmgate zones, optional validated report/sighting `zone_id`, scoped `/zones` and `/zone-activity` APIs; unzoned records remain in the unspecified-area list |
| 3D venue explorer | Implemented; performance review in progress | Lazy local Three.js/OrbitControls scene, real zone activity, report selection, type/time filters, level separation, theme changes and disposal. Only Farmgate has a model; no official survey or partnership is implied |
| Accessible venue fallback | Implemented | Equivalent SVG and companion list use the same records and selection. Default for reduced motion/low-power devices; selectable explicitly and used when graphics are unavailable |
| Separate recovery lifecycles | Implemented | Reports, candidates, sightings, claims, custody, handovers, disputes and immutable events in `src/network/store.ts` |
| Match Intelligence | Implemented, limited | Ranked candidates and synchronized image inspection render stored public scores, signals, weights, contributions, attribute differences and ranking limitations. A suggestion never establishes ownership |
| Text/image matching | Implemented fallback | Bilingual lexical/structured scoring plus a 64-bit public-photo perceptual fingerprint. No semantic image-model inference or field accuracy claim |
| Private blind verification | Implemented | Hashed answers, constant-size comparison, three-attempt limit, cooldowns, account/claim/peer quotas and safe audit records |
| Messages and notifications | Implemented | Claim-scoped coordination, best-effort contact masking, persisted unread inbox, optional preferences and deduplicated updates |
| Organization operations | Implemented minimum | Explicit membership, scoped queues, custody intake/storage/release, human claim decisions, disputes and authorized handover. No invented analytics |
| Competing claims | Implemented | Database-enforced winning-claim constraints, concurrent approval coverage and recorded decisions closing other claims after handover |
| Handover | Implemented | Ordinary authorized handover or optional high-entropy, one-use, five-minute text token; not a QR workflow |
| Simulation console | Implemented | Script controls, personas, real application records and merged persisted events; reset/replay reconstruct state through ordinary APIs |
| Demo isolation and production guard | Implemented | Explicit demo flag, defaults off, production rejection, scoped sessions, generation invalidation, namespace-only reset and deterministic replay |
| Architecture view | Implemented | Repository components and implementation/simulation labels |
| Actors, scenario fixtures and demo organizations | Simulated | Their reports, matching, notifications and transitions are real operations; people, partnerships and circumstances are simulated and labeled |
| Email | Simulated safe preview | No network delivery, durable SMTP outbox or delivery claim |
| Sensitive-content protection | Implemented, best effort | Contact-number/email masking, Sharp validation/metadata removal and selected-category blur; no comprehensive NID/address/serial classifier or OCR understanding |
| Semantic image AI, QR camera/encoding, durable email delivery | Planned, not delivered | Fallback matching, text tokens and ordinary handover work without them |
| Advanced analytics and historical campus redesign/migration | Planned, not delivered | Real operational queues exist. The preserved campus interface retains its design and lifecycle |
| Field accuracy and hosted performance | Not measured | Synthetic evaluation only; no deployment target or real-campus evaluation set supplied |

Demo fonts, icons, photos, scripts and venue geometry are local. Three.js loads only on the venue route. Private proof, verification answers and issued tokens must never be copied into public assets or screenshots. Final performance and accessibility acceptance depend on observed evidence, not the presence of a screen.
