# CampusFind UI source snapshots

Generated 3 December 2026 from the verified unified interface. These are complete source files, not excerpts. Secret-like credential literals, if present, are redacted. The feed is in pages.js; the four-step report is in wizard.js.

## public/tokens.css

Source SHA-256: `f5d93f2348393836ba52f9e64ad8c4d968aeab0f33be1e185801cb2f78336ce6`

```css
/* CampusFind — warm paper in daylight, a quiet forest after dark. */
@font-face{font-family:'Bricolage Grotesque';font-style:normal;font-weight:200 800;font-display:swap;src:url('/fonts/bricolage-grotesque-latin.woff2') format('woff2')}
@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:400 700;font-display:swap;src:url('/fonts/instrument-sans-latin.woff2') format('woff2')}
@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400 600;font-display:swap;src:url('/fonts/jetbrains-mono-latin.woff2') format('woff2')}
@font-face{font-family:'Noto Sans Bengali';font-style:normal;font-weight:400 600;font-display:swap;src:url('/fonts/noto-sans-bengali.woff2') format('woff2');unicode-range:U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+25CC,U+A8F1,U+11DF0-11DF1}
:root{
 color-scheme:light;
 --bg:#F7F5ED;--surface:#FFFEFA;--surface-raised:#F0F0E6;--border:#DADFD1;--text:#183C31;--text-muted:#58685E;
 --primary:#164D3D;--primary-text:#FFFFFF;--lost:#9B450F;--found:#176443;--sighting:#285D88;--match:#6A5310;--danger:#AA3232;--focus:#22664E;
 --control-border:#7A887A;--map-line:#A3B6A1;--map-water:#DCE8DF;--accent:#F0CB55;--accent-ink:#3E381B;
 --lost-bg:#F9E7D7;--found-bg:#E1EDDF;--match-bg:#F7EEC8;--danger-bg:#FBE8E3;--sighting-bg:#E6EDF2;--returned-bg:#DAECE1;
 --art-bg:#ECEEE4;--art-paper:#FFFBEB;--art-body:#C3CDBE;--art-detail:#819789;--art-line:#335344;--art-signal:#E4BF4E;--art-shadow:#C3CEBE;
 --shadow-1:0 4px 16px #183C3108;--shadow-2:0 16px 48px #183C311F;--overlay:#13271F80;
 --ink:var(--text);--muted:var(--text-muted);--line:var(--border);--tint:var(--surface-raised);--warm:var(--lost);--shadow:var(--shadow-1);
 --font-display:'Bricolage Grotesque','Noto Sans Bengali',sans-serif;--font-body:'Instrument Sans','Noto Sans Bengali',sans-serif;--font-data:'JetBrains Mono','Noto Sans Bengali',monospace;
 --text-xs:12px;--text-sm:14px;--text-base:16px;--text-lg:18px;--text-xl:22px;--text-2xl:28px;--text-3xl:36px;--text-4xl:52px;--text-5xl:72px;
 --line-xs:16px;--line-sm:20px;--line-base:24px;--line-lg:28px;--line-xl:28px;--line-2xl:36px;--line-3xl:44px;--line-4xl:56px;--line-5xl:76px;
 --weight-normal:400;--weight-medium:500;--weight-semibold:600;--weight-bold:700;--tracking-display:-.025em;--tracking-label:.12em;
 --s-1:4px;--s-2:8px;--s-3:12px;--s-4:16px;--s-5:24px;--s-6:32px;--s-7:48px;--s-8:64px;--s-9:96px;
 --r-sm:8px;--r-md:12px;--r-lg:20px;--r-pill:999px;--stroke:1px;--stroke-strong:2px;--icon-stroke:1.5px;--focus-offset:4px;
 --tap:44px;--icon-sm:16px;--icon-md:20px;--icon-lg:24px;--content-width:1200px;--gutter:32px;
 --d-fast:120ms;--d-base:200ms;--d-slow:300ms;--d-scene:600ms;--d-ping:3000ms;--d-stagger:80ms;
 --ease-out:cubic-bezier(.2,.7,.3,1);--ease-inout:cubic-bezier(.2,.7,.3,1);
 --masthead-height:88px;--nav-height:72px;--brand-mark:40px;--hero-map-height:400px;--map-height:480px;--map-height-mobile:280px;
 --feed-rail:224px;--feed-row:320px;--detail-image-height:520px;--thumb-height:96px;--strip-width:280px;--strip-image-height:200px;--preview-image-height:240px;
 --script-width:224px;--event-width:280px;--timeline-height:384px;--desk-row:44px;--score-size:52px;--modal-width:640px;--popover-width:640px;
 --venue-height:560px;--venue-height-mobile:400px;--venue-list-height:640px;--venue-label-width:160px;--venue-marker-size:24px;--venue-map-label:2px;--venue-map-title:3px;
 --z-nav:10;--z-popover:30;--z-demo:40;--z-toast:70;--z-modal:60;
}
html[data-theme=dark]{
 color-scheme:dark;
 --bg:#111E19;--surface:#192B23;--surface-raised:#22382D;--border:#3D5547;--text:#F0F1E6;--text-muted:#B5C2B2;
 --primary:#B8D5B7;--primary-text:#14291E;--lost:#FFC18A;--found:#B5D8B4;--sighting:#A8CFE8;--match:#F0D579;--danger:#FFB3A3;--focus:#F0D579;
 --control-border:#91A98F;--map-line:#6F8A73;--map-water:#263F34;--accent:#E8C65E;--accent-ink:#28281C;
 --lost-bg:#483526;--found-bg:#294332;--match-bg:#403C27;--danger-bg:#4B302A;--sighting-bg:#2B3C47;--returned-bg:#284A38;
 --art-bg:#23392C;--art-paper:#D9DEBD;--art-body:#9EAF91;--art-detail:#688876;--art-line:#D4DEC7;--art-signal:#E8C65E;--art-shadow:#14261C;
 --shadow-1:none;--shadow-2:0 16px 48px #030C0866;--overlay:#050E09B3;
}
@media(max-width:1024px){:root{--text-5xl:60px;--line-5xl:64px;--gutter:24px}}
@media(max-width:767px){:root{--gutter:16px;--text-4xl:40px;--line-4xl:44px;--text-5xl:48px;--line-5xl:52px;--hero-map-height:320px;--map-height:360px;--detail-image-height:360px;--feed-row:280px;--masthead-height:72px}}
```

## public/components.css

Source SHA-256: `7c44b8957ea13fccb8434c2467dd4b85aadc87d829a2244fd182cf2b157addfa`

