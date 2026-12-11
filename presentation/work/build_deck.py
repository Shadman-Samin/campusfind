from pathlib import Path
import json
from PIL import Image
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.enum.text import PP_ALIGN
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.oxml.xmlchemy import OxmlElement

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'work'
OUT = ROOT / 'CampusFind_Final_Presentation.pptx'
W, H = 13.333333, 7.5
C = dict(bg='FBFDFC', paper='EDF2F0', tint='E1E9E6', ink='12262B', muted='4D6166', line='C5D2CD', accent='164D3D', dark='0D1418', night='141E24', white='E9F1EE', quiet='A3B5B8', sage='8FE3B0')
BODY, DISPLAY, MONO = 'Segoe UI', 'Segoe UI Semibold', 'Consolas'
TITLES = ['Title Slide','Problem Statement & Objectives','Requirements & Scope','System Architecture','System Design','Implementation','System Demonstration','Testing & Results','Conclusion & Future Work','Individual Contributions']
prs = Presentation()
prs.slide_width, prs.slide_height = Inches(W), Inches(H)
prs.core_properties.title = 'CampusFind — AI-Based Lost and Found Matching System'
prs.core_properties.subject = 'Capstone Project · Final Presentation · Team 3, Section 44_B2'
prs.core_properties.author = 'Team 3'
prs.core_properties.keywords = 'CampusFind, Daffodil International University, final presentation'
placeholder_rows = []
shot_usage = []


def rgb(c): return RGBColor.from_string(C.get(c, c))


def shape(s, x, y, w, h, fill=None, line=None, name='PANEL', radius=False, dashed=False):
    o = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    o.name = name
    if radius:
        o.adjustments[0] = .08
    if fill:
        o.fill.solid(); o.fill.fore_color.rgb = rgb(fill)
    else:
        o.fill.background()
    if line:
        o.line.color.rgb = rgb(line); o.line.width = Pt(.75)
        if dashed:
            o.line.dash_style = MSO_LINE_DASH_STYLE.DASH
    else:
        o.line.fill.background()
    o._element.spPr.append(OxmlElement('a:effectLst'))
    return o


def tx(s, text, x, y, w, h, size=22, color='ink', bold=False, font=BODY, name='BODY', align=PP_ALIGN.LEFT):
    o = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); o.name = name
    t = o.text_frame; t.clear(); t.word_wrap = True
    t.margin_left = t.margin_right = 0
    t.margin_top = t.margin_bottom = 0
    for i, line in enumerate(text.split('\n')):
        p = t.paragraphs[0] if i == 0 else t.add_paragraph()
        p.text = line; p.alignment = align
        p.space_before = Pt(0); p.space_after = Pt(0); p.line_spacing = 1.05
        for r in p.runs:
            r.font.name = font; r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = rgb(color)
    return o


def line(s, x1, y1, x2, y2, color='line', width=1, dashed=False, name='RULE'):
    o = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2)); o.name = name
    o.line.color.rgb = rgb(color); o.line.width = Pt(width)
    if dashed:
        o.line.dash_style = MSO_LINE_DASH_STYLE.DASH
    return o


def cap(s, text, x, y, w=10, color='muted', font=MONO):
    return tx(s, text, x, y, w, .3, 14, color, font=font, name='CAPTION')


def base(n, dark=False, show_title=True):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid(); s.background.fill.fore_color.rgb = rgb('dark' if dark else 'bg')
    fg = 'white' if dark else 'ink'; muted = 'quiet' if dark else 'muted'
    shape(s, 0, 0, W, .43, 'night' if dark else 'paper', name='TICKET_STUB')
    cap(s, f'No. {n:02d} / 10', .55, .09, 2, muted)
    tx(s, 'CAMPUSFIND / ' + TITLES[n-1].upper(), 5.0, .1, 7.78, .25, 14, muted, font=MONO, name='SECTION', align=PP_ALIGN.RIGHT)
    line(s, .55, .45, 12.78, .45, 'muted' if dark else 'line', .7, True, 'PERFORATION')
    if show_title:
        tx(s, TITLES[n-1], .55, .67, 12.23, .68, 38, fg, True, DISPLAY, 'TITLE')
    cap(s, 'TEAM 3  /  SECTION 44_B2', .55, 7.12, 6, muted)
    tx(s, 'CAPSTONE PROJECT', 9.35, 7.12, 3.43, .25, 14, muted, font=MONO, name='FOOTER', align=PP_ALIGN.RIGHT)
    return s


