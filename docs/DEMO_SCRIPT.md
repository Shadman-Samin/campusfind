# Six-minute demonstration

Use `npm run demo`, then open `http://localhost:3001/network.html`. This creates a new disposable database; it never resets `data/campusfind.db`. Internet access is unnecessary. Demo mode is explicitly enabled by this development launcher. Run `npm run demo:check` before presenting.

## Exact sequence

| Time | Clicks | Explain |
|---|---|---|
| 0:00–0:45 | Discover → search `Farmgate` → Find a place → Explore this place | Start at a place. It is community-listed; no transit authority partnership is claimed. |
| 0:45–1:20 | Network explorer → select Farmgate with mouse or Tab/Enter | The drawing is schematic, not to scale. Counts are database queries, not showcase statistics. |
| 1:20–2:30 | Scenario A → Reset → Next three times | Lost and found reports are persisted. The third beat calls the real matcher, saves evidence and creates an inbox notification. |
| 2:30–3:15 | Match intelligence | Read weighted contributions, public attribute comparisons, occurrence times and missing evidence. Public-photo fingerprints compare appearance, not identity. Two simulated reports reuse the same bundled photo; this is not a field accuracy demonstration. |
| 3:15–4:15 | Next twice | The owner files a claim and submits a private answer through a simulated action. The UI receives pass/fail, not the answer. AI does not approve ownership. |
| 4:15–5:00 | Next, then Next | Read the protected coordination message and the human approval. The automatic persona change opens the actual authorized application screen. |
| 5:00–5:30 | Next twice | Ordinary authorized handover is approved, then completed. Both reports become returned. The real merged event stream records it. |
| 5:30–6:00 | Choose B/C University desk → Next through custody; explain continuation | Organization staff must belong to DIU. Community finders cannot act as the desk. State honestly that the organization and partnership are simulated. |

Nine Hero beats; ten authority/hybrid beats; two sighting beats; sixteen competing-claim beats. A full uninterrupted Hero fits within six minutes on the tested local setup. The point of the presentation is human trust and explainable leads, not a perfect matcher.

## Alternate paths

- **Delivered network path:** use Network explorer and keyboard-selectable SVG nodes. If the explorer view is unavailable, use Discover → place search → place page; the same mode, partnership label and real counts are shown.
- **Delivered handover path:** ordinary authorized handover. For a manual token demonstration, stop after authorization, choose Item owner, Recovery desk → Generate one-time token, switch to Community finder or the authorized DIU operator and validate the token. It expires in five minutes and is one-use. QR rendering/scanning is not delivered; do not call the text token a QR workflow. The alternate non-token path is Record authorized handover.
- D shows a community sighting while the report stays open. E shows independent claimants, a dispute review and a human decision. Finishing a competing recovery records why remaining claims are rejected.

## Recovery during presentation

- Next replays the prefix through real APIs using fixed fixtures; Back reconstructs the preceding state. This is labeled replay, not time travel on live records.
- Replay repeats the current prefix. Reset clears only the active demo namespace. Reset all clears demo namespaces only. Campus and live network records are untouched.
- A stale session after reset is intentional. Re-select a seeded persona. R replays; Alt+Left/Right move between beats. Shortcuts are suppressed while typing.
- If a port is busy, set `CAMPUSFIND_DEMO_PORT` to another unused port except 3000. Never kill an unrelated server.
- If ONNX or internet access is unavailable, use the default deterministic lexical demo; the fallback label is visible. No external email is sent.

For manual form testing inside the fixed-clock demo, use 2026-11-29 10:00 (lost) and 11:00 (found), Dhaka time. The demo clock starts at 12:00 Dhaka; later occurrence times are rejected by design. Live sessions use the actual clock.
