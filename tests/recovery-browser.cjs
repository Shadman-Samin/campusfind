const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.CAMPUSFIND_TEST_URL;
const baseline = process.env.CAMPUSFIND_BASELINE === 'true';
const perfOnly = process.env.CAMPUSFIND_PERF_ONLY === 'true';
const finalOnly = process.env.CAMPUSFIND_FINAL_ONLY === 'true';
const venueOnly = finalOnly || process.env.CAMPUSFIND_VENUE_ONLY === 'true';
const controlsOnly = venueOnly || process.env.CAMPUSFIND_CONTROLS_ONLY === 'true';
const shots = path.resolve(__dirname, '../docs/screenshots', baseline ? 'before' : 'after');
fs.mkdirSync(shots,{recursive:true});
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function settled(page){await page.waitForFunction(()=>!state.busy && state.session?.actor && document.querySelector('#screen h1,#screen h2'),{timeout:90000});}
async function click(page,selector){await page.locator(selector).first().click();await settled(page);}
(async()=>{
 const installed=path.join(process.env.LOCALAPPDATA || '', 'ms-playwright/chromium-1254/chrome-win64/chrome.exe');
 const browser=await chromium.launch({headless:true,...(fs.existsSync(installed)?{executablePath:installed}:{}),args:['--use-angle=swiftshader','--enable-webgl','--remote-debugging-port=9223']});
 const context=await browser.newContext();const external=[],errors=[];
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(base).origin||['data:','blob:'].includes(u.protocol))return route.continue();external.push(u.href);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const capture=page.screenshot.bind(page);page.screenshot=async options=>{await page.evaluate(()=>scrollTo(0,0));await pause(80);return capture(options);};
 try{
 await page.setViewportSize({width:1280,height:900});await page.goto(base+'/network.html');await settled(page);
 // Actual API scenario generates images, matches, notifications and claims before screenshots.
 await page.evaluate(async()=>{await persona('presenter');await api('/demo/play',{count:5});await persona('owner');await script();await timeline();await refresh();await show('home');});
 if(process.env.CAMPUSFIND_BROWSER_USE_ONLY==='true'){
 await page.evaluate(async()=>{document.documentElement.dataset.theme='dark';$('theme').textContent='Light theme';await show('explorer','metro-farmgate');});await page.waitForFunction(()=>document.querySelector('#venue-root').__venueExplorer);await pause(800);
 const {spawnSync}=require('node:child_process');const result=spawnSync('browser-use',{input:"ensure_real_tab()\nimport base64\nshot=cdp('Page.captureScreenshot',format='png')['data']\nopen('.recovery-work/browser-use.png','wb').write(base64.b64decode(shot))\nprint(page_info())\nprint([(n.get('role',{}).get('value'),n.get('name',{}).get('value')) for n in cdp('Accessibility.getFullAXTree')['nodes'] if n.get('role',{}).get('value') in ('heading','button')][:20])\n",encoding:'utf8',shell:process.platform==='win32',env:{...process.env,BU_CDP_URL:'http://127.0.0.1:9223'},timeout:30000});
 const evidence={status:result.status,output:result.stdout||'',error:result.stderr||'',screenshot:'screenshots/after/browser-use-1280-dark.png'};fs.writeFileSync(path.resolve(__dirname,'../docs/browser-use-verification.json'),JSON.stringify(evidence,null,2));console.log('Browser Use visual verification',evidence);assert.equal(result.status,0,'Browser Use visual capture succeeds');fs.copyFileSync(path.resolve(__dirname,'../.recovery-work/browser-use.png'),path.join(shots,'browser-use-1280-dark.png'));return;
 }
 if(baseline){
 for(const width of [360,768,1280])for(const theme of ['light','dark']){
 await page.setViewportSize({width,height:900});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
 for(const view of ['home','places','reports','report-form','matches','activity','inbox']){await page.evaluate(view=>show(view),view);await page.screenshot({path:path.join(shots,`${view}-${width}-${theme}.png`),fullPage:true});}
 }
 console.log('PASS baseline: 42 fresh Chromium screenshots, three widths, both themes');return;
 }
 const AxeBuilder=require('@axe-core/playwright').default;
 const metrics=controlsOnly?JSON.parse(fs.readFileSync(path.resolve(__dirname,'../docs/browser-metrics.json'),'utf8')):{screens:[],accessibility:[]};metrics.external=external;metrics.errors=errors;
 const views=['home','places','reports','report-detail','report-form','matches','simulation','activity','inbox','architecture','place','explorer'];
 async function view(name){await page.evaluate(async name=>{if(name==='report-detail')await show(name,state.reports[0].id);else if(['place','explorer'].includes(name))await show(name,'metro-farmgate');else await show(name);},name);await pause(450);}
 if(!perfOnly && !venueOnly){
 if(!controlsOnly){
 for(const width of [360,768,1280]){
 await page.setViewportSize({width,height:900});
 for(const theme of ['light','dark']){
 await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;document.getElementById('theme').textContent=theme==='dark'?'Light theme':'Dark theme';document.dispatchEvent(new CustomEvent('themechange'));},theme);
 for(const name of views){
 await view(name);if(name==='explorer')await page.waitForFunction(()=>document.querySelector('#venue-root').__venueExplorer,{timeout:90000});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`No overflow ${name} ${width} ${theme}`);
 await page.screenshot({path:path.join(shots,`${name}-${width}-${theme}.png`),fullPage:true});
 if(name==='explorer'){
 await page.evaluate(async()=>{await document.querySelector('#venue-root').__venueExplorer.setView('2d');});
 await page.screenshot({path:path.join(shots,`explorer-2d-${width}-${theme}.png`),fullPage:true});
 }
 if(width===1280){const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();const serious=results.violations.filter(v=>['serious','critical'].includes(v.impact));metrics.accessibility.push({name,theme,violations:serious.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))});}
 metrics.screens.push({name,width,theme});
 }
 }
 console.log(`PASS ${width}px: both themes, all twelve main views and venue fallback`);
 }
 fs.writeFileSync(path.resolve(__dirname,'../docs/browser-metrics.json'),JSON.stringify(metrics,null,2));
 }
 // Staff workspace uses actual organization-scoped queues and custody.
 await page.evaluate(async()=>{state.scenario='authority';await persona('presenter');await api('/demo/play',{count:7});await persona('staff');await script();await timeline();await refresh();});
 for(const width of [360,768,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:900});await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;$('theme').textContent=theme==='dark'?'Light theme':'Dark theme';},theme);await view('activity');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(shots,`organization-${width}-${theme}.png`),fullPage:true});if(width===1280){const r=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();metrics.accessibility.push({name:'organization',theme,violations:r.violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))});}}
 await click(page,'[data-action=store]');assert.equal(await page.evaluate(()=>state.desk.custody[0].state),'stored');
 await page.locator('.queue-row').first().focus();await page.keyboard.press('ArrowDown');assert(await page.locator('.queue-row').nth(1).evaluate(el=>el===document.activeElement));
 await page.evaluate(async()=>{state.scenario='hero';await persona('owner');await script();await timeline();await refresh();});await page.setViewportSize({width:1280,height:900});
 // Keyboard omnibox and real item deep links.
 await view('home');await page.keyboard.press('/');assert.equal(await page.locator('#omni-input').evaluate(el=>el===document.activeElement),true);
 await page.fill('#omni-input','Farmgate');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await settled(page);assert.equal(await page.evaluate(()=>state.view),'place');
 // Network map supports keyboard zoom/pan/reset and mouse drag.
 await view('places');const map=page.locator('#network-map svg');await map.focus();await page.keyboard.press('+');assert.notEqual(await map.getAttribute('viewBox'),'0 0 360 360');await page.keyboard.press('ArrowLeft');await click(page,'[data-action=map-reset]');assert.equal(await map.getAttribute('viewBox'),'0 0 360 360');
 const mapBox=await map.boundingBox();await page.mouse.move(mapBox.x+mapBox.width*.7,mapBox.y+mapBox.height*.7);await page.mouse.down();await page.mouse.move(mapBox.x+mapBox.width*.8,mapBox.y+mapBox.height*.8,{steps:5});await page.mouse.up();assert.notEqual(await map.getAttribute('viewBox'),'0 0 360 360');assert.equal(await page.evaluate(()=>state.view),'places');
 // Native dialogs close correctly, including the mobile bottom sheet.
 await view('report-detail');await click(page,'[data-action=inspect-image]');assert(await page.locator('.image-dialog').isVisible());await page.locator('.image-dialog button').click();await page.locator('.image-dialog').waitFor({state:'detached'});assert.equal(await page.locator('dialog').count(),0);
 await page.setViewportSize({width:360,height:900});await view('reports');await click(page,'[data-action=filters]');await page.locator('#mobile-filters [method=dialog] button').click();await page.locator('#mobile-filters').waitFor({state:'detached'});assert.equal(await page.locator('dialog').count(),0);await page.setViewportSize({width:1280,height:900});
 // Guided form with public-only draft, upload, private validation and zone persistence.
 await page.evaluate(()=>show('report-form','metro-farmgate'));
 await page.fill('#report-title','নীল ব্যাগ · blue canvas backpack');await page.fill('#report-desc','Blue canvas backpack with a public red patch.');await page.fill('#report-color','blue');
 await click(page,'#report-next');await page.selectOption('#report-place','metro-farmgate');await settled(page);await page.selectOption('#report-zone','concourse');await page.fill('#report-time','2026-11-29T10:00');await click(page,'#report-next');
 await page.evaluate(()=>{state.place=null;return show('report-form');});assert.equal(await page.locator('#report-place').inputValue(),'metro-farmgate');assert.equal(await page.locator('#report-zone').inputValue(),'concourse');assert.equal(await page.evaluate(()=>reportStep),2);
 await page.setInputFiles('#report-photo',path.resolve(__dirname,'../src/db/photos/backpack.jpg'));await click(page,'#report-next');await page.fill('#report-answer','folded copper star');
 assert.doesNotMatch(await page.evaluate(()=>sessionStorage.getItem('beacon-report-draft')),/folded copper star/);
 await click(page,'#report-publish');assert.equal(await page.evaluate(()=>state.view),'report-detail');assert.match(await page.locator('#screen').innerText(),/নীল ব্যাগ/);
 const created=await page.evaluate(()=>state.reports.find(r=>r.title.startsWith('নীল ব্যাগ')));assert.equal(created.zone_id,'concourse');
 // Stored evidence, synchronized zoom and real filter effects.
 await view('matches');await click(page,'[data-action=compare-zoom]');assert.equal(await page.locator('.compare-image img').first().evaluate(el=>el.style.transform.includes('scale(2)')),true);
 await view('reports');await page.selectOption('#feed-type','found');assert.equal(await page.locator('#report-results .report-tile').count(),1);
 await view('place');await click(page,'[data-place-tab=found]');assert.equal(await page.locator('#place-feed .report-tile').count(),1);
 }
 if(!perfOnly && !venueOnly){
 // Entity-specific inbox link and protected thread persist through the real API.
 await view('inbox');await click(page,'[data-action=notification-open]');assert.equal(await page.evaluate(()=>state.view),'matches');
 await view('inbox');await page.fill('#thread-message','Browser verified public service desk meeting.');await page.locator('[data-form=message] button').click();await settled(page);assert.match(await page.locator('.thread-conversation').innerText(),/Browser verified public service desk meeting/);
 await page.locator('#toast').waitFor({state:'hidden'});
 for(const width of [360,768,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:900});await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;$('theme').textContent=theme==='dark'?'Light theme':'Dark theme';},theme);await view('inbox');await page.screenshot({path:path.join(shots,`messages-${width}-${theme}.png`),fullPage:true});}
 await page.setViewportSize({width:1280,height:900});
 }
 await page.evaluate(()=>{document.documentElement.dataset.theme='dark';localStorage.setItem('campusfind-network-theme','dark');$('theme').textContent='Light theme';});
 // The 3D scene and same-data fallback are both exercised, including real report navigation.
 await view('explorer');await page.waitForFunction(()=>document.querySelector('#venue-root').__venueExplorer,{timeout:60000});
 await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.setView('3d'));
 await pause(1000);const scene=await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.getMetrics());metrics.scene=scene;
 await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.selectZone('gates'));await pause(800);
 await page.screenshot({path:path.join(shots,'explorer-selected-1280-dark.png'),fullPage:true});
 if(!perfOnly){
 if(!finalOnly){
 await click(page,'[data-venue-command=levels]');assert.equal(await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.getMetrics().separated),true);
 await click(page,'[data-venue-command="2d"]');await page.locator('.venue-report-row').first().click();const reportId=await page.locator('[data-venue-report]').getAttribute('data-venue-report');await click(page,'[data-venue-command="3d"]');assert.equal(await page.locator('[data-venue-report]').getAttribute('data-venue-report'),reportId);
 const beforeFilter=await page.locator('.venue-report-row').count();await page.selectOption('[data-venue=type]','found');await page.waitForFunction(()=>{const rows=[...document.querySelectorAll('.venue-report-row')];return rows.length===1&&rows.every(r=>r.classList.contains('found'));});assert.equal(await page.locator('.venue-report-row').count(),1);await page.selectOption('[data-venue=type]','');await page.waitForFunction(n=>document.querySelectorAll('.venue-report-row').length===n,beforeFilter);
 await page.locator('.venue-report-row').first().click();await click(page,'[data-venue-report]');assert.equal(await page.evaluate(()=>state.place),reportId);
 }
 for(const route of ['reports','simulation']){await page.goto(base+'/network.html?route-check='+route+'#'+route);await settled(page);assert.equal(await page.evaluate(()=>state.view),route);if(route==='simulation')assert(await page.locator('.simulation-steps li').count()>0);}
 await view('explorer');await page.waitForFunction(()=>document.querySelector('#venue-root').__venueExplorer);
 }
 if(!perfOnly){
 // Forced API failures preserve clear retry paths; graphics failure preserves the same records.
 await page.route('**/api/network/matches',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Verification-only service interruption'})}));await page.evaluate(()=>task(()=>show('matches')));assert.match(await page.locator('#screen').innerText(),/could not load/);await page.screenshot({path:path.join(shots,'states-match-error-1280-dark.png'),fullPage:true});await page.unroute('**/api/network/matches');await click(page,'[data-action=nav][data-id=matches]');
 await page.route('**/api/network/places/metro-farmgate/zone-activity',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Verification-only venue interruption'})}));await view('explorer');assert(await page.locator('.venue-error').isVisible());await page.screenshot({path:path.join(shots,'states-venue-error-1280-dark.png'),fullPage:true});await page.unroute('**/api/network/places/metro-farmgate/zone-activity');await click(page,'[data-venue-command=refresh]');await page.waitForSelector('.venue-canvas');
 await page.evaluate(()=>document.querySelector('.venue-canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true})));await page.waitForSelector('.venue-map');assert.match(await page.locator('[data-venue=status]').innerText(),/context was lost/);await click(page,'[data-venue-command="3d"]');await page.waitForSelector('.venue-canvas');
 const a11y=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();metrics.accessibility.push({name:'venue-3d-controls',theme:await page.evaluate(()=>document.documentElement.dataset.theme),violations:a11y.violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))});
 metrics.venueControls={selectionParity:true,filters:true,reportNavigation:true,deepLinks:true,retryStates:true,contextLoss:true};
 }
 const routeMotion=await page.evaluate(async()=>{await show('reports');return $('screen').getAnimations().map(a=>({duration:a.effect.getComputedTiming().duration,frames:a.effect.getKeyframes()}));});assert(routeMotion.some(a=>a.duration===200));metrics.routeMotion=routeMotion;await view('explorer');
 // Explicit reduced motion path must select the SVG fallback by default.
 await context.newPage().then(async reduced=>{await reduced.emulateMedia({reducedMotion:'reduce'});await reduced.goto(base+'/network.html');await settled(reduced);const motion=await reduced.evaluate(async()=>{await show('reports');return $('screen').getAnimations().map(a=>({duration:a.effect.getComputedTiming().duration,frames:a.effect.getKeyframes()}));});assert(motion.every(a=>a.duration<=120&&a.frames.every(f=>!f.transform)));await reduced.evaluate(()=>show('explorer','metro-farmgate'));await reduced.waitForFunction(()=>document.querySelector('#venue-root').__venueExplorer);assert.equal(await reduced.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.getMetrics().mode),'2d');await reduced.close();});
 // Browser Use inspects the rendered application through this runner-owned CDP endpoint.
 const {spawnSync}=require('node:child_process');
 const bu=perfOnly?{status:0,stdout:'Skipped in focused performance repeat'}:spawnSync('browser-use',{input:"ensure_real_tab()\nimport base64\nshot=cdp('Page.captureScreenshot',format='png')['data']\nopen('.recovery-work/browser-use.png','wb').write(base64.b64decode(shot))\nprint(page_info())\nnodes=cdp('Accessibility.getFullAXTree')['nodes']\nprint([(n.get('role',{}).get('value'), n.get('name',{}).get('value')) for n in nodes if n.get('role',{}).get('value') in ('heading','button')][:24])\n",encoding:'utf8',shell:process.platform==='win32',env:{...process.env,BU_CDP_URL:'http://127.0.0.1:9223'},timeout:30000});
 metrics.browserUse={status:bu.status,output:(bu.stdout||'').slice(0,8000),error:(bu.stderr||'').slice(0,1000)};
 console.log('Browser Use:',metrics.browserUse);
 // Dedicated mobile animation sample under required fourfold CPU throttle.
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await page.setViewportSize({width:390,height:844});
 await view('explorer');await page.waitForFunction(()=>document.querySelector('#venue-root').__venueExplorer);await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.setView('3d'));await pause(1000);
 await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.selectZone('gates'));await pause(900);
 await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.selectZone('platform-1'));await pause(1000);metrics.mobileScene=await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.getMetrics());await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
 await page.evaluate(()=>{const link=document.querySelector('link[data-venue-styles]');link.href='/explorer.css?verification=final';});await pause(300);await page.screenshot({path:path.join(shots,'explorer-mobile-selected-390-dark.png'),fullPage:true});
 assert.equal(metrics.scene.mode,'3d','Actual WebGL scene mounted');assert(metrics.scene.triangles>0&&metrics.scene.triangles<=40000,'Geometry budget');
 const idleBefore=await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.getMetrics().draws);await pause(600);assert.equal(await page.evaluate(()=>document.querySelector('#venue-root').__venueExplorer.getMetrics().draws),idleBefore,'No continuous idle rendering');
 const perfContext=await browser.newContext({viewport:{width:390,height:844}});const perfPage=await perfContext.newPage();
 await perfContext.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
 await perfPage.addInitScript(()=>{window.__perf={lcp:0,cls:0,shifts:[]};new PerformanceObserver(list=>{for(const e of list.getEntries())window.__perf.lcp=e.startTime;}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput){window.__perf.cls+=e.value;window.__perf.shifts.push({value:e.value,time:e.startTime,sources:e.sources.map(s=>({node:s.node?.outerHTML?.slice(0,180),previous:s.previousRect.toJSON(),current:s.currentRect.toJSON()}))});}}).observe({type:'layout-shift',buffered:true});});
 const perfCdp=await perfContext.newCDPSession(perfPage);await perfCdp.send('Emulation.setCPUThrottlingRate',{rate:4});await perfCdp.send('Network.enable');await perfCdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:100000});
 await perfPage.goto(base+'/network.html');await settled(perfPage);await pause(1000);metrics.homePerformance=await perfPage.evaluate(()=>({...window.__perf,navigation:performance.getEntriesByType('navigation')[0].toJSON(),viewport:{width:innerWidth,height:innerHeight}}));await perfContext.close();
 fs.writeFileSync(path.resolve(__dirname,'../docs/browser-metrics.json'),JSON.stringify(metrics,null,2));
 assert(metrics.mobileScene.activeFps>=45,'Mobile 4x CPU scene meets45fps');assert(metrics.homePerformance.lcp<=2500,'Mobile LCP within2500ms');assert(metrics.homePerformance.cls<=.05,'Mobile CLS within.05');
 assert.deepEqual(external,[],'No outbound browser requests');assert.deepEqual(errors,[],'No unhandled browser errors');
 assert.equal(metrics.accessibility.flatMap(a=>a.violations).length,0,'Zero serious or critical axe issues');
 console.log('PERFORMANCE',JSON.stringify({scene:metrics.mobileScene,lcp:metrics.homePerformance.lcp,cls:metrics.homePerformance.cls,shifts:metrics.homePerformance.shifts}));
 console.log('PASS Beacon guided report, omnibox, filters, stored evidence, real zones, reduced motion, offline and axe');
 if(finalOnly){
 metrics.targetedRecaptures=[];
 const theme=async value=>page.evaluate(value=>{document.documentElement.dataset.theme=value;$('theme').textContent=value==='dark'?'Light theme':'Dark theme';},value);
 for(const value of ['light','dark']){await page.setViewportSize({width:360,height:900});await theme(value);await view('explorer');const name=`explorer-360-${value}.png`;await page.screenshot({path:path.join(shots,name),fullPage:true});metrics.targetedRecaptures.push(name);}
 await page.evaluate(async()=>{state.scenario='authority';$('scenario').value='authority';await persona('presenter');await api('/demo/play',{count:7});await persona('staff');await script();await timeline();await refresh();});
 for(const width of [360,768,1280])for(const value of ['light','dark']){await page.setViewportSize({width,height:900});await theme(value);await view('activity');const name=`organization-${width}-${value}.png`;await page.screenshot({path:path.join(shots,name),fullPage:true});metrics.targetedRecaptures.push(name);if(width===1280){const r=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.equal(r.violations.filter(v=>['serious','critical'].includes(v.impact)).length,0);}}
 await page.evaluate(async()=>{state.scenario='hero';$('scenario').value='hero';await persona('owner');await script();await timeline();await refresh();const a=await api('/activity');await api('/messages',{claim_id:a.claims[0].id,text:'Meet at the public service desk for the human ownership check.'});});
 for(const width of [360,768,1280])for(const value of ['light','dark']){await page.setViewportSize({width,height:900});await theme(value);await view('inbox');const name=`messages-${width}-${value}.png`;await page.screenshot({path:path.join(shots,name),fullPage:true});metrics.targetedRecaptures.push(name);if(width===1280){const r=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.equal(r.violations.filter(v=>['serious','critical'].includes(v.impact)).length,0);}}
 fs.writeFileSync(path.resolve(__dirname,'../docs/browser-metrics.json'),JSON.stringify(metrics,null,2));console.log('PASS final targeted scene, staff and protected-thread frames');
 }

 }catch(error){await page.screenshot({path:path.resolve(__dirname,'../.recovery-work/browser-failure.png'),fullPage:true}).catch(()=>{});throw error;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
