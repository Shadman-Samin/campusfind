# Matching: implementation and limits

Network pipeline: retrieve opposite-type open reports in the same category within 30 days → compare public structured attributes → use existing bilingual lexical text scorer → compare sanitized public-photo fingerprints if present → location-hierarchy relevance → forward-time exponential decay → configurable weighted sum → persist complete evidence in `network_candidates.evidence`.

Weights are centralized in `src/network/matching.ts`: text 0.44, public attributes 0.16, place 0.16, time 0.14, image fingerprint 0.10. Missing signal groups contribute zero; group weights are not redistributed. The structured-attribute group averages only known comparisons and lists unknown fields separately. Color/model contradictions and the existing text contradiction detector exclude a pair. Candidate threshold is 40. Image fingerprints compare coarse composition; they do not recognize objects or infer ownership. Local ONNX remains available in the original campus matcher; the network defaults to the labeled deterministic lexical fallback. Network retrieval uses category, time and a shared place hierarchy; the place contribution distinguishes exact, parent/child and shared-ancestor locations.

Public projection excludes private answers, exact locations, contacts and verification fields. Only the already-public sanitized photo supplies its fingerprint. The API does not serialize the answer hash, stored image fingerprint or token hash. UI scores are read from the stored evidence; normalized values, weights, contributions and missing-data flags are shown. Matching cannot create a claim or mark a report returned. Human approval plus completed handover is required.

## Reproducible small synthetic evaluation

Run `npm run eval:network`. The committed `tests/fixtures/matching-eval.json` has 25 found reports, 40 English/Bangla/Banglish queries and 30 positive queries, including similar wallets, keys, earbuds and backpacks. Labels predate this network upgrade. `docs/network-matching-results.json` records every top-one failure.

Measured on 2026-11-29:

| Metric | Result | Definition |
|---|---:|---|
| Top-1 retrieval | 22/30 = 73.3% | First threshold-eligible candidate is relevant; positive queries only |
| Top-3 retrieval | 30/30 = 100% | At least one relevant candidate in first three; positive queries only |
| Candidate precision | 30/71 = 42.3% | Relevant pairs divided by all candidates returned at threshold 40, including no-match queries |

These results are small synthetic-corpus checks, not real-world accuracy. Similar items produce many false leads. Particularly difficult cases include a brown snap wallet, an empty ID holder, duck/padlock keys, different AirPods models, and near-identical backpacks. No image-labeled dataset was supplied; the image feature is not accuracy-validated and should not be used for high-stakes ranking claims. The demonstration deliberately reuses a bundled image and publicly labels that fact.

Golden tests verify deterministic seeded evidence, state preservation and replay. Public-photo ablation removes ten points from identical eligible fixture photos and explicitly marks image evidence missing/disabled. Existing campus model-evaluation documentation and thresholds remain applicable only to the campus matcher.
