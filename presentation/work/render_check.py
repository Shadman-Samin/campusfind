from pathlib import Path
import os, subprocess, json, re
import fitz
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation

ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'work'
PDF=ROOT/'CampusFind_Final_Presentation.pdf'
PPTX=ROOT/'CampusFind_Final_Presentation.pptx'
render=ROOT/'rendered';render.mkdir(exist_ok=True)
env=os.environ.copy()
(WORK/'temp').mkdir(exist_ok=True)
env['TEMP']=env['TMP']=str(WORK/'temp')
cmd=[r'E:\LibreOffice\App\libreoffice\program\soffice.com','--headless',f'-env:UserInstallation={(WORK/"lo_profile").as_uri()}','--convert-to','pdf','--outdir',str(ROOT),str(PPTX)]
r=subprocess.run(cmd,env=env,capture_output=True,text=True,timeout=180)
(WORK/'render.log').write_text(r.stdout+'\n'+r.stderr,encoding='utf-8')
assert r.returncode==0 and PDF.exists(),r.stdout+r.stderr
doc=fitz.open(PDF)
assert len(doc)==10
page_text=[]
for i,p in enumerate(doc,1):
    p.get_pixmap(matrix=fitz.Matrix(1.666667,1.666667)).save(render/f'{i:02d}.png')
    page_text.append(dict(slide=i,text=p.get_text(),spans=[dict(text=s['text'],size=round(s['size'],2),bbox=s['bbox']) for b in p.get_text('dict')['blocks'] if 'lines'in b for l in b['lines'] for s in l['spans']]))
(WORK/'pdf_text.json').write_text(json.dumps(page_text,ensure_ascii=False,indent=2),encoding='utf-8')
thumb=Image.new('RGB',(1600,5*472),(225,233,230))
draw=ImageDraw.Draw(thumb)
for i in range(10):
    im=Image.open(render/f'{i+1:02d}.png');im.thumbnail((780,439),Image.Resampling.LANCZOS)
    x=10+(i%2)*800;y=26+(i//2)*472
    thumb.paste(im,(x,y));draw.text((x,y-19),f'{i+1:02d}',fill=(18,38,43))
thumb.save(render/'contact_sheet.png')

prs=Presentation(PPTX)
checks=dict(slides=len(prs.slides),notes=[],font_exceptions=[],out_of_bounds=[],placeholders=[],screenshots=0,contribution_cards=[])
for i,s in enumerate(prs.slides,1):
    checks['notes'].append(dict(slide=i,present=s.has_notes_slide,characters=len(s.notes_slide.notes_text_frame.text)))
    for sh in s.shapes:
        if sh.left<0 or sh.top<0 or sh.left+sh.width>prs.slide_width+10 or sh.top+sh.height>prs.slide_height+10: checks['out_of_bounds'].append([i,sh.name])
        if sh.name.startswith('PLACEHOLDER_')and not sh.name.endswith('_LABEL'):checks['placeholders'].append([i,sh.name])
        if sh.name.startswith('SHOT_')and not sh.name.startswith('SHOT_FRAME'):checks['screenshots']+=1
        if sh.name=='CONTRIBUTION_CARD':checks['contribution_cards'].append([sh.width,sh.height])
        if sh.has_text_frame:
            for p in sh.text_frame.paragraphs:
                for rr in p.runs:
                    if rr.text.strip() and rr.font.size and rr.font.size.pt<14:checks['font_exceptions'].append([i,sh.name,rr.text,rr.font.size.pt])
checks['all_slide_titles']=[next(sh.text for sh in s.shapes if sh.name=='TITLE')for s in prs.slides]
# Slide 1's on-slide title is the product name; the deck identity is still Slide 1 / Title Slide.
assert checks['all_slide_titles'][0]=='CampusFind'
assert checks['all_slide_titles'][1:]==['Problem Statement & Objectives','Requirements & Scope','System Architecture','System Design','Implementation','System Demonstration','Testing & Results','Conclusion & Future Work','Individual Contributions']
checks['native_tables']=sum(sh.has_table for s in prs.slides for sh in s.shapes)
checks['pdf_pages']=len(doc)
assert not checks['out_of_bounds']and not checks['font_exceptions']
assert len(checks['placeholders'])==5 and len(set(tuple(c)for c in checks['contribution_cards']))==1
(WORK/'qa_machine.json').write_text(json.dumps(checks,indent=2),encoding='utf-8')
print(json.dumps(dict(pdf=str(PDF),pages=len(doc),bytes=PDF.stat().st_size,rendered=str(render),checks=str(WORK/'qa_machine.json')),indent=2))