```css
/* CampusFind components share one quiet border, a clear focus ring and room to tap. */
button,.button{min-height:var(--tap);border:var(--stroke) solid var(--border);border-radius:var(--r-sm);background:var(--surface);color:var(--text);padding:var(--s-3) var(--s-5);font-size:var(--text-sm);font-weight:var(--weight-semibold);line-height:var(--line-sm);text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:var(--s-2);transition:background var(--d-fast) var(--ease-out),border-color var(--d-fast) var(--ease-out),transform var(--d-fast) var(--ease-out)}
button:hover,.button:hover{background:var(--surface-raised);border-color:var(--control-border);text-decoration:none}
button:active,.button:active{transform:translateY(var(--stroke))}
.primary,button.primary,.button.primary{background:var(--primary);border-color:var(--primary);color:var(--primary-text)}
.primary:hover,button.primary:hover,.button.primary:hover{background:var(--text);border-color:var(--text);color:var(--bg)}
.secondary{background:transparent;border-color:var(--control-border)}
.ghost{background:transparent;border-color:transparent}
.danger{background:var(--danger-bg);border-color:transparent;color:var(--danger)}
.button[aria-busy=true]::after,button[aria-busy=true]::after{content:'';width:var(--icon-sm);height:var(--icon-sm);border:var(--stroke-strong) solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin 1s linear infinite}
.icon-button{width:var(--tap);height:var(--tap);padding:var(--s-3);flex:none;background:transparent;border-color:transparent}
.icon-button:hover{border-color:var(--border)}
.field{display:flex;flex-direction:column;gap:var(--s-2);min-width:0;margin-bottom:var(--s-5)}
label{display:block;font-weight:var(--weight-medium);font-size:var(--text-sm);margin-bottom:var(--s-2)}
.field>label{margin:0}
input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea{width:100%;min-height:var(--tap);padding:var(--s-3) var(--s-4);border:var(--stroke) solid var(--control-border);border-radius:var(--r-sm);background:var(--surface);color:var(--text);font:inherit;line-height:var(--line-base);transition:border-color var(--d-fast) var(--ease-out),box-shadow var(--d-fast) var(--ease-out)}
input::placeholder,textarea::placeholder{color:var(--text-muted);opacity:1}
input:focus,select:focus,textarea:focus{border-color:var(--primary)}
textarea{min-height:128px;resize:vertical}
input[type=checkbox],input[type=radio]{width:var(--icon-md);height:var(--icon-md);accent-color:var(--primary);flex:none;vertical-align:middle}
input[type=file]{max-width:100%;font-size:var(--text-sm)}
input[type=file]::file-selector-button{font:inherit;background:var(--primary);color:var(--primary-text);border:0;border-radius:var(--r-sm);padding:var(--s-3) var(--s-4);margin-right:var(--s-3);cursor:pointer}
input[readonly]{background:var(--surface-raised)!important;color:var(--text-muted)!important}
[aria-invalid=true]{border-color:var(--danger)!important}
.field-hint,.field small,.field-error{font-size:var(--text-sm);line-height:var(--line-sm);margin:0;color:var(--text-muted)}
.field-error{color:var(--danger)}
.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 var(--s-5)}
.form-grid>.full{grid-column:1/-1}
.choice-group{display:flex;gap:var(--s-3);flex-wrap:wrap}
.choice{display:flex;gap:var(--s-3);align-items:center;border:var(--stroke) solid var(--border);border-radius:var(--r-sm);padding:var(--s-4);flex:1;cursor:pointer;min-height:var(--tap);margin:0}
.choice:has(input:checked){border-color:var(--primary);background:var(--found-bg)}
.switch-row{display:flex;gap:var(--s-4);align-items:flex-start;padding:var(--s-4);background:var(--found-bg);border-radius:var(--r-md);font-size:var(--text-sm)}
.switch-row input{margin-top:var(--s-1)}
.switch-row p{margin:var(--s-1) 0 0;color:var(--text-muted)}
.dropzone{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--s-3);min-height:224px;padding:var(--s-6);border:var(--stroke-strong) dashed var(--control-border);border-radius:var(--r-md);background:var(--surface-raised);text-align:center;position:relative}
label.dropzone{cursor:pointer;font-weight:var(--weight-normal)}
.dropzone:focus-within,.dropzone.dragging{border-color:var(--focus);background:var(--found-bg)}
.dropzone input[type=file]{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}
.dropzone>.icon{width:var(--s-6);height:var(--s-6)}
.dropzone p{margin:0}
.dropzone img{max-height:var(--preview-image-height);border-radius:var(--r-sm)}
.chip,.pill,.badge{display:inline-flex;align-items:center;gap:var(--s-1);width:fit-content;min-height:var(--s-5);padding:var(--s-1) var(--s-3);border-radius:var(--r-pill);font-size:var(--text-xs);line-height:var(--line-xs);font-weight:var(--weight-semibold);background:var(--surface-raised);color:var(--text-muted);white-space:nowrap}
.chip.lost,.pill.lost{background:var(--lost-bg);color:var(--lost)}
.chip.found,.pill.found{background:var(--found-bg);color:var(--found)}
.chip.match,.pill.match,.chip.strong{background:var(--match-bg);color:var(--match)}
.chip.returned,.pill.returned{background:var(--returned-bg);color:var(--found)}
.chip.danger,.chip.problem{background:var(--danger-bg);color:var(--danger)}
.chip.sighting{background:var(--sighting-bg);color:var(--sighting)}
.chip.demo{font-size:var(--text-xs);background:var(--match-bg);color:var(--match)}
.badge{min-width:var(--s-5);justify-content:center;padding-inline:var(--s-2)}
.avatar{display:inline-grid;place-items:center;flex:none;width:var(--tap);height:var(--tap);border-radius:50%;background:var(--found-bg);color:var(--found);font-family:var(--font-display);font-size:var(--text-lg);font-weight:var(--weight-semibold)}
.card{padding:var(--s-5);background:var(--surface);border:var(--stroke) solid var(--border);border-radius:var(--r-md)}
.card>:last-child{margin-bottom:0}
.report-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--s-5)}
.report-card{display:flex;flex-direction:column;min-width:0;background:var(--surface);border:var(--stroke) solid var(--border);border-radius:var(--r-md);overflow:hidden;box-shadow:var(--shadow-1);position:relative;transition:transform var(--d-base) var(--ease-out),border-color var(--d-base) var(--ease-out)}
.report-card::after{content:'';position:absolute;top:var(--s-4);right:var(--s-4);width:var(--s-3);height:var(--s-3);background:var(--bg);border:var(--stroke) solid var(--control-border);border-radius:50%;box-shadow:0 0 0 var(--s-1) var(--surface);pointer-events:none}
.report-card:hover{transform:translateY(calc(var(--s-1)*-1));border-color:var(--control-border)}
.report-art{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:4/3;background:var(--art-bg);overflow:hidden;text-decoration:none}
button.report-art{width:100%;height:auto;min-height:0;padding:0;border:0;border-radius:0}
.report-art>img,.report-art>.item-illustration{width:100%;height:100%;object-fit:cover}
.item-illustration{display:block;max-width:100%;height:auto;color:var(--art-line)}
.report-art .chip{position:absolute;top:var(--s-4);left:var(--s-4)}
.card-body{display:flex;flex:1;flex-direction:column;padding:var(--s-5);gap:var(--s-2);min-width:0}
.card-body h3{font-size:var(--text-lg);line-height:var(--line-lg);margin:var(--s-1) 0 0}
.card-body h3 a{text-decoration:none}
.card-body h3 a:hover{text-decoration:underline}
.card-body p{margin:0;color:var(--text-muted);font-size:var(--text-sm);line-height:var(--line-sm)}
.card-body time{display:block;margin-top:auto;padding-top:var(--s-3);color:var(--text-muted);font-size:var(--text-xs)}
.card-meta{display:flex;align-items:center;gap:var(--s-2);color:var(--text-muted);font-size:var(--text-sm)}
.card-body .toolbar{margin-top:auto;padding-top:var(--s-3)}
.card-body .toolbar .button,.card-body .toolbar button{padding-inline:var(--s-3)}
.photo-credit{padding:var(--s-2) var(--s-4);font-size:var(--text-xs);line-height:var(--line-xs);margin:0;color:var(--text-muted)}
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:280px;text-align:center;padding:var(--s-7) var(--s-5);background:var(--surface);border:var(--stroke) dashed var(--border);border-radius:var(--r-md);grid-column:1/-1}
.empty>.item-illustration{width:160px;margin-bottom:var(--s-3)}
.empty>.icon{width:var(--s-7);height:var(--s-7);margin-bottom:var(--s-5);color:var(--found)}
.empty p{max-width:440px;margin-bottom:var(--s-5);color:var(--text-muted)}
.empty h2,.empty h3{margin-bottom:var(--s-3)}
.empty .toolbar{justify-content:center}
.tabs{display:flex;flex-wrap:wrap;gap:var(--s-1);padding:var(--s-1);width:fit-content;border:var(--stroke) solid var(--border);border-radius:var(--r-sm);background:var(--surface-raised);margin-bottom:var(--s-5)}
.tabs button,.tabs a{border-color:transparent;background:transparent;padding:var(--s-3) var(--s-4);text-decoration:none;min-height:var(--tap);font-size:var(--text-sm);line-height:var(--line-sm);border-radius:var(--r-sm);display:flex;align-items:center;justify-content:center}
.tabs [aria-selected=true],.tabs [aria-current=page],.tabs .active{background:var(--surface);box-shadow:var(--shadow-1);color:var(--text)}
.banner{display:flex;gap:var(--s-3);align-items:flex-start;padding:var(--s-4) var(--s-5);border-radius:var(--r-sm);background:var(--found-bg);color:var(--found);font-size:var(--text-sm);line-height:var(--line-base);margin-bottom:var(--s-5)}
.banner.warning{background:var(--match-bg);color:var(--match)}
.banner.error{background:var(--danger-bg);color:var(--danger)}
.banner p{margin:0}
.banner .icon{margin-top:var(--s-1)}
.toast,#toast{position:fixed;right:var(--gutter);bottom:var(--s-5);z-index:var(--z-toast);max-width:min(440px,calc(100% - var(--gutter)*2));padding:var(--s-4) var(--s-5);border:var(--stroke) solid var(--border);border-radius:var(--r-md);background:var(--text);color:var(--bg);box-shadow:var(--shadow-2);font-size:var(--text-sm);line-height:var(--line-base);animation:arrive var(--d-base) var(--ease-out)}
body:has(dialog[open]) .toast,body:has(dialog[open]) #toast{bottom:auto;top:var(--s-3);max-width:calc(100% - var(--gutter)*2)}
.modal,dialog{padding:0;width:min(calc(100% - var(--gutter)*2),var(--modal-width));max-height:calc(100dvh - var(--s-7));overflow:auto;border:var(--stroke) solid var(--border);border-radius:var(--r-lg);background:var(--surface);color:var(--text);box-shadow:var(--shadow-2)}
dialog::backdrop{background:var(--overlay)}
.modal-content,.modal-body,dialog>form,dialog>.dialog-body{padding:var(--s-6)}
.modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--s-5);padding:var(--s-5) var(--s-6);border-bottom:var(--stroke) solid var(--border)}
.modal-header h2,.modal-header h3{margin:0}
.modal-footer{display:flex;justify-content:flex-end;gap:var(--s-3);padding:var(--s-5) var(--s-6);border-top:var(--stroke) solid var(--border)}
.timeline{list-style:none;padding:0;margin:var(--s-5) 0;display:grid;gap:var(--s-5)}
.timeline li{position:relative;padding-left:var(--s-6);min-width:0}
.timeline li::before{content:'';position:absolute;left:var(--s-1);top:var(--s-2);width:var(--s-3);height:var(--s-3);border:var(--stroke-strong) solid var(--border);background:var(--surface);border-radius:50%}
.timeline li:not(:last-child)::after{content:'';position:absolute;left:calc(var(--s-2) + var(--stroke));top:var(--s-5);bottom:calc(var(--s-5)*-1);width:var(--stroke);background:var(--border)}
.timeline li.complete::before,.timeline li.active::before{background:var(--found);border-color:var(--found)}
.timeline strong{display:block}
.timeline p,.timeline time{display:block;font-size:var(--text-sm);line-height:var(--line-sm);color:var(--text-muted);margin:var(--s-1) 0 0}
.skeleton{position:relative;overflow:hidden;background:var(--surface-raised);border-radius:var(--r-sm);min-height:var(--s-5)}
.skeleton::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent,var(--surface),transparent);transform:translateX(-100%);animation:shimmer 1.6s var(--ease-out) infinite}
.skeleton-card{height:320px;border:var(--stroke) solid var(--border);border-radius:var(--r-md);overflow:hidden}
.skeleton-card .skeleton:first-child{height:200px}
.skeleton-card .skeleton+div{margin:var(--s-4)}
.skeleton>div{min-height:var(--s-7);margin:var(--s-5);background:var(--surface);border-radius:var(--r-sm)}
.skeleton>span{display:block;padding:var(--s-5)}
.lead-card{padding:var(--s-5);border:var(--stroke) solid var(--border);border-radius:var(--r-md);background:var(--surface);margin-bottom:var(--s-5)}
.lead-card>.section-head{align-items:center}
.compare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s-5);margin:var(--s-5) 0;position:relative}
.compare-grid>.report-card{box-shadow:none}
.match-reveal .compare-grid::after{content:'';position:absolute;inset:50% calc(50% - var(--s-4));height:var(--stroke-strong);background:var(--match);transform-origin:left;animation:connect var(--d-slow) var(--ease-out) both}
.match-reveal .compare-grid>:first-child{animation:slide-together-left var(--d-slow) var(--ease-out)}
.match-reveal .compare-grid>:last-child{animation:slide-together-right var(--d-slow) var(--ease-out)}
meter{accent-color:var(--match);height:var(--s-2);width:var(--s-9);margin-inline:var(--s-2)}
.lead-meter{display:flex;align-items:center;gap:var(--s-3)}
.signal-meter{height:var(--s-2);width:var(--s-9);border-radius:var(--r-pill);background:var(--border);overflow:hidden}
.signal-meter::after{content:'';display:block;height:100%;width:var(--signal,60%);background:var(--match);border-radius:inherit}
.evidence-list{list-style:none;display:grid;gap:var(--s-3);padding:0;margin:var(--s-5) 0}
.evidence-list li{display:flex;gap:var(--s-3);align-items:flex-start;font-size:var(--text-sm)}
.evidence-list li>.icon{color:var(--found);margin-top:var(--stroke-strong)}
details:not(.account-menu){border-top:var(--stroke) solid var(--border);padding-top:var(--s-4);margin-top:var(--s-5)}
summary{cursor:pointer;min-height:var(--tap);font-size:var(--text-sm);font-weight:var(--weight-semibold);padding-block:var(--s-3)}
details[open]>summary{margin-bottom:var(--s-3)}
.facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s-5)}
.facts dt{font-size:var(--text-xs);color:var(--text-muted);margin-bottom:var(--s-1)}
.facts dd{margin:0;font-size:var(--text-sm);font-weight:var(--weight-medium)}
.returned-state{padding:var(--s-7);border:var(--stroke) solid var(--found);border-radius:var(--r-lg);background:var(--returned-bg)}
.returned-state>.icon{width:var(--s-7);height:var(--s-7);margin-bottom:var(--s-5);color:var(--found)}
.returned-state h2{margin-bottom:var(--s-3)}
.returned-state p:last-child{margin:0}
.code{font-family:var(--font-data);font-size:var(--text-4xl);line-height:var(--line-4xl);letter-spacing:.15em;overflow-wrap:anywhere;padding-block:var(--s-5)}
.code-inputs{display:flex;gap:var(--s-2);margin-block:var(--s-5)}
.code-inputs input{width:100%;min-width:0;text-align:center;padding:var(--s-3) var(--s-1)!important;font-family:var(--font-data)!important;font-size:var(--text-2xl)!important}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes shimmer{to{transform:translateX(100%)}}
@keyframes arrive{from{opacity:0;transform:translateY(var(--s-2))}to{opacity:1;transform:translateY(0)}}
@keyframes connect{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes slide-together-left{from{transform:translateX(calc(var(--s-4)*-1));opacity:0}to{transform:none;opacity:1}}
@keyframes slide-together-right{from{transform:translateX(var(--s-4));opacity:0}to{transform:none;opacity:1}}
@media(max-width:1023px){.report-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:767px){.report-grid{gap:var(--s-4)}.card-body{padding:var(--s-4)}.report-grid .card-body h3{font-size:var(--text-base);line-height:var(--line-base)}.report-card::after{top:var(--s-3);right:var(--s-3);width:var(--s-2);height:var(--s-2)}.report-art .chip{top:var(--s-3);left:var(--s-3);padding-inline:var(--s-2)}.form-grid,.compare-grid{grid-template-columns:1fr}.compare-grid{gap:var(--s-4)}.match-reveal .compare-grid::after{display:none}.toast,#toast{bottom:calc(var(--nav-height) + var(--s-4) + env(safe-area-inset-bottom))}.modal,dialog{width:100%;max-width:100%;max-height:90dvh;margin:auto 0 0;border-radius:var(--r-lg) var(--r-lg) 0 0;border-bottom:0}.modal-content,.modal-body,dialog>form,dialog>.dialog-body{padding:var(--s-5)}.modal-header,.modal-footer{padding:var(--s-5)}.lead-card{padding:var(--s-4)}.card{padding:var(--s-5)}.returned-state{padding:var(--s-6)}.dropzone{padding:var(--s-5)}.empty{min-height:240px;padding:var(--s-6) var(--s-4)}}
@media(max-width:389px){.report-grid{grid-template-columns:1fr}.report-art{aspect-ratio:16/10}.tabs{width:100%}.tabs button,.tabs a{flex:1;padding-inline:var(--s-3)}}
```

