# Recovery repair plan

Work continues on `development`. Preserve baseline commit `43d88b9`, the supplied prompts, and a backup of development data. Parallel agents own disjoint files and develop in isolated copies; integration compares each owned file against its captured baseline.

1. **Audit and gate.** Inspect source, docs and real scenario endpoints. Run the existing regression suite and `npm run demo:check` with separate disposable temporary roots and database URLs. Capture baseline browser screenshots. No UI integration until the recovery path passes.
2. **Core integration.** Add eight persistent illustrative Farmgate zones. Add nullable `zone_id` fields without changing existing records; validate both API writes and database writes. Expose `/api/network/places/:id/zones` and `/zone-activity`, scoped to the viewer namespace with type/time filters and an unspecified-area group. Keep private proof and hashes out of all results. Bind Hero report fixtures to actual zones and test migrations, counts, privacy, filtering and place boundaries.
3. **Beacon design.** Establish local typography, icon and token sources. Transform the search-first homepage, directory/place, feed/detail, report flow, match comparison, simulation, desk and inbox while retaining real endpoints and state transitions.
4. **Venue experience.** Dynamically import the local procedural Three.js scene only when requested. Provide mouse/touch controls, zone/marker selection, filters and a synchronized keyboard-accessible list. Provide the same data and actions in SVG when WebGL is absent, device resources are weak, reduced motion is preferred or 2D is chosen.
5. **Verification and delivery.** Run API/regression/production checks and the foreground-owned browser runner. Inspect three widths in two themes, repeat refinement passes, run token/contrast/accessibility/bundle/offline checks, and record measured limits. Update delivery status and the exact demo script. Commit only runnable verified checkpoints.

## Cut list and boundaries

No framework/database migration, paid service or external demo dependency. Preserve the campus client and data contracts. Semantic image inference, QR camera/scanning, durable external mail delivery, OCR redaction and advanced analytics remain explicitly limited unless implemented and tested separately. The required 3D venue is additive and ordinary recovery always works without WebGL. If performance misses the target, simplify geometry/effects and preserve equivalent SVG/list functionality; do not fabricate measurements.


## Completion

All five phases above have delivery evidence in [RECOVERY_DELIVERY.md](RECOVERY_DELIVERY.md). Review used three visual passes, targeted fixes and continuations of unfinished checks rather than repeating the completed matrix. Final byte, contrast, accessibility, control and timing records are committed alongside the source. The explicit cut list remains unchanged.
