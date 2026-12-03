# Beacon — design brief

Beacon connects a lost object to the people and places that can bring it home. It borrows the precision of station wayfinding: quiet surfaces, clear routes, recognizable signals, and evidence before reassurance.

## Principles

1. Start with the place. Search and the live schematic share the first screen; the product is immediately usable.
2. Give objects room. Photography carries discovery, while compact facts and status labels carry decisions.
3. Separate a lead from proof. Match scores are stored public evidence. Private verification and human review have their own clearly marked surfaces.
4. Make density purposeful. Places use a directory, items a mosaic, recovery operations a queue, and messages a thread.
5. Move only when something changes. Motion follows navigation, selection, persisted events, or actual asynchronous work.

## Typography and local assets

Display: Bricolage Grotesque variable, weights 600/700. Body/UI: Instrument Sans variable, weights 400/500/600. Data: JetBrains Mono, tabular numbers. Noto Sans Bengali is the local Bengali fallback for all three stacks. Font faces use `font-display: swap`; no runtime font request leaves this server. Sources and SIL Open Font Licenses live in `public/fonts/README.md` and the adjacent license files.

Scale is 12/16, 14/20, 16/24, 18/26, 22/28, 28/34, 36/42, 52/56, and 72/76 px; the largest mobile sizes are 40/44 and 52/56. Display tracking is −0.03em. Data labels use 12/16 and always retain readable contrast.

## Theme and surfaces

All color and layout decisions live in `public/tokens.css`. Claim Check uses a cool chalk-white canvas, forest-green primary actions, brick-vermilion lost reports, green found reports, harbour-blue sightings, and violet match evidence. After Hours uses an ink-blue-black canvas and three visible levels of surface brightness; mint becomes the primary action and amber the lamp accent. Dark elevation uses borders only. Light elevation uses a restrained shadow solely for overlays and raised surfaces.

The specified semantic palette is the starting point. Measured against all three light surfaces, the starting amber `#B85F00` reached only 4.06:1 and teal `#0B7F75` only 4.41:1. Light lost is therefore darkened to `#A85400` and found to `#08786E`; all other semantic text tokens retain the specified values. All seven semantic/text colors in After Hours exceed 4.5:1 on its three surfaces. Focus uses the specified blue/amber. Text and semantic labels must meet 4.5:1 on every background used, and control boundaries/focus indicators 3:1. Color is always paired with an outline icon and type label. The root verification records repeatable checks in `docs/PERFORMANCE.md` / `docs/VISUAL_QA.md`.

## Structure and components

A compact masthead and horizontal route navigation replace the prototype dashboard rail. Content uses a 12-column grid, 1280px maximum width, 24px desktop gutters and 16px mobile gutters. Spacing uses only 4/8/12/16/24/32/48/64/96px; component minimum tap target is 44px. Radii are 4/8/14px. Pills are reserved for status/filter chips.

Home pairs seven columns of search with five columns of live spatial context. The item feed has a compact filter rail and two tile sizes; item detail pairs an image gallery with sticky facts. Report entry is a four-step form with a live public preview. Match Intelligence uses the ranked rail, image comparison, and stored signal spine. The simulation has a script rail, actual application screen, and event stream; the organization workspace uses a denser queue/detail/action composition. The accessible venue list remains usable alongside either renderer.

Icons are custom, consistent 24-unit SVG outlines with 1.5px strokes; sizes are 16/20/24px. The pin with concentric rings appears only in the brand, active map nodes, a newly found match, static empty states, and selected venue markers. No emoji, decorative glow, gradients, glass, or uniform dashboard grids are used.

Photography uses explicit dimensions, cropped image-first tiles, contained detail inspection, small-radius corners, and useful title-derived alt text. Missing photos get a designed typographic placeholder rather than fabricated images.

## Motion and evidence

Native CSS, Web Animations and View Transitions are sufficient; no animation dependency is added. Durations are 120/200/320/600ms with the specified ease-out/ease-in-out curves. Only transform and opacity animate. Navigation moves content 8px, form steps 24px, and actual new events enter once. Hover and focus never delay an action. Reduced motion substitutes an opacity fade at most 120ms, static rings and immediate camera framing; the default venue renderer becomes 2D.

Signal values, weights and contributions render directly from the stored match record. Comparison states use text and shape alongside color. Event timelines use tabular monospace timestamps and an honest persisted event order. Neither graph nor animation invents a record.

## Verification ownership

The implementation is verified with API/invariant regression tests, browser interaction, screenshots at 360/768/1280px in both themes, keyboard checks, contrast/token checks, and an outbound-blocked demo. Visual weaknesses and refinements are recorded in `docs/VISUAL_QA.md`; this brief is a design commitment, not evidence that those checks have passed.