## public/index.html

Source SHA-256: `ded72ffcaed8d376a2f2a169ba284ab331a25b740a57b1b08014e089376734c6`

```html
<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self';script-src 'self';script-src-attr 'none';style-src 'self';style-src-attr 'none';img-src 'self' data: blob:;font-src 'self';connect-src 'self';object-src 'none';base-uri 'none';form-action 'self'">
<meta name="theme-color" content="#164d3d"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><title data-copy="shellTitle">CampusFind · A little closer to home</title>
<script src="/theme-init.js"></script><link rel="preload" href="/fonts/instrument-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/components.css"><link rel="stylesheet" href="/pages.css">
<script type="module" src="/js/app.js"></script></head><body>
<a class="skip" href="#content"><span data-copy="shellSkipContent">Skip to content</span></a>
<header class="masthead"><a class="brand" href="#home" aria-label="CampusFind home" data-copy-aria="shellBrandHome"><span class="brand-icon" data-icon="pin"></span><span class="brand-copy"><span data-copy="brand">CampusFind</span><small><span data-copy="shellStrapline">A little closer to home.</span></small></span></a>
<nav class="primary-nav" aria-label="Main navigation" data-copy-aria="shellMainNavigation"><a data-nav="home" href="#home"><span data-copy="shellHome">Home</span></a><a data-nav="reports" href="#reports"><span data-copy="shellReports">Reports</span></a><a data-nav="places" href="#places"><span data-copy="shellPlaces">Places</span></a><a data-nav="matches" href="#matches"><span data-copy="shellMatches">Matches</span></a><a data-nav="recovery" href="#recovery"><span data-copy="shellRecovery">My Recovery</span></a></nav>
<div class="header-actions"><button id="theme" class="icon-button" aria-label="Use dark theme" data-copy-aria="shellUseDarkTheme" aria-pressed="false" data-action="theme"></button><a class="button primary header-report" href="#report"><span data-copy="report">Report an item</span> <span aria-hidden="true">+</span></a><details class="account-menu"><summary id="account-toggle" aria-label="Account menu" data-copy-aria="shellAccountMenu"><span data-icon="user"></span></summary><nav aria-label="Account" data-copy-aria="shellAccount"><a data-nav="profile" href="#profile"><span data-copy="copyProfileSettings">Profile & settings</span></a><a href="#saved"><span data-copy="copySavedSearches">Saved searches</span></a><a data-nav="inbox" href="#inbox"><span data-copy="copyNotifications">Notifications</span> <span id="unread" class="badge"></span></a><a href="#how"><span data-copy="shellHow">How it works</span></a><a id="desk-link" data-nav="desk" href="#desk" hidden><span data-copy="copyDesk">Desk</span></a><button data-action="auth" id="auth-btn"><span data-copy="signIn">Sign in</span></button></nav></details></div></header>
<main id="content" class="container" tabindex="-1"><div id="screen" class="page" aria-busy="true"><div class="skeleton"><p><span data-copy="loading">Finding our way…</span></p></div></div></main>
<footer class="footer container"><a class="brand" href="#home"><span data-copy="brand">CampusFind</span></a><p><span data-copy="line">Public details. Private proof. Human decisions.</span></p><a href="#how"><span data-copy="shellCare">Made for our campus, with care.</span></a></footer>
<nav class="bottom-nav" aria-label="Mobile navigation" data-copy-aria="shellMobileNavigation"><a data-nav="home" href="#home"><span data-icon="home"></span><span data-copy="shellHome">Home</span></a><a data-nav="reports" href="#reports"><span data-icon="search"></span><span data-copy="shellReports">Reports</span></a><a href="#report" class="report-tab"><span data-icon="plus"></span><span data-copy="shellReport">Report</span></a><a data-nav="matches" href="#matches"><span data-icon="match"></span><span data-copy="shellMatches">Matches</span></a><a data-nav="profile" href="#profile"><span data-icon="user"></span><span data-copy="shellMe">Me</span></a></nav>
<aside id="presenter" class="presenter" aria-label="Presentation controls" data-copy-aria="shellPresentationControls" hidden></aside>
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
<dialog id="modal" class="modal" aria-labelledby="modal-title"></dialog>
</body></html>
```

