# CampusFind: a six-minute recovery

## Prepare

From `E:\campusfind`, run:

```powershell
npm ci
npm run demo
```

The default lexical matcher needs no model download or external AI service. To present local multilingual ONNX embeddings instead, use:

```powershell
$env:AI_PROVIDER = 'local'
npm run demo
```

The optional Transformers runtime is required. First use may download the model; later launches reuse its cache. Before presenting semantic inference, check `http://localhost:3001/api/health` reports `aiProvider: "local-onnx"` and `aiStatus: "ready"`. Set `$env:AI_PROVIDER = 'lexical'` to switch back. The 2D map basemap separately needs network access.

Open `http://localhost:3001/`. Every launch creates a new disposable database. It never uses the ordinary campus database. Keep the terminal open; stop with Ctrl+C. Open a second browser profile or private window for the finder. Accounts: `student@diu.edu.bd`, `finder@diu.edu.bd`, `desk@diu.edu.bd`; password `demo1234`. These shortcuts work only in explicitly enabled local demo mode.

The prepared live story is the **open light-grey canvas backpack pair at Farmgate**. The **sage-green backpack at Central Library** is already returned and is a separate fallback example. Before projecting, read the prepared Farmgate identifying detail locally as described in step 5; keep that source and all codes off the shared screen.

Rehearsal status: the scripted manual walkthrough below is pending a recorded end-to-end run. Browser automation and screenshot capture alone do not mark it complete. The final report records verification results and any later rehearsal evidence.

## Nearby report checks

The fresh demo contains 120 reports across all six places. Each place has exact pins near its centre, co-located reports, points just inside and outside 250 m, 500 m and 1 km, and approximate public areas. Hidden pins, a report without a shared pin, Lost reports, and Returned/Withdrawn Found reports exercise the exclusions and venue-level fallback.

Open a place's 2D explorer, select its centre report, then choose **Find close findings** at each radius. An exact point just outside the selected radius is excluded; an approximate area can still overlap it. Nearby results include active Found reports only. Pan elsewhere and click the map to try an empty search; the previous result pins should clear. Reset restores the close view of the venue.

## Walkthrough

1. **0:00–0:45, Home, student window.** Say: “A campus loses things every day. We start with the place and a familiar detail.” Show the schematic and recent tag cards. Point out the footer: “Public details. Private proof. Human decisions.”
2. **0:45–1:30, Reports.** Sign in from the account menu as the student. Search `canvas backpack`; identify the open Farmgate pair by its place label. Open the light grey canvas backpack. Say: “The public card shows enough to recognise a lead. Hidden identifying details do not appear here.” The Farmgate story is prepared as an open lost/found pair.
3. **1:30–2:15, Report an item.** Show the four steps and live public-card / possible-match preview. Type a short public title and description. Continue through the place/date step, then leave this draft without publishing. Say: “Public draft fields survive refresh. Private answers and photos do not.” Return to Matches.
4. **2:15–3:00, Matches.** Find the Farmgate backpack pair. Compare the public descriptions and Shared / Different labels. Say: “A possible match is a ranking signal, never ownership proof.” Open How this was ranked. No numeric score is the headline.
5. **3:00–3:45, Claim, student.** Open the found Farmgate backpack and select “This might be mine.” Choose the corresponding lost report. Answer the private identifying question using the prepared server seed detail, viewed locally in `src/db/showcase.ts` in the first `pairs` entry (`family: "FARMGATE"`, field `privateDetail`) before the presentation. Do not project or publish that source. Submit private proof. Say: “Only the participant and reviewer can inspect this answer.”
6. **3:45–4:30, My Recovery, finder window.** Sign in as finder. Open My Recovery and locate the Farmgate backpack case; use Claims if needed. Compare claimant answer and finder detail side by side. Approve ownership. Say: “This is a human decision; the matching system cannot approve a claim.”
7. **4:30–5:15, My Recovery, student.** Select Refresh updates. The approved claim reveals the six-digit pickup code and expiry countdown. Show protected coordination messages. Say: “Share this only after receiving the item in a safe public place.” Keep the code in the private student window while projecting the finder window; do not publish a screenshot containing it.
8. **5:15–5:45, My Recovery, finder.** Enter the student's six digits in the handover field and confirm. Both reports become Returned. Student selects Returned. Say: “One decision closes the loop for both people. One less thing missing.”
9. **5:45–6:30, Places, Profile, How it works.** Show DIU's 2D explorer, optionally choose 3D. Show notification preferences, saved searches and the architecture explanation. End on the Returned state.

Optional: `http://localhost:3001/?present=1` or Shift+P opens the docked guide only in demo mode. Persona switching uses the same ordinary campus accounts. Back/Next navigate the presentation narrative; they do not bypass human ownership checks. Choose Farmgate peer recovery, Campus desk recovery or Community sighting to change the walkthrough. Replay guide and Reset guide restart its steps; they preserve campus reports. Restart npm run demo for a fresh physical recovery story.

## Fallback

If a live presentation loses its connection, keep the existing terminal and reconnect, then retry the same page. For an expired code, finder chooses Renew pickup code. For an already-completed Farmgate story, restart `npm run demo` to obtain a new independent database. For unavailable 3D graphics, use 2D; it displays the same reports. The prepared library backpack already demonstrates a Returned case. `docs/screenshots/final/final_screenshots.pdf`, when generated by browser verification, is the offline visual fallback.

Verification history and any unfulfilled acceptance checks are in [UI_REDESIGN_REPORT.md](UI_REDESIGN_REPORT.md). `npm run test:browser` exercises the unified recovery flow in Chromium and Firefox using its own disposable server/database; it is separate from rehearsing this exact six-minute presentation. Do not run a manual test server from `tests/serve-browser.ts`.
