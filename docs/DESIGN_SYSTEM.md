# CampusFind design system

CampusFind is a campus noticeboard with the care of a helpful person. Claim Check pairs cool chalk-white surfaces with a forest-green action colour and a small vermilion tag accent. The theme has its own dark forest surfaces, rather than inverted daytime colours.

## Loading order and tokens

Load `tokens.css`, `base.css`, `components.css`, then `pages.css`. All palette values live in `tokens.css`. Body text uses Instrument Sans; headings use Bricolage Grotesque. Noto Sans Bengali is the explicit Bengali face: wrap Bengali text in `lang="bn"` for generous line spacing without negative tracking. JetBrains Mono is reserved for pickup codes. All four files are local, OFL licensed and together total approximately 246 KB.

Spacing follows 4/8 pixels: 4, 8, 12, 16, 24, 32, 48, 64 and 96. Corners are 8/12/20 pixels. The main container is 1200 pixels. The system has flat, gently raised and dialog elevation. Breakpoints adapt at 390, 768, 1024 and 1280; 360 receives one-column cards and a fixed five-action bottom navigation.

Use semantic token roles rather than literal colours. `--primary` is forest green in daylight and a pale sage on dark surfaces. Status chips combine an icon, a label and a colour: lost amber, found green, possible match ochre, returned green with a check, problem red. The yellow accent is for match moments, never low-contrast text on white.

## Components

The unlinked `/styleguide.html` renders the complete inventory in either theme. Its theme control changes the root `data-theme` attribute, with no remote assets or inline script.

| Component | Markup / class | Behaviour and guidance |
| --- | --- | --- |
| Button | `.button.primary`, `.secondary`, `.ghost`, `.danger` | At least 44 px; loading uses `aria-busy="true"` and a spinner; disabled uses native `disabled`. |
| Icon button | `.icon-button` | Accessible name is mandatory; toggle uses `aria-pressed`. |
| Input / select / textarea | `.field > label/input` or wrapping label | Native fields, visible labels, hint via `aria-describedby`; use `aria-invalid` for errors. |
| Date-time field | native `datetime-local` | Show the shared Asia/Dhaka formatted value beneath it. |
| Dropzone | `label.dropzone` with file input | Styled file chooser; keyboard focus remains on the native control; show removable preview. |
| Status / chip / badge | `.chip.lost/.found/.match/.returned/.problem`, `.badge` | Labels are required; icon and colour supplement meaning. |
| Report card | `.report-card > .report-art + .card-body` | Fixed 4:3 artwork, equal-height body, small string-hole detail; title wraps. |
| Lead card | `.lead-card` and `.compare-grid` | Two public reports; stack on phone; a drawn line connects a newly revealed lead. |
| Timeline | `.timeline` | Ordered steps, complete and active classes; `aria-current="step"` identifies current state. |
| Modal / sheet | native `dialog.modal` | `showModal()` provides focus containment; restore focus on close. Becomes a bottom sheet below 768 px. |
| Toast | `.toast[role=status]` | Live polite update above bottom navigation; when a dialog is open it moves to the top. |
| Tabs | `.tabs` | Active `aria-selected` for tab panels or `aria-pressed` for filtering; both are styled. |
| Skeleton | `.skeleton`, `.skeleton-card` | Stable layout while awaiting data; screen reader gets a meaningful status. |
| Empty state | `.empty` | Original illustration, kind explanation and one next action. |
| Banner | `.banner`, `.warning`, `.error` | Contextual explanation and next step; plain text in addition to colour. |
| Avatar | `.avatar` | Initials in a quiet circle; do not imply a verified identity. |

## Original imagery and motion

`art.js` exports `icon(name, size)` and `illustration(category)`. Every icon comes from one hidden inline SVG sprite. The thirteen original item illustrations cover bag, wallet, phone, earbuds, keys, watch, ID/card, bottle, umbrella, laptop/charger, book/notebook, glasses and other. Their colours follow theme tokens, so a missing photo always has a useful visual.

Motion uses one easing family and 120/200/300 ms durations. A slow pin ring is limited to the signal map. Match cards join once; handover shows a calm returned panel. `prefers-reduced-motion` disables movement throughout the interface. Focus rings are always visible, controls have 44 px minimum targets, and mobile dialogs reserve their own scroll area.

## Verification

Run the browser suite through its disposable runner. Capture the styleguide at 360 and 1280 in light and dark. Run the shared contrast gate and axe checks on the rendered product; token contrast is necessary but does not replace rendered-page verification. Review long titles, Bengali copy, keyboard focus, both modal sizes and report-art proportions before calling a screen finished.