## public/js/app.js

Source SHA-256: `39a77c756a0e4bf30b3d25e79b233537dbb544340b0187041728d8eb7dbba1a8`

```javascript
// The unified hash router owns the shell and page lifecycle.
// Each page receives the same account and campus report state.
// Async renders use a generation guard to prevent stale navigation.
import { state, $, api, icon, esc, s, btn, refresh, toast } from './core.js';
import * as pages from './pages.js';
import * as wizard from './wizard.js';
import * as places from './places.js';
import * as recovery from './recovery.js';
import * as account from './account.js';
import { installEvents } from './events.js';
import { presenter } from './presenter.js';
import { applyStrings } from './strings.js';
window.beaconIcon = icon;
let disposeVenue;
export async function render() {
    const generation = ++state.generation;
    disposeVenue?.();
    disposeVenue = null;
    let [name, id = ''] = location.hash.slice(1).split('/');
    name = ({ activity: 'recovery', architecture: 'how', 'report-form': 'report', feed: 'reports' })[name] || name || 'home';
    id = decodeURIComponent(id);
    state.view = name;
    state.id = id;
    document.querySelectorAll('[data-nav]').forEach(a => {
        a.classList.toggle('active', a.dataset.nav === name);
        if (a.dataset.nav === name)
            a.setAttribute('aria-current', 'page');
        else
            a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.account-menu').forEach(d => d.open = false);
    $('modal').open && $('modal').close();
    const screen = $('screen');
    screen.setAttribute('aria-busy', 'true');
    screen.innerHTML = `<div class="skeleton" role="status">