def label(s, text, x, y, w=5, dark=False):
    cap(s, text.upper(), x, y, w, 'sage' if dark else 'accent')


def pill(s, text, x, y, w, dark=False):
    shape(s, x, y, w, .58, 'night' if dark else 'paper', name='REQUIREMENT_TAG', radius=True)
    tx(s, text, x + .15, y + .1, w - .3, .4, 22, 'white' if dark else 'ink')


def bullet(s, text, x, y, w, color='ink'):
    shape(s, x, y + .13, .06, .06, 'accent' if color == 'ink' else 'sage', name='BULLET')
    tx(s, text, x + .23, y, w - .23, .7, 22, color)


def placeholder(s, label_, x, y, w, h, key):
    pw, ph = round(w * 144), round(h * 144)
    name = f'PLACEHOLDER_{key}_{pw}x{ph}'
    o = shape(s, x, y, w, h, 'tint', 'line', name, False, True)
    tx(s, label_ + '\ninsert here', x + .22, y + h / 2 - .66, w - .44, 1.32, 22, 'muted', name=name + '_LABEL', align=PP_ALIGN.CENTER)
    placeholder_rows.append(dict(slide=len(prs.slides), shape=name, inches=[w, h], pixels=[pw, ph], ratio=round(w / h, 5)))


def shot(s, key, x, y, w, h, caption='', dark=False):
    m = json.loads((WORK / 'shot_map.json').read_text(encoding='utf-8-sig'))
    p = ROOT / m[key]
    if not p.exists():
        raise FileNotFoundError(f'Missing verified screenshot {key}: {p}')
    im = Image.open(p).convert('RGB')
    ratio = min(w / im.width, h / im.height)
    iw, ih = im.width * ratio, im.height * ratio
    ix, iy = x + (w - iw) / 2, y + (h - ih) / 2
    im.thumbnail((round(iw * 200), round(ih * 200)), Image.Resampling.LANCZOS)
    path = WORK / 'compressed' / f'{key}.png'; path.parent.mkdir(exist_ok=True)
    im.save(path, optimize=True)
    frame = shape(s, ix - .025, iy - .025, iw + .05, ih + .05, 'night' if dark else 'paper', 'line', f'SHOT_FRAME_{key}', True)
    effect = OxmlElement('a:effectLst'); shadow = OxmlElement('a:outerShdw')
    for k, v in dict(blurRad='50000', dist='16000', dir='5400000', algn='ctr', rotWithShape='0').items():
        shadow.set(k, v)
    col = OxmlElement('a:srgbClr'); col.set('val', '000000'); a = OxmlElement('a:alpha'); a.set('val', '12000'); col.append(a); shadow.append(col); effect.append(shadow)
    for old in list(frame._element.spPr):
        if old.tag.endswith('effectLst'):
            frame._element.spPr.remove(old)
    frame._element.spPr.append(effect)
    pic = s.shapes.add_picture(str(path), Inches(ix), Inches(iy), width=Inches(iw), height=Inches(ih)); pic.name = f'SHOT_{key}'
    geom = pic._element.spPr.find('{http://schemas.openxmlformats.org/drawingml/2006/main}prstGeom')
    if geom is not None:
        geom.set('prst', 'roundRect')
        for old in list(geom):
            geom.remove(old)
        av = OxmlElement('a:avLst'); gd = OxmlElement('a:gd'); gd.set('name', 'adj'); gd.set('fmla', 'val 8000'); av.append(gd); geom.append(av)
    if caption:
        tx(s, caption, x, y + h + .1, w, .47, 14, 'quiet' if dark else 'muted', name='SHOT_CAPTION')
    shot_usage.append(dict(slide=len(prs.slides), key=key, file=str(p.relative_to(ROOT)), slot=[x, y, w, h], image=[iw, ih]))
    return pic


