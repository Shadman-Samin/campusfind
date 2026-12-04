import { strings as s } from './js/strings.js';
import { Scene, PerspectiveCamera, WebGLRenderer, Color, Vector2, Vector3, Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, BoxGeometry, ConeGeometry, CylinderGeometry, RingGeometry, TubeGeometry, QuadraticBezierCurve3, Raycaster, HemisphereLight, DirectionalLight, DoubleSide, Fog, FogExp2, PCFShadowMap, SRGBColorSpace, ACESFilmicToneMapping } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { buildMetroStation, metroZoneLayout } from './metro-station.js';
import { buildDiuCampus, campusZoneLayout } from './diu-campus.js';
import { buildDmcCampus, dmcZoneLayout } from './dmc-campus.js';
import { buildBashundharaCity, bashundharaZoneLayout } from './bashundhara-city.js';

const radians = degrees => degrees * Math.PI / 180;
const keyOf = item => `${['lost','found'].includes(item.type)?item.type:'sighting'}:${item.id}`;

export function createVenueScene(host, { zones, environment = 'station', placeId = 'metro-farmgate', venueName = s.copyFarmgateMetroStation, reducedMotion, onZone, onItem, onCluster, onMatch, onContextLoss }) {
  const station = environment === 'station';
  const campus = environment === 'campus';
  const medical = placeId === 'hospital';
  const mall = placeId === 'bashundhara';
  const suppliedModel = station || campus || medical || mall;
  const displayZones = next => suppliedModel ? next.map(zone => ({ ...zone, ...(mall ? bashundharaZoneLayout : medical ? dmcZoneLayout : station ? metroZoneLayout : campusZoneLayout)[zone.id] })) : next;
  zones = displayZones(zones);
  const weak = navigator.hardwareConcurrency <= 2 || navigator.deviceMemory && navigator.deviceMemory <= 2;
  const mobileViewport=matchMedia('(max-width:700px)');
  let mobile=mobileViewport.matches;
  const renderer = new WebGLRenderer({ antialias:medical||mall||!weak&&!mobile, powerPreference:medical||mall?'high-performance':'low-power', alpha:false });
  const canvas = renderer.domElement;
  canvas.className = 'venue-canvas'; canvas.setAttribute('aria-label',`${s.interactiveIllustrative} ${venueName}. ${s.sceneKeyboardHelp}`); canvas.setAttribute('role','img'); canvas.tabIndex = 0;
  host.append(canvas);
  const labels = document.createElement('div'); labels.className='venue-labels'; host.append(labels);
  // The larger campus needs depth precision for its closely layered paths and fields.
  const scene = new Scene(), camera = new PerspectiveCamera(mall ? 42 : medical ? 47 : station || campus ? 43 : 40, 1, campus ? 5 : .1, 10000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = .1;
  controls.rotateSpeed = .65;
  controls.panSpeed = 1;
  controls.zoomSpeed = .9;
  controls.zoomToCursor = true;
  controls.screenSpacePanning = true;
  controls.minDistance = .5;
  controls.maxDistance = Infinity;
  controls.minPolarAngle = .01;
  controls.maxPolarAngle = Math.PI - .01;
  controls.listenToKeyEvents(canvas);
  const ambient = new HemisphereLight(0xffffff,0xffffff,2.2), sun = new DirectionalLight(0xffffff,2.3); sun.position.set(-15,35,20); scene.add(ambient,sun);
  if (station) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18;
    ambient.color.set(0xe5f3ff); ambient.groundColor.set(0x5a5148); ambient.intensity = 2.1;
    sun.color.set(0xffe4c4); sun.intensity = 3.1; sun.position.set(-75,115,72); sun.castShadow = true;
    sun.shadow.mapSize.set(mobile || weak ? 1024 : 2048, mobile || weak ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left:-110, right:110, top:105, bottom:-105, near:1, far:300 });
    sun.shadow.bias = -.00018; sun.shadow.normalBias = .025;
    const fill = new DirectionalLight(0x95c9dc, 1.15); fill.position.set(80,45,-85); scene.add(fill);
    scene.fog = new Fog(0x91a9b4,155,390);
  }
  if (campus) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
    ambient.color.set(0xe7f7ff); ambient.groundColor.set(0x61785a); ambient.intensity = 1.45;
    sun.color.set(0xfff1d7); sun.intensity = 3; sun.position.set(-150,270,180); sun.castShadow = true;
    sun.shadow.mapSize.set(mobile || weak ? 1024 : 2048, mobile || weak ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left:-280, right:280, top:250, bottom:-250, near:10, far:650 });
    sun.shadow.bias = -.00015;
    scene.fog = new Fog(0xb9d5d7,360,760);
  }
  let medicalFill;
  if (medical) {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
    // The installed Three.js uses PCFShadowMap for the source PCFSoftShadowMap mode.
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    ambient.color.set(0xe4f2f2); ambient.groundColor.set(0x788070); ambient.intensity = 2.1;
    sun.color.set(0xfff2d9); sun.intensity = 3; sun.position.set(-230,340,210); sun.castShadow = true;
    sun.shadow.mapSize.set(1536,1536);
    Object.assign(sun.shadow.camera, { left:-300, right:300, top:300, bottom:-300 });
    sun.shadow.bias = -.00018;
    medicalFill = new DirectionalLight(0xc9e2e8,.8); medicalFill.position.set(240,170,-230); scene.add(medicalFill);
    scene.fog = new Fog(0xc8d3d0,520,1050);
  }
  let mallFill;
  if (mall) {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    ambient.color.set(0xdceaf3); ambient.groundColor.set(0x55514a); ambient.intensity = 2;
    sun.color.set(0xffe1bd); sun.intensity = 3.25; sun.position.set(-75,105,-55); sun.castShadow = true;
    sun.shadow.mapSize.set(mobile || weak ? 1024 : 2048, mobile || weak ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left:-120, right:120, top:120, bottom:-120, far:300 });
    sun.shadow.bias = -.00018; sun.shadow.normalBias = .025;
    mallFill = new DirectionalLight(0x87b6d0,.9); mallFill.position.set(55,42,65); scene.add(mallFill);
    scene.fog = new FogExp2(0x9db3c0,.00185);
  }
  const top=new Group(), lower=new Group(), markerGroup=new Group(), matchGroup=new Group(), topDetail=new Group(), lowerDetail=new Group(); lower.position.y=station?0:-8; top.add(topDetail);lower.add(lowerDetail);scene.add(top,lower,markerGroup,matchGroup);
  const metroModel = station ? buildMetroStation(scene, renderer, lower, { placeId, venueName }) : null;
  const campusModel = campus ? buildDiuCampus(scene, renderer, { mobile, weak }) : null;
  const dmcModel = medical ? buildDmcCampus(scene, renderer, ambient, sun, medicalFill) : null;
  const mallModel = mall ? buildBashundharaCity(scene, renderer, ambient, sun, mallFill) : null;
  const materials = [], pickables=[], zoneMeshes=new Map(), zoneLabels=[], markerLabels=[], matchLabels=[], matchGeometries=[], mergedGeometry=[];
  if (campusModel) pickables.push(...campusModel.pickables);
  if (dmcModel) pickables.push(...dmcModel.pickables);
  if (mallModel) pickables.push(...mallModel.pickables);
  const geometry = new BoxGeometry(1,1,1), pinGeometry=new ConeGeometry(.42,1.25,8), pinBase=new CylinderGeometry(.45,.45,.15,8), ringGeometry=new RingGeometry(.68,.82,24);
  const markerScale = campus || medical ? 4 : mall ? 2.5 : 1;
  let disposed=false, raf=0, cameraAnimation=null, levelAnimation=null, selected=null, selectedItem=null, expanded=null, activity=zones, down=null, movement=0, frames=[], matchPulseUntil=0, dusk=false, currentMatches=[];
  let labelOrigin=null;
  let wheelDelta=0, wheelX=0, wheelY=0, forwardingWheel=false;
  let drawCount=0, lastFrame=0, cameraIdle=false, separated=false, cameraUntouched=true, viewportWidth=host.clientWidth, viewportHeight=host.clientHeight;
  const metrics={draws:0,triangles:0,drawCalls:0,activeFps:0,pixelRatio:1,animationFrames:0,renderCpuMs:0,labelsCpuMs:0};
  const palette=()=>getComputedStyle(document.documentElement);
  const cssColor=(token)=>palette().getPropertyValue(token).trim();
  function material(token, {basic=false,opacity=1}={}) {
    const m=basic?new MeshBasicMaterial({color:cssColor(token),transparent:opacity<1,opacity,side:DoubleSide}):new MeshLambertMaterial({color:cssColor(token),flatShading:true,transparent:opacity<1,opacity});
    m.userData.token=token; materials.push(m); return m;
  }
  const floor=material('--surface'), structure=material('--surface-raised'), edge=material('--border'), teal=material('--found'), greenSpace=material('--found',{basic:true,opacity:.22});
  const zoneHighlight=material('--text-muted',{opacity:.16}), selectionMat=material('--match',{basic:true}), matchMaterial=material('--match',{basic:true,opacity:.62});
  const pinMaterials={lost:material('--lost',{basic:true}),found:material('--found',{basic:true}),sighting:material('--sighting',{basic:true})};
  function box(parent,x,y,z,w,h,d,m=structure) {const mesh=new Mesh(geometry,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;}
  const zoneFloor = suppliedModel ? new MeshBasicMaterial({ transparent:true, opacity:0, depthWrite:false }) : floor;
  if (suppliedModel) materials.push(zoneFloor);
  // Hit areas follow supplied architecture; database coordinates retain their provenance.
  for(const zone of zones) {
    const parent=zone.level===1?lower:top;
    const slab=box(parent,zone.x,station||medical||mall?zone.y:campus?-.08:-.2,zone.z,zone.width,suppliedModel ? .06 : .4,zone.depth,zoneFloor);
    slab.userData.zone=zone.id; pickables.push(slab); zoneMeshes.set(zone.id,slab);
    if (!suppliedModel) box(parent,zone.x,-.45,zone.z,zone.width+.15,.15,zone.depth+.15,edge);
    const hit=box(parent,zone.x,suppliedModel?zone.y+.06:.04,zone.z,zone.width-.4,.06,zone.depth-.4,zoneHighlight);hit.visible=false;hit.userData.zone=zone.id;slab.userData.highlight=hit;
    const button=document.createElement('button');button.type='button';button.className=`venue-zone-label ${zone.type}`;button.textContent=zone.name;button.setAttribute('aria-label',`${s.select} ${zone.name}; ${zone.spatial_confidence||s.illustrative} ${s.areaPosition}`);button.addEventListener('click',()=>onZone(zone.id));labels.append(button);
    zoneLabels.push({zone,button,position:new Vector3(zone.x,.8,zone.z)});
  }
  if(environment==='venue'&&!medical&&!mall) {
    const path=material('--text-muted',{basic:true,opacity:.2});
    box(top,0,-.48,-14,34,.07,.7,path);
    box(top,-17,-.47,0,.7,.06,25,path);
    for(const zone of zones) {
      const firstTopMesh = top.children.length, firstDetailMesh = topDetail.children.length;
      if(zone.type==='entrance') {
        for(const dx of [-2.6,2.6]) box(top,zone.x+dx,1.5,zone.z,.3,3,.3,edge);
        box(top,zone.x,3,zone.z,6,.28,4,teal);
      } else if(zone.type==='building') {
        const w=zone.width*.72,d=zone.depth*.72,h=zone.name.toLowerCase().includes('shopping')?7:5;
        box(top,zone.x,h/2+.1,zone.z,w,h,d,structure);
        box(top,zone.x,h+.2,zone.z,w*.9,.22,d*.9,edge);
        for(let i=-1;i<=1;i++) box(topDetail,zone.x+i*w*.27,1.5,zone.z+d/2+.03,w*.12,1.8,.08,teal);
      } else if(zone.type==='service') {
        box(top,zone.x,.7,zone.z,zone.width*.72,1.4,zone.depth*.55,structure);
        box(top,zone.x,1.45,zone.z,zone.width*.76,.12,zone.depth*.58,teal);
      } else if(zone.type==='pickup') {
        box(top,zone.x,2.1,zone.z,zone.width*.75,.25,zone.depth*.7,edge);
        for(const dx of [-zone.width*.3,zone.width*.3]) box(top,zone.x+dx,1,zone.z,.2,2,.2,structure);
      } else if(zone.type==='outdoor') box(top,zone.x,.07,zone.z,zone.width*.8,.1,zone.depth*.75,greenSpace);
      for (const mesh of [...top.children.slice(firstTopMesh), ...topDetail.children.slice(firstDetailMesh)]) {
        mesh.userData.zone = zone.id; pickables.push(mesh);
      }
    }
  }
  // Batch immutable station furniture by material. Zone hit targets and their
  // selection surfaces stay separate; the complete lower level still moves.
  for(const parent of [top,lower,topDetail,lowerDetail]) {
    const batches=new Map();
    for(const mesh of [...parent.children]) {
      if(!mesh.isMesh||mesh.userData.zone||mesh.geometry!==geometry)continue;
      mesh.updateMatrix();
      const transformed=geometry.clone().applyMatrix4(mesh.matrix);
      if(!batches.has(mesh.material))batches.set(mesh.material,[]);
      batches.get(mesh.material).push(transformed);
      parent.remove(mesh);
    }
    for(const [mat,parts]of batches) {
      const combined=mergeGeometries(parts,false);
      for(const part of parts)part.dispose();
      mergedGeometry.push(combined);parent.add(new Mesh(combined,mat));
    }
  }
  const highlightRing=new Mesh(ringGeometry,selectionMat);highlightRing.rotation.x=-Math.PI/2;highlightRing.scale.setScalar(markerScale);highlightRing.visible=false;markerGroup.add(highlightRing);
  const projected=new Vector3(), raycaster=new Raycaster(), pointer=new Vector2();
  // Preserve the specified desktop camera; portrait canvases need more distance
  // to retain both entrances within the narrower horizontal field of view.
  const initialTarget = mall ? new Vector3(0,19,14) : new Vector3(0,suppliedModel?8:-2,0);
  function initialPosition() {
    if (mall) {
      const aspect = host.clientWidth / Math.max(host.clientHeight,1);
      return new Vector3(86,56,-104).sub(initialTarget).multiplyScalar(Math.max(1,1.15/aspect)).add(initialTarget);
    }
    if (medical) return new Vector3(330,270,355);
    if (station) {
      const aspect = host.clientWidth / Math.max(host.clientHeight,1);
      return new Vector3(92,61,112).multiplyScalar(Math.max(1,1.15/aspect)).add(initialTarget);
    }
    if (campus) {
      const aspect = host.clientWidth / Math.max(host.clientHeight,1);
      return new Vector3(267,242,280).multiplyScalar(Math.max(1.15,1.25/aspect)).add(initialTarget);
    }
    const polar=radians(55), azimuth=radians(35), aspect=host.clientWidth/Math.max(host.clientHeight,1), distance=aspect<1.1?90:55;return new Vector3(Math.sin(azimuth)*Math.sin(polar)*distance,Math.cos(polar)*distance-2,Math.cos(azimuth)*Math.sin(polar)*distance); }
  camera.position.copy(initialPosition());controls.target.copy(initialTarget);controls.update();
  function invalidate() {cameraIdle=false;if(!disposed&&!document.hidden&&!raf)raf=requestAnimationFrame(frame);}
  function stopNavigation() {
    wheelDelta = 0;
    cameraAnimation = null;
    cameraUntouched = false;
  }
  function settleControls() {
    stopNavigation();
    const position = camera.position.clone(), target = controls.target.clone();
    controls.enableDamping = false;
    controls.update();
    camera.position.copy(position); controls.target.copy(target);
    controls.enableDamping = !reducedMotion;
    controls.update();
  }
  function transitionCamera(target, distance=42, direction=camera.position.clone().sub(controls.target).normalize()) {
    settleControls();
    const destination=target.clone().addScaledVector(direction,distance);
    if(reducedMotion){controls.target.copy(target);camera.position.copy(destination);controls.update();invalidate();return;}
    cameraAnimation={start:performance.now(),from:camera.position.clone(),to:destination,targetFrom:controls.target.clone(),targetTo:target};invalidate();
  }
  function applyWheel(delta) {
    forwardingWheel = true;
    try {
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY:delta, deltaMode:0, clientX:wheelX, clientY:wheelY, cancelable:true }));
    } finally { forwardingWheel = false; }
  }
  function queueZoom(delta, x, y) {
    cameraAnimation = null; cameraUntouched = false;
    wheelX = x; wheelY = y;
    if (reducedMotion) { applyWheel(delta); return; }
    if (Math.sign(delta) !== Math.sign(wheelDelta)) wheelDelta = 0;
    wheelDelta = Math.max(-480, Math.min(480, wheelDelta + delta));
    invalidate();
  }
  const onWheel = event => {
    if (forwardingWheel) return;
    // Labels and active drags must consume the wheel just like the canvas.
    event.preventDefault(); event.stopPropagation();
    if (controls.state !== -1) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1;
    const delta = event.deltaY * unit * (event.ctrlKey ? 10 : 1);
    if (delta) queueZoom(Math.max(-240, Math.min(240, delta)), event.clientX, event.clientY);
  };
  host.addEventListener('wheel', onWheel, { capture:true, passive:false });
  function zoom(direction) {
    const rect = canvas.getBoundingClientRect();
    queueZoom(direction * 120, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }
  function resetCamera() {
    settleControls();
    selected=null;selectedItem=null;dmcModel?.selectLandmark(null);cameraUntouched=true;highlightRing.visible=false;
    for(const mesh of zoneMeshes.values())mesh.userData.highlight.visible=false;
    if(reducedMotion){camera.position.copy(initialPosition());controls.target.copy(initialTarget);controls.update();}
    else cameraAnimation={start:performance.now(),from:camera.position.clone(),to:initialPosition(),targetFrom:controls.target.clone(),targetTo:initialTarget.clone()};
    invalidate();
  }
  const onKeyDown = event => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) stopNavigation();
    else if (['+','=','-','_'].includes(event.key)) { event.preventDefault(); zoom(['+','='].includes(event.key) ? -1 : 1); }
    else if (event.key === 'Home') { event.preventDefault(); onZone(null); resetCamera(); }
  };
  canvas.addEventListener('keydown', onKeyDown, true);
  function animate(now) {
    let active=false;
    if (wheelDelta) {
      const elapsed = lastFrame ? Math.min(.05, Math.max(.001, (now-lastFrame)/1000)) : 1/60;
      const delta = Math.abs(wheelDelta) < .1 ? wheelDelta : wheelDelta * (1-Math.exp(-elapsed/.08));
      wheelDelta -= delta;
      applyWheel(delta);
      active = wheelDelta !== 0;
    }
    if(cameraAnimation){const t=Math.min(1,(now-cameraAnimation.start)/600),ease=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;camera.position.lerpVectors(cameraAnimation.from,cameraAnimation.to,ease);controls.target.lerpVectors(cameraAnimation.targetFrom,cameraAnimation.targetTo,ease);if(t===1)cameraAnimation=null;else active=true;}
    if(levelAnimation){if(station)renderer.shadowMap.needsUpdate=true;const t=Math.min(1,(now-levelAnimation.start)/500),ease=t*t*(3-2*t);lower.position.y=levelAnimation.from+(levelAnimation.to-levelAnimation.from)*ease;positionMarkers();setMatches(currentMatches,false);if(t===1)levelAnimation=null;else active=true;}
    if(now<matchPulseUntil){for(const mesh of matchGroup.children)mesh.material.opacity=.45+.3*Math.sin(now/170);active=true;}else if(matchPulseUntil){for(const mesh of matchGroup.children)mesh.material.opacity=.62;matchPulseUntil=0;}
    return active;
  }
  function placeLabel(entry,position,occupied) {
    projected.copy(position).project(camera);
    const hidden=projected.z>1||projected.z < -1||Math.abs(projected.x)>1.2||Math.abs(projected.y)>1.2;
    if(entry.button.hidden!==hidden)entry.button.hidden=hidden;
    if(hidden)return;
    const x=(projected.x*.5+.5)*viewportWidth, y=(-projected.y*.5+.5)*viewportHeight;
    const width=entry.button.offsetWidth, height=entry.button.offsetHeight;
    const box={left:x-width/2-4,right:x+width/2+4,top:y-height/2-4,bottom:y+height/2+4};
    const overlaps=occupied.some(other=>box.left<other.right&&box.right>other.left&&box.top<other.bottom&&box.bottom>other.top);
    if(overlaps){entry.button.hidden=true;return;}
    occupied.push(box);
    entry.button.style.transform=`translate(-50%,-50%) translate(${x}px,${y}px)`;
    const depth=String(Math.round((1-projected.z)*100));
    if(entry.button.style.zIndex!==depth)entry.button.style.zIndex=depth;
  }
  function selectLabel(entry,value) {
    if(entry.selected===value)return;
    entry.selected=value;
    entry.button.classList.toggle('selected',value);
    entry.button.setAttribute('aria-pressed',String(value));
  }
  function drawLabels() {
    const occupied=[];
    // Keep the selected lead visible; hide lower priority labels when they collide.
    for(const entry of [...markerLabels].sort((a,b)=>Number(b.key===selectedItem)-Number(a.key===selectedItem))){placeLabel(entry,entry.mesh.position.clone().add(new Vector3(0,markerScale,0)),occupied);selectLabel(entry,entry.key===selectedItem);}
    for(const entry of [...zoneLabels].sort((a,b)=>Number(b.zone.id===selected)-Number(a.zone.id===selected))){if(mobile&&entry.zone.id!==selected){if(!entry.button.hidden)entry.button.hidden=true;selectLabel(entry,false);continue;}entry.position.y=zoneY(entry.zone.id)+.8*markerScale;placeLabel(entry,entry.position,occupied);selectLabel(entry,entry.zone.id===selected);}
    for(const entry of matchLabels)placeLabel(entry,entry.position,occupied);
  }
  function frame(now) {
    raf=0;if(disposed||document.hidden)return;
    const active=animate(now), changed=controls.update();
    const trafficActive=Boolean(mallModel&&!reducedMotion);
    if(trafficActive){mallModel.animate(lastFrame?Math.min((now-lastFrame)/1000,.04):0);renderer.shadowMap.needsUpdate=true;}
    // Preserve distant ground precision while allowing close inspection.
    const near = campus ? Math.max(.05, Math.min(5, controls.getDistance()/100)) : .1;
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
    const renderStart=performance.now();renderer.render(scene,camera);const labelsStart=performance.now();drawLabels();metrics.renderCpuMs=labelsStart-renderStart;metrics.labelsCpuMs=performance.now()-labelsStart;drawCount++;
    if(now-lastFrame>250)frames=[];
    if(lastFrame&&now-lastFrame<250)frames.push(now-lastFrame);
    if(frames.length>120)frames.shift();lastFrame=now;
    metrics.draws=drawCount;metrics.triangles=renderer.info.render.triangles;metrics.drawCalls=renderer.info.render.calls;metrics.activeFps=frames.length?1000/(frames.reduce((a,b)=>a+b,0)/frames.length):0;metrics.animationFrames=frames.length;
    cameraIdle=!active&&!changed;
    if(active||changed)invalidate();else if(trafficActive)raf=requestAnimationFrame(frame);
  }
  function resize(){const width=host.clientWidth,height=host.clientHeight;viewportWidth=width;viewportHeight=height;mobile=mobileViewport.matches;controls.panSpeed=mobile?4:1;topDetail.visible=lowerDetail.visible=!mobile;renderer.setPixelRatio(Math.min(devicePixelRatio||1,medical?1.8:mall?1.7:mobile?.85:campus?1.75:2));metrics.pixelRatio=renderer.getPixelRatio();renderer.setSize(width,height,false);camera.aspect=width/Math.max(height,1);camera.updateProjectionMatrix();if(campus){const scale=Math.max(1.15,1.25/camera.aspect);scene.fog.near=360*scale;scene.fog.far=760*scale;}if(cameraUntouched){camera.position.copy(initialPosition());controls.target.copy(initialTarget);controls.update();}invalidate();}
  const observer=new ResizeObserver(resize);observer.observe(host);
  function theme(){
    scene.background=new Color(mall?(dusk?0x101c2a:0x9db3c0):medical?(dusk?0x101d25:0xc8d3d0):campus?(dusk?0x40565f:0xb9d5d7):station?(dusk?0x344852:0x91a9b4):cssColor('--bg'));
    if(suppliedModel) scene.fog.color.copy(scene.background);
    else {ambient.color.set(cssColor('--surface'));ambient.groundColor.set(cssColor('--border'));}
    for(const m of materials)if(m.userData.token)m.color.set(cssColor(m.userData.token));
    invalidate();
  }
  const themeObserver=new MutationObserver(theme);themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});theme();
  controls.addEventListener('change',invalidate);controls.addEventListener('start',()=>{if(!forwardingWheel)settleControls();});
  const onVisibility=()=>{if(document.hidden){wheelDelta=0;cancelAnimationFrame(raf);raf=0;}else invalidate();};document.addEventListener('visibilitychange',onVisibility);
  const contextLost=event=>{event.preventDefault();onContextLoss();};canvas.addEventListener('webglcontextlost',contextLost);
  const zoneY=id=>{const zone=zones.find(z=>z.id===id);return (zone?.y||0)+(zone?.level===1?lower.position.y:0);};
  function positionMarkers(){highlightRing.visible=false;for(const entry of markerLabels)entry.mesh.position.y=zoneY(entry.zoneId)+1.3*markerScale;if(selectedItem){const marker=markerLabels.find(e=>e.key===selectedItem);if(marker){highlightRing.position.set(marker.mesh.position.x,zoneY(marker.zoneId)+.2,marker.mesh.position.z);highlightRing.visible=true;}}}
  function clearMarkers(){for(const entry of markerLabels){markerGroup.remove(entry.mesh);entry.button.remove();}markerLabels.length=0;for(let i=pickables.length-1;i>=0;i--)if(pickables[i].userData.marker)pickables.splice(i,1);highlightRing.visible=false;}
  function setActivity(next,expandedZone){next=displayZones(next);activity=next;expanded=expandedZone;clearMarkers();for(const z of next){
    const items=z.items||[];const clustered=items.length>1;
    for(const [index,item]of(clustered?[{id:z.id,type:'cluster',title:`${items.length} reports`}]:items).entries()){
      const type=['lost','found'].includes(item.type)?item.type:'sighting';const group=new Group();group.position.set(z.x,zoneY(z.id)+1.3*markerScale,z.z);group.scale.setScalar(markerScale);
      const tip=new Mesh(pinGeometry,clustered?selectionMat:pinMaterials[type]);tip.rotation.z=Math.PI;group.add(tip);const cap=new Mesh(pinBase,clustered?selectionMat:pinMaterials[type]);cap.position.y=.65;group.add(cap);
      const key=clustered?null:keyOf(item);group.userData={marker:true,key,cluster:clustered?z.id:null,zone:z.id};tip.userData=cap.userData=group.userData;pickables.push(tip,cap);markerGroup.add(group);
      const button=document.createElement('button');button.type='button';button.className=`venue-marker-label ${clustered?'cluster':type}`;button.innerHTML=window.beaconIcon?.(clustered?'pin':type,16)||'';button.append(document.createTextNode(clustered?`${items.length} ${s.areaReports}`:`${({lost:s.lost,found:s.found,sighting:s.sighting})[type]} · ${s.area}`));button.setAttribute('aria-label',clustered?`${s.copyOpen} ${items.length} ${s.copyReportsIn} ${z.name}; ${s.areaLevelLocation}`:`${s.select} ${({lost:s.lost,found:s.found,sighting:s.sighting})[type]} ${s.copyReportIn} ${z.name}; ${s.areaLevelLocation}`);button.title=clustered?`${items.length} ${s.copyReportsIn} ${z.name}; ${s.spacingIsNotPrecision}`:(item.title||item.text||s.shellReport);button.addEventListener('click',()=>clustered?onCluster(z.id):onItem(key));labels.append(button);markerLabels.push({key,zoneId:z.id,button,mesh:group});
    }
  }positionMarkers();invalidate();}
  function setMatches(matches=[],pulse=true) {
    currentMatches=matches;
    for(const entry of matchLabels){entry.button.remove();}
    for(const geometry of matchGeometries)geometry.dispose();matchGeometries.length=0;
    for(const mesh of [...matchGroup.children]){matchGroup.remove(mesh);}
    for(let i=pickables.length-1;i>=0;i--)if(pickables[i].userData.matchId)pickables.splice(i,1);
    matchLabels.length=0;const reportById=new Map(activity.flatMap(z=>(z.items||[]).map(item=>[item.id,{item,zone:z}])));
    for(const match of matches){
      const lost=reportById.get(match.lost_id),found=reportById.get(match.found_id);if(!lost?.zone.id||!found?.zone.id)continue;
      const a=new Vector3(lost.zone.x,zoneY(lost.zone.id)+3*markerScale,lost.zone.z),b=new Vector3(found.zone.x,zoneY(found.zone.id)+3*markerScale,found.zone.z);
      const same=a.x===b.x&&a.z===b.z, lift=same?Math.max(4*markerScale,lost.zone.width*.35):Math.min(10*markerScale,Math.max(4*markerScale,Math.hypot(a.x-b.x,a.z-b.z)*.14));
      const mid=new Vector3((a.x+b.x)/2,(a.y+b.y)/2+lift,(a.z+b.z)/2+(same?lost.zone.depth*.3:0));
      const curve=new QuadraticBezierCurve3(a,mid,b),path=new TubeGeometry(curve,20,.12*markerScale,5,false);matchGeometries.push(path);
      const line=new Mesh(path,matchMaterial);line.userData.matchId=match.match_id||match.id;line.userData.matchSource=match.source||'network';matchGroup.add(line);pickables.push(line);
      const button=document.createElement('button');button.type='button';button.className='venue-match-label';button.textContent=s.possible;button.setAttribute('aria-label',s.comparePossibleMatch);button.addEventListener('click',()=>onMatch?.(match.match_id||match.id,match.source||'network'));labels.append(button);matchLabels.push({button,position:curve.getPoint(.5),id:match.id});
    }
    if(pulse)matchPulseUntil=!reducedMotion&&matchLabels.length?performance.now()+1800:0;invalidate();
  }
  function pick(event){const rect=canvas.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.intersectObjects(pickables,false)[0]?.object.userData;}
  const pointerDown=event=>{
    canvas.focus({preventScroll:true});
    if (!event.isPrimary || event.button !== 0 || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) { down=null; return; }
    down={x:event.clientX,y:event.clientY,id:event.pointerId,label:labelOrigin}; movement=0;
  };
  const pointerMove=event=>{
    if(down)movement=Math.max(movement,Math.hypot(event.clientX-down.x,event.clientY-down.y));
    if(controls.state!==-1){canvas.style.cursor='grabbing';return;}
    const hit=pick(event);canvas.style.cursor=hit?'pointer':'grab';canvas.title=hit?.key?markerLabels.find(m=>m.key===hit.key)?.button.title||s.shellReport:zones.find(z=>z.id===hit?.zone)?.name||s.dragToOrbit;
  };
  const pointerUp=event=>{
    if(down&&event.pointerId===down.id&&movement<5&&Math.hypot(event.clientX-down.x,event.clientY-down.y)<5){
      if(down.label) down.label.click();
      else { const hit=pick(event);if(hit?.cluster)onCluster(hit.cluster);else if(hit?.key)onItem(hit.key);else if(hit?.matchId)onMatch?.(hit.matchId,hit.matchSource);else if(hit?.zone)onZone(hit.zone); }
    }
    down=null;
  };
  // Labels share canvas gestures; their ordinary taps and keyboard clicks still select.
  const labelPointerDown=event=>{
    const button=event.target.closest('.venue-labels button');
    if(!button)return;
    event.preventDefault();
    labelOrigin=button;
    try {
      canvas.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles:true, pointerId:event.pointerId, pointerType:event.pointerType, isPrimary:event.isPrimary,
        button:event.button, buttons:event.buttons, clientX:event.clientX, clientY:event.clientY,
        ctrlKey:event.ctrlKey, shiftKey:event.shiftKey, altKey:event.altKey, metaKey:event.metaKey,
      }));
    } finally { labelOrigin=null; }
  };
  const labelClick=event=>{if(event.detail){event.preventDefault();event.stopPropagation();}};
  const contextMenu=event=>event.preventDefault();
  host.addEventListener('pointerdown',labelPointerDown);
  labels.addEventListener('click',labelClick,true);
  host.addEventListener('contextmenu',contextMenu);
  const pointerCancel=()=>{down=null;};
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerCancel);canvas.addEventListener('lostpointercapture',pointerCancel);
  resize();
  return {
    setActivity,setMatches,zoom,
    selectZone(id,frameCamera=true){selected=id;for(const[zid,mesh]of zoneMeshes)mesh.userData.highlight.visible=!medical&&zid===id;const z=zones.find(z=>z.id===id);dmcModel?.selectLandmark(z);if(z&&frameCamera){cameraUntouched=false;transitionCamera(new Vector3(z.x,zoneY(id),z.z),mall?Math.max(38,Math.min(130,z.width*2)):medical?Math.min(240,Math.max(76,z.width*2.7)):campus?Math.max(95,Math.min(440,z.width*2.3)):Math.max(25,Math.min(45,z.width*1.5)));}invalidate();},
    selectItem(key){selectedItem=key;positionMarkers();invalidate();},
    setSeparated(value,instant=false){separated=value;const to=station?(value?12:0):(value?-14:-8);if(instant||reducedMotion){lower.position.y=to;if(station)renderer.shadowMap.needsUpdate=true;positionMarkers();setMatches(currentMatches,false);}else levelAnimation={start:performance.now(),from:lower.position.y,to};invalidate();},
    setDusk(value){dusk=Boolean(value);if(mall){scene.fog.density=dusk?.00235:.00185;mallModel.setDusk(dusk);theme();return;}if(medical){dmcModel.setDusk(dusk);theme();return;}ambient.intensity=dusk?(campus?.75:1.5):campus?1.45:station?2.1:2.2;sun.intensity=dusk?1.15:campus?3:station?3.1:2.3;sun.color.set(dusk?'#C8D6E4':campus?0xfff1d7:station?0xffe4c4:'#FFFFFF');if(campus)renderer.shadowMap.needsUpdate=true;theme();},
    reset:resetCamera,
    getMetrics:()=>({...metrics,cameraNear:camera.near,navigation:{minDistance:controls.minDistance,maxDistance:Number.isFinite(controls.maxDistance)?controls.maxDistance:"unlimited",zoomToCursor:controls.zoomToCursor,screenSpacePanning:controls.screenSpacePanning},zonePositions:zones.map(z=>({id:z.id,x:z.x,y:zoneY(z.id),z:z.z})),pickableZoneIds:[...new Set(pickables.map(mesh=>mesh.userData.zone).filter(Boolean))].sort(),cameraPosition:{x:camera.position.x,y:camera.position.y,z:camera.position.z},cameraTarget:{x:controls.target.x,y:controls.target.y,z:controls.target.z},cameraDistance:camera.position.distanceTo(controls.target),...(metroModel?{stationModel:'metroStation.html',stationName:metroModel.stationName,modelTriangles:metroModel.modelTriangles,surroundings:metroModel.surroundings,platformOffset:lower.position.y}:{}),...(campusModel?{campusModel:'diuCampus.html',modelTriangles:campusModel.modelTriangles,surroundings:campusModel.surroundings,ruralTrees:campusModel.ruralTrees,ruralPonds:campusModel.ruralPonds,ruralBuildings:campusModel.ruralBuildings}:{}),...(dmcModel?{dmcModel:'dmcCampus.html',modelTriangles:dmcModel.modelTriangles,surroundings:dmcModel.surroundings,contextBuildings:dmcModel.contextBuildings,landmarkCount:dmcModel.landmarkCount}:{}),...(mallModel?{bashundharaModel:'bashundharaCity.html',modelTriangles:mallModel.modelTriangles,surroundings:mallModel.surroundings,contextBuildings:mallModel.contextBuildings,trafficCount:mallModel.trafficCount,trafficPositions:mallModel.getTrafficPositions()}:{}),dusk,separated,idle:cameraIdle,zoneCount:zones.length,markers:markerLabels.length,quality:mobile&&!medical&&!mall?'mobile-simplified':'full',antialias:renderer.getContext().getContextAttributes().antialias}),
    dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);observer.disconnect();themeObserver.disconnect();controls.dispose();host.removeEventListener('pointerdown',labelPointerDown);labels.removeEventListener('click',labelClick,true);host.removeEventListener('contextmenu',contextMenu);host.removeEventListener('wheel',onWheel,true);canvas.removeEventListener('keydown',onKeyDown,true);canvas.removeEventListener('pointercancel',pointerCancel);canvas.removeEventListener('lostpointercapture',pointerCancel);document.removeEventListener('visibilitychange',onVisibility);canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',pointerUp);geometry.dispose();for(const g of mergedGeometry)g.dispose();for(const g of matchGeometries)g.dispose();pinGeometry.dispose();pinBase.dispose();ringGeometry.dispose();for(const m of materials)m.dispose();metroModel?.dispose();campusModel?.dispose();dmcModel?.dispose();mallModel?.dispose();renderer.dispose();renderer.forceContextLoss();labels.remove();canvas.remove();}
  };
}