<div></div>
<div></div>
<div></div>
<p>${s.loading}</p></div>`;
    try {
        let html;
        if (['report', 'edit'].includes(name) && !state.user) {
            state.returnTo = name + (id ? '/' + id : '');
            html = account.auth();
        }
        else
            switch (name) {
                case 'home':
                    html = pages.home();
                    break;
                case 'reports':
                    html = pages.reports();
                    break;
                case 'detail':
                    html = await pages.detail(id);
                    break;
                case 'places':
                    html = places.places();
                    break;
                case 'place':
                    html = await places.place(id);
                    break;
                case 'explorer':
                    html = await places.explorer(id);
                    break;
                case 'report':
                case 'edit':
                    html = await wizard.wizard(name === 'edit' ? id : null, name === 'report' ? id : '');
                    break;
                case 'matches':
                    html = await pages.matches();
                    break;
                case 'recovery':
                    html = await recovery.recovery();
                    break;
                case 'profile':
                    html = await account.profile();
                    break;
                case 'saved':
                    html = await account.saved();
                    break;
                case 'inbox':
                    html = await account.inbox();
                    break;
                case 'desk':
                    html = await account.desk();
                    break;
                case 'signin':
                    html = account.auth();
                    break;
                case 'how':
                    html = account.how();
                    break;
                default: html = account.notFound();
            }
        if (generation !== state.generation)
            return;
        screen.innerHTML = html;
        screen.setAttribute('aria-busy', 'false');
        if (name === 'reports') {
            pages.resetFeed();
            if (state.pendingSearch) {
                const f = $('feed-form');
                for (const key of ['q', 'type', 'category', 'zone', 'sort'])
                    if (f.elements.namedItem(key))
                        f.elements.namedItem(key).value = state.pendingSearch[key] || (['type', 'category', 'zone'].includes(key) ? 'ALL' : key === 'sort' ? 'newest' : '');
                f.querySelectorAll('[data-action=feed-type]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === f.elements.type.value)));
                const expanded = ['category', 'zone'].some(key => f.elements[key].value !== 'ALL') || f.elements.sort.value !== 'newest';
                $('feed-filters').hidden = !expanded;
                f.querySelector('[data-action=filters]').setAttribute('aria-expanded', String(expanded));
                state.pendingSearch = null;
            }
            await pages.filterFeed(false, true);
        }
        if (['report', 'edit'].includes(name) && state.user)
            wizard.mountWizard();
        if (name === 'explorer')
            disposeVenue = await places.mountVenue(id);
        if (name === 'recovery')
            recovery.countdown();
        account.afterRender();
    }
    catch (error) {
        if (generation !== state.generation)
            return;
        screen.innerHTML = `<div class="empty">
<h1>${s.copyWeLostTheThread}</h1>
<p>${esc(error.message)}</p>${btn(s.retry, 'retry', '', 'primary')}</div>`;
        screen.setAttribute('aria-busy', 'false');
    }
    window.scrollTo(0, 0);
    $('content').focus({ preventScroll: true });
}
export function navigate(hash) {
    if (location.hash === '#' + hash)
        return render();
    location.hash = hash;
}
applyStrings();
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
function themeState() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('theme').innerHTML = icon(dark ? 'sun' : 'moon');
    $('theme').setAttribute('aria-label', dark ? s.useLightTheme : s.shellUseDarkTheme);
    $('theme').setAttribute('aria-pressed', String(dark));
}
installEvents({ render, navigate, themeState });
document.addEventListener('click', event => {
    const a = event.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash && a.getAttribute('href') !== '#content') {
        event.preventDefault();
        render();
    }
});
window.addEventListener('hashchange', render);
window.addEventListener('offline', () => toast(s.copyYouReOfflineReconnectToSaveChanges));
setInterval(recovery.countdown, 1000);
await refresh().catch(() => toast(s.copyConnectionIsTakingAMomentPleaseTryAgain));
themeState();
presenter();
await render();
```

## public/js/pages.js

Source SHA-256: `ee790895f012ca715d24fff4c493d292e4bd5d6c0eca689e8d07f3698b25a064`

```javascript
// Public home, searchable feed, report details and personal match comparisons.
// Every report card reads the same campus records, including place views.
// Private claim questions are requested only after the user starts a claim.
import { state, $, api, esc, text, icon, s, btn, link, heading, empty, card, art, chip, date, timeline, gated, modal, toast } from './core.js';
import { photoCredit } from './credits.js';
import { signalMap } from './places.js';
export function home() {
    return `<section class="hero">
<div class="hero-copy">
<p class="eyebrow">
<span class="signal-dot"></span> ${s.copyTheCampusLooksOutForYou}</p>
<h1>${s.copyWhereDidYou}<br>${s.copyLose} <em>${s.copySomething}</em></h1>
<p>${s.copyAFamiliarPlaceASmallDetailSomeoneWhoCares}<br>${s.copyLetSFindAWayBackToWhatS}</p>
<form id="home-search" class="hero-search">
<label class="sr-only" for="home-q">${s.copySearchPlacesAndPublicDetails}</label>${icon('pin')}<input id="home-q" name="q" placeholder="${s.copyStartWithAPlaceOrAnItem}" autocomplete="off">
<button class="icon-button" aria-label="${s.copySearch}">${icon('search')}</button></form>
<div class="toolbar">${btn(s.copyILostSomething + ' ' + icon('arrow'), 'report-lost', '', 'primary')}${btn(s.copyIFoundSomething, 'report-found')}</div>
<p class="small muted" lang="bn">${s.homeBanglaWelcome}</p></div>
<div class="hero-map">
<div class="section-head">
<span class="eyebrow">${s.copyALittleCloserEveryDay}</span>
<span class="chip found">${state.items.filter(r => r.status !== 'RETURNED').length} ${s.copyOpenReports}</span></div>${signalMap(true)}<div class="map-note">${icon('shield', 16)} ${s.copyPublicLeadsPrivateOwnershipChecks}</div></div></section>
<section>
<div class="section-head">
<div>
<p class="eyebrow">${s.copyTheCampusNoticeboard}</p>
<h2>${s.copySomeoneMightBeLookingForThis}</h2></div>${link(s.copyAllReports + ' ' + icon('arrow'), 'reports', 'ghost')}</div>
<div class="report-grid">${state.items.slice(0, 4).map(card).join('') || empty(s.copyRoomForYourFirstReport, s.copyAFewPublicDetailsCouldHelpSomeoneFindTheir, link(s.report, 'report', 'primary'))}</div></section>
<section class="how-section">
<div>
<p class="eyebrow">${s.copyALittleHelpGoesALongWay}</p>
<h2>${s.copyHowALeadBecomes}<br>${s.copyARecovery}</h2>
<p class="muted">${s.copyTechnologyFindsAConnection}<br>${s.copyPeopleMakeTheDecision}</p>${link(s.shellHow, 'how', 'ghost')}</div>
<ol class="recovery-steps">${[['01', s.copyLeaveASignalText, s.copyShareWhatWhereAndWhenKeepIdentifyingDetailsPrivate], ['02', s.copyFindAFamiliarDetail, s.copyComparePossibleMatchesOneSmallClueAtATime], ['03', s.copyMakeSureItSYours, s.copyAnswerAPrivateQuestionAPersonChecksTheProof], ['04', s.copyBringItHomeText, s.copyMeetSafelyShareYourPickupCodeAndMarkIt]].map(([n, t, c]) => `<li>
<span class="step-number">${n}</span>
<h3>${t}</h3>
<p>${c}</p></li>`).join('')}</ol></section>
<section>
<div class="section-head">
<div>
<p class="eyebrow">${s.copySmallActsRealConnections}</p>
<h2>${s.copyACampusThatCares}</h2></div>${link(s.copyExplorePlaces, 'places', 'ghost')}</div>
<div class="activity-list">${state.items.slice(0, 3).map(r => `<a class="activity-row" href="#detail/${encodeURIComponent(r.id)}">${chip(r)}<strong>${text(r.title)}</strong>
<span>${esc(r.zone || s.copyCampusCommunity)}</span>
<time>${date(r.createdAt)}</time>${icon('arrow')}</a>`).join('') || `<p class="muted">${s.copyYourCommunitySUpdatesWillAppearHere}</p>`}</div></section>`;
}
export function reports() {
    return heading(s.copyTheCampusNoticeboard, s.copySmallDetailsNewPossibilities, s.copySearchInEnglishবলOrBanglishKeepAn) + `<form id="feed-form">