def table(s, rows, x, y, w, h, widths=None):
    o = s.shapes.add_table(len(rows), len(rows[0]), Inches(x), Inches(y), Inches(w), Inches(h)); o.name = 'EVIDENCE_TABLE'
    t = o.table
    if widths:
        for c, wi in zip(t.columns, widths):
            c.width = Inches(wi)
    for i, row in enumerate(rows):
        for j, v in enumerate(row):
            c = t.cell(i, j); c.text = str(v)
            c.margin_left = c.margin_right = Inches(.14); c.margin_top = Inches(.05); c.margin_bottom = Inches(.04)
            c.fill.solid(); c.fill.fore_color.rgb = rgb('accent' if i == 0 else ('paper' if i % 2 else 'bg'))
            for p in c.text_frame.paragraphs:
                p.space_after = Pt(0); p.line_spacing = 1.0
                for r in p.runs:
                    r.font.name = BODY; r.font.size = Pt(21); r.font.bold = (i == 0); r.font.color.rgb = rgb('white' if i == 0 else 'ink')
    return o


# 1 — Product and team, real full-view home screen.
s = base(1, True, show_title=False)
cap(s, 'CAPSTONE PROJECT · FINAL PRESENTATION', .58, 1.42, 7, 'sage')
tx(s, 'CampusFind', .55, 1.82, 7.0, .83, 54, 'white', True, DISPLAY, 'TITLE')
tx(s, 'AI-Based Lost and Found\nMatching System', .58, 2.77, 6.4, 1.02, 28, 'white')
tx(s, 'Team 3 · Section 44_B2', .58, 3.9, 6, .4, 22, 'white')
o = s.shapes.add_table(3, 2, Inches(.52), Inches(4.38), Inches(6.51), Inches(1.38)); o.name = 'TEAM_MEMBERS'
o.table.columns[0].width = Inches(4.0); o.table.columns[1].width = Inches(2.51)
for i, row in enumerate([('Shadman Samin', '251-35-536'), ('Nusrat Jahan Neha', '251-35-418'), ('Jannatul Ferdous Mim', '251-35-079')]):
    for j, v in enumerate(row):
        c = o.table.cell(i, j); c.text = v
        c.margin_left = c.margin_right = Inches(.06); c.margin_top = Inches(.05); c.margin_bottom = 0
        c.fill.solid(); c.fill.fore_color.rgb = rgb('dark')
        for p in c.text_frame.paragraphs:
            for r in p.runs:
                r.font.name = BODY if j == 0 else MONO; r.font.size = Pt(21); r.font.color.rgb = rgb('white' if j == 0 else 'sage')
        tcPr = c._tc.get_or_add_tcPr()
        for edge in ['lnL', 'lnR', 'lnT', 'lnB']:
            e = OxmlElement('a:' + edge); e.append(OxmlElement('a:noFill')); tcPr.append(e)
tx(s, 'Daffodil International University', .58, 5.98, 7.1, .35, 22, 'white')
tx(s, 'Department of Software Engineering', .58, 6.38, 7.1, .35, 22, 'white')
shot(s, 'hero', 7.62, 1.5, 5.12, 2.88, '', True)
cap(s, 'Place-first home: start with a familiar place.', 7.66, 4.47, 5.1, 'quiet')
line(s, 7.75, 5.28, 12.5, 5.28, 'sage', 1.6, name='TITLE_THREAD')
label(s, 'LOST', 7.75, 5.02, 2, True)
tx(s, 'FOUND', 10.8, 5.02, 1.7, .3, 14, 'sage', font=MONO, align=PP_ALIGN.RIGHT)
tx(s, 'PUBLIC DETAILS.\nPRIVATE PROOF.\nHUMAN DECISIONS.', 7.75, 5.62, 3.4, .95, 18, 'quiet', font=MONO, name='TAGLINE')
cap(s, 'PRIVATE', 11.04, 5.75, 1.65, 'sage')
tx(s, '• • • • • •', 11.04, 6.15, 1.68, .35, 18, 'white', font=MONO, name='MASKED_CODE_ACCENT')

