from pathlib import Path
import json,ast,re
w=Path(r'E:/campusfind/presentation/work');d=json.loads((w/'content.json').read_text(encoding='utf-8'));e=json.loads((w/'slide_evidence.json').read_text(encoding='utf-8-sig'));tree=ast.parse((w/'build_deck.py').read_text(encoding='utf-8'))
a={}
for n in ast.walk(tree):
 if isinstance(n,ast.Assign):
  for t in n.targets:
   if isinstance(t,ast.Name) and t.id in ['decisions','members']:
    a[t.id]=ast.literal_eval(n.value)
for n in tree.body:
 if isinstance(n,ast.For) and isinstance(n.target,ast.Tuple) and [t.id for t in n.target.elts if isinstance(t,ast.Name)]==['x','y','key','caption']:
  a['screens']=ast.literal_eval(n.iter)
d['slides'][4]['on_slide']['decisions']=a['decisions']
d['slides'][5]['on_slide']['screens']=[{'key':row[2],'caption':row[3]} for row in a['screens']]
d['slides'][9]['on_slide']['cards']=[dict(name=name,id=id_,role=role,bullets=items) for name,id_,role,items in a['members']]
s=d['slides'][7];s['on_slide']={k:e[k] for k in ['table','metric','metric_label','findings','failure_caption','source_caption','browser_slide_note']}
s['notes']='[JFM · 1:10] Fresh verification passed 261 of 263 unit checks; two production showcase provisioning regressions remain. Zones, TypeScript, build, and static contrast checks passed. The local restart-and-handover gate passed separately; it does not cover showcase provisioning. The full 3D browser gate timed out after twenty minutes. A separate Chromium and Firefox subset completed all four desktop/mobile recovery flows and twenty-eight axe scans with no serious or critical violations. However, seven Firefox font-preload warnings failed its strict warning gate, so browser acceptance remains partial. Cached offline ONNX checks passed thirty-seven tests, verifying runtime integration rather than neural accuracy. In lexical evaluation, all thirty positive queries found a relevant top-five lead; twenty ranked it first. Six of ten absent-item queries still received leads. These small synthetic, correlated descriptions do not establish field accuracy.\nTransition: Those limits guide our conclusion and future work.'
s['source_files']=['work/test_evidence.md','work/slide_evidence.json','work/test_logs/01-unit.log','work/test_logs/05-zones.log','work/test_logs/02-check-design.log','work/test_logs/04-production.log','work/test_logs/06-browser-reports.log','work/test_logs/browser-reports-metrics.json','work/test_logs/07-local-offline.log','work/test_logs/matching-lexical.json','docs/phase34-readiness.md']
d['status']='Final content synchronized to builder and terminal measured evidence; full browser timeout and focused warning-gate failure disclosed.'
(w/'content.json').write_text(json.dumps(d,ensure_ascii=False,indent=2),encoding='utf-8')
(w/'slides.md').write_text('# CampusFind final on-slide copy\n\nMirrors work/build_deck.py and final work/slide_evidence.json. Browser acceptance is PARTIAL: the full 3D gate timed out and Firefox font-preload warnings failed the measured subset warning gate.\n\n'+'\n\n'.join(f'## {x["number"]}. {x["title"]}\n\n'+json.dumps(x['on_slide'],ensure_ascii=False,indent=2)+'\n\nSources: '+'; '.join(x['source_files']) for x in d['slides']),encoding='utf-8')
(w/'speaker_notes.md').write_text('# CampusFind full speaker notes\n\n'+'\n\n'.join(f'## {x["number"]}. {x["title"]}\n\n{x["notes"]}' for x in d['slides']),encoding='utf-8')
p=Path(r'E:/campusfind/presentation/QA_PREP.md');t=p.read_text(encoding='utf-8');start=t.index('Current measured boundary:');end=t.index('\n\n1.',start);t=t[:start]+'Current measured boundary: 261/263 unit checks passed, with two production SHOWCASE provisioning failures. Zones 8/8, static design 58/58, TypeScript/build and the separate local restart/handover gate passed. The full 3D browser gate timed out after 20 minutes. A separate Chromium/Firefox desktop/mobile subset completed 4/4 recovery flows and 28 axe scans with zero serious/critical violations, but seven Firefox font-preload warnings failed its strict warning gate. Browser acceptance is PARTIAL. Cached offline ONNX checks passed 37/37; they verify runtime integration, not neural accuracy.'+t[end:];p.write_text(t,encoding='utf-8')
# Keep draft work areas identical to the final on-slide cards while preserving authorship caveat.
text='# Proposed balanced contribution split — team review required\n\nThese are balanced presentation work areas derived from real modules. The repository does not establish historical personal authorship. Confirm the name-to-area assignment with the team before treating it as an actual authorship record. Every card contains four bullets and equal visual weight.\n\n'
for name,id_,role,items in a['members']:
 text+=f'## {name} — {id_}\nRole: {role}\n'+'\n'.join('- '+x for x in items)+'\n\n'
text+='Module sources: public/js/app.js, pages.js, wizard.js, places.js, account.js; public/explorer.js; src/routes/auth.ts, claims.ts; src/db/schema.ts; src/services/pickup-code.ts, media.ts; src/ai/banglish.ts, matcher.ts, provider.ts; tests/; docs/.\n\nRequired shared line: “All members contributed equally across design, implementation and testing.”\nVisible qualifier: “PROPOSED WORK AREAS — CONFIRM WITH TEAM”.\n'
(w/'contribution_split.md').write_text(text,encoding='utf-8')
assert len(d['slides'])==10 and sum(x['seconds'] for x in d['slides'])==560
assert all('Transition:' in x['notes'] for x in d['slides'])
assert all(len(c['bullets'])==4 for c in d['slides'][9]['on_slide']['cards'])
assert len(re.findall(r'^\d+\. \*\*\[',p.read_text(encoding='utf-8'),re.M))==25
print('FINAL notes/copy synced; S8 words incl tags+transition:',len(re.findall(r'\b[\w’]+\b',s['notes'])),'; 10 slides / 560 seconds / 25 QA questions.')