<div class="toolbar feed-search">
<label class="sr-only" for="feed-q">${s.copySearchReports}</label>
<input id="feed-q" name="q" type="search" placeholder="${s.copyAGreyBagKeysAFamiliarDetail}">
<button class="button primary">${icon('search')} ${s.copySearch}</button>${btn(s.copyFilters + ' ' + icon('filter'), 'filters')}</div>
<div class="tabs" aria-label="${s.copyReportType}">${['ALL', 'LOST', 'FOUND'].map((t, i) => `<button type="button" data-action="feed-type" data-id="${t}" aria-pressed="${!i}">${t === 'ALL' ? s.copyAllReports : t === 'LOST' ? s.lost : s.found}</button>`).join('')}</div>
<input type="hidden" name="type" value="ALL">
<div id="feed-filters" class="form-grid filter-panel" hidden>
<label>${s.copyCategory}<select name="category">
<option value="ALL">${s.copyAllCategories}</option>${s.categories.map(c => `<option>${c}</option>`).join('')}</select></label>
<label>${s.copyPlace}<select name="zone">
<option value="ALL">${s.copyAllPlaces}</option>${[...new Set([...s.zones, ...state.items.map(r => r.zone)])].filter(Boolean).map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
<label>${s.copyColour}<input name="colour" placeholder="${s.copyAnyColour}"></label>
<label>${s.copySince}<input type="date" name="since"></label>
<label>${s.copySort}<select name="sort">
<option value="newest">${s.copyNewestFirst}</option>
<option value="oldest">${s.copyOldestFirst}</option></select></label></div></form>
<div class="section-head">
<p id="feed-count" class="muted small"></p>${btn(s.copySaveThisSearch, 'save-search', '', 'ghost')}</div>
<div id="feed-results" class="report-grid"></div>
<div class="load-more">${btn(s.copyShowMore, 'more')}</div>`;
}
let limit = 12;
export function resetFeed() {
    limit = 12;
}
export async function filterFeed(more = false, initial = false) {
    if (more)
        limit += 12;
    const f = $('feed-form');
    if (!f)
        return;
    const data = Object.fromEntries(new FormData(f)), params = new URLSearchParams(data);
    const unfiltered = !data.q && !data.colour && !data.since && data.sort === 'newest' && ['type', 'category', 'zone'].every(key => data[key] === 'ALL');
    const result = initial && unfiltered ? { items: state.items } : await api('/api/items?' + params);
    if (!f.isConnected)
        return;
    const list = result.items.filter(r => (!data.colour || `${r.title} ${r.description}`.toLowerCase().includes(data.colour.toLowerCase())) && (!data.since || (r.occurredAt || r.createdAt) >= Date.parse(data.since + 'T00:00:00+06:00')));
    $('feed-results').innerHTML = list.slice(0, limit).map(card).join('') || empty(s.copyNoFamiliarDetailsYet, s.copyTryABroaderSearchOrLeaveAReportSo, link(s.report, 'report', 'primary'));
    $('feed-count').textContent = `${list.length} ${list.length === 1 ? s.copyReport : s.copyReports} ${s.copyPublicDetailsOnly}`;
    document.querySelector('[data-action=more]').hidden = list.length <= limit;
}
export async function detail(id) {
    const [{ item: r }, { sightings }] = await Promise.all([api('/api/items/' + encodeURIComponent(id)), api('/api/ui/items/' + encodeURIComponent(id) + '/sightings')]);
    state.detail = r;
    return heading(s.copyASmallSignal, text(r.title)) + `<div class="detail-layout">
<figure class="detail-media">
<div class="detail-art report-art">${art(r, true)}</div>${photoCredit(r.id) ? `<p class="photo-credit">${photoCredit(r.id)}</p>` : ""}</figure>
<section class="card detail-facts">${chip(r)}<h2>${text(r.title)}</h2>
<p>${text(r.description)}</p>
<dl>
<dt>${s.copyPlace}</dt>
<dd>${esc(r.zone || s.copyCampusCommunity)}</dd>
<dt>${s.copyWhen}</dt>
<dd>${date(r.occurredAt || r.createdAt)}</dd>
<dt>${s.copyCategory}</dt>
<dd>${esc(r.category || s.copyOther)}</dd>
<dt>${s.copySafeKeeping}</dt>
<dd>${r.custody === 'DESK' ? s.copyHeldAtTheDesk : s.copyHeldByFinder}</dd></dl>
<div class="toolbar">${r.type === 'FOUND' && r.status === 'OPEN' && r.userId !== state.user?.id ? btn(s.copyThisMightBeMine, 'claim', r.id, 'primary') : ''}${r.type === 'LOST' && r.status === 'OPEN' ? btn(s.copyAddASighting, 'sighting', r.id) : ''}${state.user ? btn(s.copyWatchThisReport, 'watch', r.id) : btn(s.copySignInForUpdates, 'auth')}${r.canEdit ? link(s.copyEditReport, 'edit/' + encodeURIComponent(id), 'ghost') : ''}${r.userId === state.user?.id && r.status === 'OPEN' ? btn(s.copyWithdrawReport, 'withdraw', r.id, 'ghost') : ''}</div>
<p class="privacy-note">${icon('shield')} ${s.copyOwnershipProofIsAlwaysSharedPrivately}</p></section></div>
<section>
<h2>${s.copyEveryStepBringsItCloser}</h2>${timeline(r.step)}<p class="muted">${s.statuses[r.status] || s.copyACommunityLead}</p></section><section id="report-sightings"><h2>${s.pages.sightingsTitle}</h2><p class="small muted">${s.pages.sightingsHint}</p>${sightings.map(n => `<article class="card"><p>${text(n.text)}</p><time class="small muted">${date(Number(n.createdAt))}</time></article>`).join('') || `<p class="muted">${s.pages.sightingsEmpty}</p>`}</section>`;
}
export async function matches() {
    if (!state.user)
        return gated();
    const { matches: rows } = await api('/api/items/matches');
    state.matches = rows;
    return heading(s.copyFollowAFamiliarDetail, s.copyALeadNotAPromise, s.copyTheseConnectionsInvolveYourReportsCompareTheDetailsThen) + `<div class="section-head">
<span class="chip match">${rows.length} ${s.copyPossible} ${rows.length === 1 ? s.copyMatch : s.copyMatches}</span>${btn(s.copyCheckForUpdates, 'rescore')}</div>` + (rows.map((m, i) => `<article class="lead-card" data-match-id="${esc(m.id)}">
<div class="section-head">
<div>
<p class="eyebrow">${s.copyConnection} ${i + 1}</p>
<h2>${m.distinctive && m.band === s.strong ? s.strong : s.possible}</h2></div>
<meter min="0" max="101" value="${Math.min(m.score, 99)}" aria-label="${s.copyRelativeSimilarity}">${s.possible}</meter></div>
<div class="compare-grid">${[m.lostReport, m.foundCandidate].map(r => `<div>${card(r)}<p class="small">${text(r.description)}</p></div>`).join('<span class="connection-line" aria-hidden="true"></span>')}</div>
<div class="evidence-list">${['category', 'zone'].map(k => `<p>
<span class="chip">${m.lostReport[k] === m.foundCandidate[k] ? s.copyShared : s.copyDifferent}</span> ${k === 'zone' ? s.copyPlace : s.copyCategory}: ${esc(m.lostReport[k] || s.copyNotShared)} ${m.lostReport[k] !== m.foundCandidate[k] ? ' / ' + esc(m.foundCandidate[k] || s.copyNotShared) : ''}</p>`).join('')}${(m.plainReasons || []).map(r => `<p>${icon('check', 16)} ${esc(r)}</p>`).join('')}</div>
<details>
<summary>${s.copyHowThisWasRanked}</summary>
<p>${s.rankNote}</p>
<p>${s.copySimilarity} ${Math.min(m.score, 99)}. ${s.copyRankingExplanation}</p></details>
<div class="toolbar">${m.foundCandidate.userId !== state.user.id ? btn(s.copyStartAClaim, 'claim', m.foundCandidate.id, 'primary') : link(s.copyReviewMyRecovery, 'recovery', 'primary')}${btn(s.copyNotMine, 'dismiss', m.id, 'ghost')}</div></article>`).join('') || empty(s.copyNoLeadsJustYet, s.copyWeLlKeepYourReportsConnectedToNewPossibilities));
}
export async function claim(id) {
    if (!state.user) {
        location.hash = 'signin';
        return;
    }
    const [question] = await Promise.all([api('/api/items/' + encodeURIComponent(id) + '/claim-question')]);
    const lost = state.items.filter(r => r.type === 'LOST' && r.userId === state.user.id && r.status !== 'RETURNED');
    modal(s.copyADetailOnlyYouWouldKnow, lost.length ? `<p class="privacy-note">${icon('shield')} ${s.privacy}</p>
<form id="claim-form">
<input type="hidden" name="itemId" value="${esc(id)}">
<label>${s.copyYourLostReport}<select name="lostItemId" required>${lost.map(r => `<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('')}</select></label>
<label>${esc(question.question)}<textarea name="proofText" minlength="3" maxlength="1000" required rows="4" placeholder="${s.copyShareAHiddenMarkOrSomethingInside}"></textarea></label>
<p class="small muted">${s.copyNeverShareYourPasswordFullIDNumberOrBank}</p>
<p class="form-error" role="alert"></p>
<button class="button primary">${s.copySendPrivateProof} ${icon('arrow')}</button></form>` : empty(s.copyFirstTellUsWhatYouLost, s.copyLinkYourOwnLostReportSoBothItemsCan, link(s.copyReportMyLoss, 'report', 'primary')));
}
```

## public/js/wizard.js

Source SHA-256: `a55c135174f18b577c6265b0187e0fc56fdb6998a5e181f496d3a034ca5bb11f`

```javascript
// A single four-step report wizard, with public and possible-match previews.
// Only public draft fields survive refresh; photos and private proof never do.
// Native validation runs per step and the server validates the final submission.
import { state, $, api, esc, icon, illustration, s, btn, heading, card, date, toast, refresh } from './core.js';
let step = 0, previewTimer, previewVersion = 0, photoUrl;
const key = () => `campusfind-draft-${state.user?.id || 'guest'}`;
const field = (label, name, extra = '', type = 'input') => `<label class="field">${label}<${type} name="${name}" ${extra}>${type === 'textarea' ? '</textarea>' : ''}</label>`;
export async function wizard(editId, context = '') {
    let draft = { type: state.reportType, category: 'Backpack', zone: s.copyFarmgateMetroStation };
    try {
        draft = { ...draft, ...JSON.parse(sessionStorage.getItem(key()) || '{}') };
    }
    catch {
    }
    if (!editId && context) {
        const [placeId, zoneId] = context.split('~');
        const place = state.places.find(p => p.id === placeId);
        draft.zone = ({'metro-farmgate': s.zones[0], 'metro-agargaon': s.zones[1], 'diu-library': s.zones[4], diu: s.zones[2]})[placeId] || place?.name || draft.zone;
        if (zoneId) {
            const {zones} = await api('/api/ui/places/' + encodeURIComponent(placeId) + '/zones');
            const zone = zones.find(z => z.id === zoneId);
            if (zone) draft.zone += ' · ' + zone.name;
        }
    }
    if (editId) {
        draft = (await api('/api/items/' + encodeURIComponent(editId))).item;
        state.editId = editId;
    }
    else
        state.editId = null;
    state.draft = draft;
    step = 0;
    return heading(s.copyLeaveALittleSignal, editId ? s.copyAClearerPicture : s.copyLetSHelpItFindItsWayHome, s.copyShareWhatOthersCanRecogniseSaveTheDetailOnly) + `<div class="wizard-layout">
<section>
<ol class="wizard-steps">${[s.copyWhat, s.copyWhereWhen, s.copyPhotos, s.copyPrivateProof].map((t, i) => `<li data-step-label="${i}"${!i ? ' aria-current="step"' : ''}>
<span>${i + 1}</span>${t}</li>`).join('')}</ol>
<form id="report-form" enctype="multipart/form-data">
<fieldset data-step="0">
<legend>${s.copyFirstTheFamiliarDetails}</legend>
<div class="form-grid">
<label>${s.copyWhatHappened}<select name="type">
<option value="LOST">${s.copyILostSomething}</option>
<option value="FOUND">${s.copyIFoundSomething}</option></select></label>
<label>${s.copyCategory}<select name="category">${s.categories.map(c => `<option>${c}</option>`).join('')}</select></label></div>${field(s.copyGiveItAShortTitle, 'title', `required minlength="2" maxlength="160" placeholder="${s.copyLightGreyCanvasBackpack}"`)}${field(s.copyPublicDescription, 'description', `required maxlength="1000" rows="4" placeholder="${s.copyColourMaterialShapeKeepHiddenMarksPrivate}"`, 'textarea')}</fieldset>
<fieldset data-step="1" hidden>
<legend>${s.copyAPlaceToStartLooking}</legend>
<label>${s.copyPlace}<select name="zone">${[...new Set([...s.zones, draft.zone])].filter(Boolean).map(z => `<option>${esc(z)}</option>`).join('')}</select></label>${field(s.copyWhereExactlyPrivate, 'locationDetail', `maxlength="200" placeholder="${s.copyNearTheTicketCounterOrARoomNumber}"`)}${field(s.copyWhenDidItHappenDhakaTime, 'occurredAt', 'type="datetime-local" required')}<p id="formatted-date" class="small muted"></p></fieldset>
<fieldset data-step="2" hidden>
<legend>${s.copyAPictureCanHelp}</legend>
<p>${s.copyForAFoundItemAddAPhotoSoThe}</p>
<label class="dropzone" for="report-photo">${icon('camera', 24)}<strong>${s.copyChooseAPhotoOrUseYourCamera}</strong>
<span>${s.photoFormats}</span>
<input id="report-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"></label>
<div id="photo-preview"></div>${btn(s.copyRemovePhoto, 'remove-photo', '', 'ghost')}<label class="privacy-switch">
<input name="sensitive" type="checkbox" checked>
<span>
<strong>${s.copyProtectSensitiveInformation}</strong>
<small>${s.copyBlurThePublicPhotoOfCardsIDsAndWallets}</small></span></label></fieldset>
<fieldset data-step="3" hidden>
<legend>${s.copyTheDetailThatProvesIt}</legend>
<div class="banner">${icon('shield')} ${s.copyNeverShownOnYourPublicReport}</div>${field(s.copyPrivateIdentifyingDetail, 'privateVerificationDetail', `required minlength="3" maxlength="1000" rows="4" placeholder="${s.copyAConcealedMarkANoteInsideAUniqueRepair}"`, 'textarea')}<span id="proof-count" class="small muted">0 / 1000</span>
<p class="small">
<strong>${s.copyGood}</strong> ${s.copyAHiddenMarkOrTheWordsInsideANotebook}<br>
<strong>${s.copyAvoid}</strong> ${s.copyItSBlackPasswordsOrAFullIDNumber}</p>${field(s.copyAQuestionForTheOwnerForFoundItems, 'verifyPrompt', `maxlength="300" placeholder="${s.copyWhatIsTuckedInTheInsidePocket}"`)}<label>${s.copySafeKeeping}<select name="custody">
<option value="FINDER">${s.copyHeldByFinder}</option>
<option value="DESK">${s.copyHeldAtTheDesk}</option></select></label></fieldset>
<p class="form-error" role="alert"></p>
<div class="toolbar wizard-actions">${btn(s.copyBack, 'wizard-back')}${btn(s.copyContinue + ' ' + icon('arrow'), 'wizard-next', '', 'primary')}<button class="button primary" id="publish-report" hidden>${editId ? s.copySaveChanges : s.copyPublishReport} ${icon('arrow')}</button></div></form></section>
<aside class="wizard-preview">
<p class="eyebrow">${s.copyYourPublicCard}</p>
<div id="public-preview"></div>
<p class="privacy-note">${icon('shield', 16)} ${s.copyYourPrivateProofStaysPrivate}</p>
<div class="card">
<p class="eyebrow">${s.copyAFirstLook}</p>
<h3>${s.copyPossibleMatches}</h3>
<div id="match-preview">
<p class="muted small">${s.copyAddATitleAndDescriptionToLookForFamiliar}</p></div></div>
<p class="small muted">${s.copyYourPublicDraftIsSavedOnThisDevicePhotos}</p></aside></div>`;
}
export function mountWizard() {
    const f = $('report-form');
    for (const [k, v] of Object.entries(state.draft)) {
        const el = f.elements.namedItem(k);
        if (el && el.type !== 'file' && v != null)
            el.value = k === 'occurredAt' && typeof v === 'number' && v ? new Date(v + 21600000).toISOString().slice(0, 16) : v;
    }
    if (!f.elements.occurredAt.value)
        f.elements.occurredAt.value = new Date(Date.now() + 21600000).toISOString().slice(0, 16);
    f.addEventListener('input', update);
    f.addEventListener('change', update);
    setStep(0, false);
    update();
}
export function setStep(next, validate = true) {
    const f = $('report-form');
    if (validate) {
        const fields = [...f.querySelectorAll(`[data-step="${step}"] input,[data-step="${step}"] textarea,[data-step="${step}"] select`)];
        if (step === 2 && f.elements.type.value === 'FOUND' && !state.editId && !f.elements.photo.files.length) {
            f.querySelector('.form-error').textContent = s.copyAddAPhotoOfTheFoundItemBeforeContinuing;
            return;
        }
        if (step === 2 && f.elements.photo.files[0]?.size > 4 * 1024 * 1024) {
            f.querySelector('.form-error').textContent = s.wizard.photoTooLarge;
            return;
        }
        for (const el of fields)
            if (!el.reportValidity())
                return;
    }
    step = Math.max(0, Math.min(3, next));
    f.querySelector('.form-error').textContent = '';
    document.querySelectorAll('[data-step]').forEach(el => el.hidden = Number(el.dataset.step) !== step);
    document.querySelectorAll('[data-step-label]').forEach(el => {
        el.removeAttribute('aria-current');
        if (Number(el.dataset.stepLabel) === step)
            el.setAttribute('aria-current', 'step');
    });
    document.querySelector('[data-action=wizard-back]').hidden = step === 0;
    document.querySelector('[data-action=wizard-next]').hidden = step === 3;
    $('publish-report').hidden = step !== 3;
}
export function advance(delta) {
    setStep(step + delta, delta > 0);
}
export function removePhoto() {
    $('report-photo').value = '';
    update();
}
function update() {
    const f = $('report-form');
    if (!f)
        return;
    const d = Object.fromEntries(new FormData(f));
    const safe = {};
    for (const k of ['title', 'description', 'type', 'category', 'zone', 'occurredAt'])
        safe[k] = d[k];
    sessionStorage.setItem(key(), JSON.stringify(safe));
    $('proof-count').textContent = `${String(d.privateVerificationDetail || '').length} / 1000`;
    $('formatted-date').textContent = d.occurredAt ? date(Date.parse(d.occurredAt + '+06:00')) : '';
    const file = f.elements.photo.files[0];
    if (photoUrl)
        URL.revokeObjectURL(photoUrl);
    photoUrl = file ? URL.createObjectURL(file) : null;
    $('public-preview').innerHTML = card({ title: d.title || s.copyYourItemInAFewWords, description: d.description, type: d.type, category: d.category, zone: d.zone, createdAt: Date.now(), id: 'preview', publicImageUrl: photoUrl });
    $('public-preview').querySelectorAll('a').forEach(a => {
        a.removeAttribute('href');
        a.removeAttribute('aria-label');
    });
    $('photo-preview').innerHTML = photoUrl ? `<img src="${photoUrl}" alt="${s.copySelectedPhoto}" width="640" height="480">` : '';
    clearTimeout(previewTimer);
    const version = ++previewVersion;
    previewTimer = setTimeout(async () => {
        if (!d.title || d.title.length < 3)
            return;
        try {
            const result = await api('/api/items/preview-matches', safe);
            if (version !== previewVersion || !$('match-preview'))
                return;
            $('match-preview').innerHTML = result.candidates.length ? result.candidates.map(c => `<p>
<span class="chip match">${s.possible}</span> ${esc(c.title)}</p>`).join('') : `<p class="small muted">${s.copyNoFamiliarDetailsYetNewReportsMayBringA}</p>`;
        }
        catch {
            $('match-preview') && ($('match-preview').textContent = s.copyMatchPreviewIsTakingAMomentYouCanStill);
        }
    }, 450);
}
export async function publish(form) {
    for (const el of form.querySelectorAll('[required]')) {
        if (!el.checkValidity()) {
            setStep(Number(el.closest('[data-step]').dataset.step), false);
            el.reportValidity();
            return;
        }
    }
    if (form.elements.photo.files[0]?.size > 4 * 1024 * 1024) {
        setStep(2, false);
        form.querySelector('.form-error').textContent = s.wizard.photoTooLarge;
        return;
    }
    const body = new FormData(form);
    if (!form.elements.photo.files[0]?.size)
        body.delete('photo');
    body.set('sensitive', String(form.elements.sensitive.checked));
    const id = state.editId;
    const result = await api('/api/items' + (id ? '/' + encodeURIComponent(id) : ''), body, id ? 'PATCH' : 'POST');
    sessionStorage.removeItem(key());
    await refresh();
    toast(id ? s.copyYourReportIsUpdated : s.copyYourSignalIsOutThereWeLlHelpYou);
    location.hash = 'detail/' + encodeURIComponent(result.item.id);
}
```