# 2 — Distinct problem and objectives.
s = base(2)
label(s, 'The recovery gap', .58, 1.62)
tx(s, 'Finding a lead\nis only the start.', .58, 2.04, 4.65, 1.23, 34, 'accent', True, DISPLAY)
for y, t in [(3.53, 'Related reports are difficult to compare.'), (4.41, 'English, Bangla and Banglish describe objects differently.'), (5.52, 'Public proof risks privacy; similar items invite false claims.')]:
    bullet(s, t, .61, y, 4.55)
label(s, 'Five project objectives', 5.65, 1.62)
objs = ['Unify place-first reporting and search', 'Rank plausible multilingual leads', 'Explain shared and different details', 'Keep ownership proof private', 'Require human approval and safe pickup']
for i, t in enumerate(objs):
    cap(s, f'{i + 1:02d}', 5.68, 2.13 + i * .88, .5, 'accent')
    tx(s, t, 6.32, 2.07 + i * .88, 6.2, .7, 24)

# 3 — Users, six requirements, quality constraints and boundaries.
s = base(3)
label(s, 'Target users', .58, 1.53, 2)
tx(s, 'Students / report owners     Finders     Campus desk staff', 2.54, 1.51, 10.2, .46, 22)
line(s, .58, 2.11, 12.75, 2.11)
label(s, 'Core functional requirements', .58, 2.32)
reqs = ['Authenticate user accounts', 'Publish and search reports', 'Suggest and explain matches', 'Submit private ownership claims', 'Review and approve ownership', 'Confirm pickup and returned status']
for i, t in enumerate(reqs):
    col = i // 3; row = i % 3
    cap(s, f'{i + 1:02d}', .62 + col * 6.24, 2.83 + row * .55, .48, 'accent')
    tx(s, t, 1.2 + col * 6.24, 2.76 + row * .55, 5.25, .48, 22)
label(s, 'Quality requirements', .58, 4.6)
for x, t in zip([.58, 3.68, 6.78, 9.88], ['Privacy', 'Multilingual', 'Accessibility', 'Deployability']):
    pill(s, t, x, 5.0, 2.88)
shape(s, .58, 5.95, 5.96, .88, 'paper', name='SCOPE_IN', radius=True)
shape(s, 6.78, 5.95, 5.96, .88, 'paper', name='SCOPE_OUT', radius=True)
label(s, 'IN SCOPE', .76, 6.06, 1.5); tx(s, 'Reports → claims → return', 2.25, 6.04, 4.05, .62, 22)
label(s, 'OUT OF SCOPE', 6.96, 6.06, 2); tx(s, 'Image AI / full Bangla UI', 8.97, 6.04, 3.6, .72, 22)

# 4 — Architecture intentionally stays empty.
s = base(4)
placeholder(s, 'System Architecture Diagram:', .58, 1.65, 7.23, 4.75, 'ARCHITECTURE')
label(s, 'Implemented components', 8.18, 1.63, 4.5)
arch = [('Browser', 'Vanilla modules + Three.js'), ('API', 'Hono routes + Zod'), ('Data', 'Drizzle + libSQL/SQLite'), ('Matching', 'Pluggable text providers'), ('Media', 'Private originals / sensitive blur'), ('Deployment', 'Node / Vercel / Docker')]
for i, (h, t) in enumerate(arch):
    tx(s, h, 8.18, 2.08 + i * .7, 4.5, .35, 22, 'accent', True)
    cap(s, t, 8.18, 2.47 + i * .7, 4.5)
cap(s, 'TypeScript  /  Hono  /  Zod  /  Drizzle  /  libSQL  /  Sharp  /  Three.js', .6, 6.68, 12)

# 5 — Four genuinely empty insertion slots.
s = base(5)
slots = [('UML Use Case Diagram:', .58, 1.63, 'USE_CASE'), ('Data Flow Diagram (Level 1):', 4.54, 1.63, 'DFD_L1'), ('ERD:', .58, 4.23, 'ERD'), ('Sequence Diagram (claim-to-return):', 4.54, 4.23, 'SEQUENCE')]
for t, x, y, k in slots:
    placeholder(s, t, x, y, 3.72, 2.33, k)
label(s, 'Design decisions', 8.58, 1.63, 4.1)
decisions = [('Hybrid signals', 'Context supports public text.'), ('One lost + one found', 'One claim links both reports.'), ('Public ≠ private', 'Proof stays outside scoring.'), ('24-hour pickup code', 'Expiry and lockout limit risk.')]
for i, (h, t) in enumerate(decisions):
    tx(s, h, 8.58, 2.05 + i * 1.2, 4.15, .42, 24, 'accent', True)
    tx(s, t, 8.58, 2.53 + i * 1.2, 4.15, .67, 22)

# 6 — Three full-view implementation screens plus real module labels.
s = base(6)
shot(s, 'matches', .6, 1.6, 5.85, 2.72, '')
cap(s, 'pages.js · plain-language match explanation', .62, 4.38, 5.85)
shot(s, 'explorer', 6.88, 1.6, 5.85, 2.72, '')
cap(s, 'places.js · DIU place explorer', 6.9, 4.38, 5.85)
shot(s, 'desk', .6, 4.72, 5.85, 1.95, '')
cap(s, 'account.js · campus desk review', .62, 6.72, 5.85)
label(s, 'Also implemented', 6.88, 4.72, 5.85)
for i, t in enumerate(['auth.ts · accounts and sessions', 'claims.ts · ownership and review', 'media.ts · private originals', 'provider.ts · pluggable embeddings']):
    tx(s, t, 6.9, 5.12 + i * .44, 5.85, .42, 22)

# 7 — Full-view six-step filmstrip; thread sits behind the captures.
s = base(7, True)
cap(s, 'FARMGATE / LIGHT-GREY CANVAS BACKPACK', .6, 1.42, 5.4, 'sage')
cap(s, 'LIVE DEMO · npm ci → npm run demo', 6.1, 1.42, 6.7, 'quiet', MONO)
line(s, .62, 4.17, 12.7, 4.17, 'sage', .8, name='DEMO_THREAD')
film = [('report', '01  REPORT / Lost + found pair'), ('matches', '02  MATCH / Public details'), ('claim', '03  CLAIM / Private proof'),
        ('review', '04  REVIEW / Finder decides'), ('code', '05  CODE / Pickup revealed'), ('returned', '06  RETURN / Both closed')]
for i, (key, label_text) in enumerate(film):
    col = i % 3; row = i // 3
    x = .6 + col * 4.14; y = 2.05 + row * 2.53
    cap(s, label_text, x, y - .3, 3.95, 'sage')
    shot(s, key, x, y, 3.95, 2.05, '', True)
shape(s, .6, 6.72, 12.13, .34, 'night', 'muted', 'LIVE_DEMO', True)
cap(s, '2 minutes live · backup/demo.webm · private values redacted', .78, 6.78, 11.8, 'quiet')

# 8 — Verified measurements, honest failures and compact captions.
ev = json.loads((WORK / 'slide_evidence.json').read_text(encoding='utf-8-sig'))
s = base(8)
table(s, [['Measured check', 'Result', 'Evidence']] + ev['table'], .6, 1.58, 7.72, 4.42, [3.7, 1.45, 2.57])
label(s, 'Offline matching evaluation', 8.7, 1.65, 4.1)
tx(s, ev['metric'], 8.7, 2.15, 4.0, .72, 38, 'accent', True, DISPLAY, name='EVALUATION_METRIC')
tx(s, ev['metric_label'], 8.7, 2.96, 4.0, 1.0, 22)
for i, t in enumerate(ev['findings']):
    bullet(s, t, 8.72, 4.18 + i * .97, 3.98)
cap(s, ev['failure_caption'], .62, 6.05, 12)
cap(s, ev['source_caption'], .62, 6.35, 12)
cap(s, ev.get('browser_slide_note', 'Synthetic evaluation; no field accuracy or campus impact claimed.'), .62, 6.65, 12)

# 9 — Honest finish: delivered, limitations, next.
s = base(9)
cols = [(.62, 'Delivered', ['Place-first, multilingual leads', 'Private review and safe handover', 'One coherent recovery lifecycle']),
        (4.86, 'Current limits', ['Synthetic evaluation only', 'No semantic image matching', 'Illustrated demo item fixtures']),
        (9.1, 'Next priorities', ['Independent bilingual pilot', 'Calibrate unseen / no-match cases', 'Bangla UI and delivery retries'])]
for x, h, items in cols:
    label(s, h, x, 1.68, 3.5)
    for j, t in enumerate(items):
        tx(s, t, x, 2.3 + j * 1.05, 3.55, .91, 24)
line(s, .65, 5.88, 12.58, 5.88, 'accent', 1.6, name='CONCLUSION_THREAD')
tx(s, 'A lead starts the recovery.\nPrivate proof and people complete it.', .65, 6.12, 12, .82, 26, 'accent', True, DISPLAY)

# 10 — Equal proposed work areas, never invented authorship.
s = base(10)
members = [('Shadman Samin', '251-35-536', 'Interface & places', ['App shell and reports', 'Report wizard previews', 'Places and 3D explorer', 'Responsive UI and docs']),
           ('Nusrat Jahan Neha', '251-35-418', 'API & recovery', ['API and authentication', 'Claims and review', 'Pickup and return', 'Schema and docs']),
           ('Jannatul Ferdous Mim', '251-35-079', 'Matching & quality', ['Multilingual matching', 'Embedding providers', 'Media privacy and tests', 'Evaluation and docs'])]
cap(s, 'PROPOSED WORK AREAS — CONFIRM WITH TEAM', .63, 1.5, 12, 'accent')
for i, (name, id_, role, items) in enumerate(members):
    x = .5 + i * 4.16
    shape(s, x, 2.02, 4.02, 4.1, 'paper', 'line', 'CONTRIBUTION_CARD', True)
    tx(s, name, x + .18, 2.24, 3.66, .77, 24, 'ink', True, DISPLAY, name='MEMBER_NAME')
    tx(s, id_, x + .18, 3.08, 3.66, .4, 22, 'muted', font=MONO, name='MEMBER_ID')
    tx(s, role, x + .18, 3.49, 3.66, .44, 22, 'accent', True)
    for j, t in enumerate(items):
        tx(s, '• ' + t, x + .18, 4.03 + j * .5, 3.66, .5, 22, name='CONTRIBUTION_BULLET')
tx(s, 'All members contributed equally across design,\nimplementation and testing.', .65, 6.35, 12, .66, 22, 'accent', True, DISPLAY, name='EQUAL_CONTRIBUTION', align=PP_ALIGN.CENTER)

# Full spoken notes live in the native PowerPoint notes field.
content = json.loads((WORK / 'content.json').read_text(encoding='utf-8-sig'))
for s, data in zip(prs.slides, content['slides']):
    sources = '; '.join(data.get('source_files', []))
    s.notes_slide.notes_text_frame.text = f"{data['speaker']} | {data['seconds']} seconds\n\n{data['notes']}\n\nSources: {sources}"

assert len(prs.slides) == 10
assert sum(x['seconds'] for x in content['slides']) == 560
assert len(placeholder_rows) == 5
for n, s in enumerate(prs.slides, 1):
    expected = 'CampusFind' if n == 1 else TITLES[n - 1]
    assert next(x for x in s.shapes if x.name == 'TITLE').text == expected
    assert len(s.notes_slide.notes_text_frame.text) > 150
    for o in s.shapes:
        assert o.left >= 0 and o.top >= 0 and o.left + o.width <= prs.slide_width + 5 and o.top + o.height <= prs.slide_height + 5, (n, o.name)
prs.save(OUT)
(WORK / 'placeholders.json').write_text(json.dumps(placeholder_rows, indent=2), encoding='utf-8')
(WORK / 'shot_usage.json').write_text(json.dumps(shot_usage, indent=2), encoding='utf-8')
(WORK / 'placeholders.md').write_text('# Empty diagram insertion slots\n\nDimensions at 144 dpi; preserve the stated aspect ratio. All slots contain only a label.\n\n| Slide | Shape name | Inches (w × h) | Pixels (w × h) |\n|---|---|---|---|\n' + '\n'.join(f"| {r['slide']} | {r['shape']} | {r['inches'][0]} × {r['inches'][1]} | {r['pixels'][0]} × {r['pixels'][1]} |" for r in placeholder_rows), encoding='utf-8')
print(json.dumps(dict(pptx=str(OUT), slides=len(prs.slides), placeholders=5, screenshots=len(shot_usage), bytes=OUT.stat().st_size), indent=2))
