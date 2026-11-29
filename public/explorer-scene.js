import { Scene, PerspectiveCamera, WebGLRenderer, Color, Vector2, Vector3, Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, BoxGeometry, ConeGeometry, CylinderGeometry, RingGeometry, Raycaster, HemisphereLight, DirectionalLight, DoubleSide } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const radians = degrees => degrees * Math.PI / 180;
const keyOf = item => `${['lost','found'].includes(item.type)?item.type:'sighting'}:${item.id}`;

export function createVenueScene(host, { zones, reducedMotion, onZone, onItem, onCluster, onContextLoss }) {
  const weak = navigator.hardwareConcurrency <= 2 || navigator.deviceMemory && navigator.deviceMemory <= 2;
  const mobileViewport=matchMedia('(max-width:700px)');
  let mobile=mobileViewport.matches;
  const renderer = new WebGLRenderer({ antialias:!weak&&!mobile, powerPreference:'low-power', alpha:false });
  const canvas = renderer.domElement;
  canvas.className = 'venue-canvas'; canvas.setAttribute('aria-label','Interactive illustrative Farmgate Metro Station. Use the companion zone list for keyboard navigation.'); canvas.setAttribute('role','img');
  host.append(canvas);
  const labels = document.createElement('div'); labels.className='venue-labels'; host.append(labels);
  const scene = new Scene(), camera = new PerspectiveCamera(40, 1, .1, 250);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion; controls.dampingFactor=.12; controls.minDistance=25; controls.maxDistance=90; controls.minPolarAngle=radians(20); controls.maxPolarAngle=radians(80); controls.panSpeed=.65;
  controls.listenToKeyEvents(canvas);
  const ambient = new HemisphereLight(0xffffff,0xffffff,2.2), sun = new DirectionalLight(0xffffff,2.3); sun.position.set(-15,35,20); scene.add(ambient,sun);
  const top=new Group(), lower=new Group(), markerGroup=new Group(), topDetail=new Group(), lowerDetail=new Group(); lower.position.y=-8; top.add(topDetail);lower.add(lowerDetail);scene.add(top,lower,markerGroup);
  const materials = [], pickables=[], zoneMeshes=new Map(), zoneLabels=[], markerLabels=[], mergedGeometry=[];
  const geometry = new BoxGeometry(1,1,1), pinGeometry=new ConeGeometry(.42,1.25,8), pinBase=new CylinderGeometry(.45,.45,.15,8), ringGeometry=new RingGeometry(.68,.82,24);
  let disposed=false, raf=0, cameraAnimation=null, levelAnimation=null, selected=null, selectedItem=null, expanded=null, activity=zones, down=null, movement=0, frames=[];
  let drawCount=0, lastFrame=0, separated=false, cameraUntouched=true, viewportWidth=host.clientWidth, viewportHeight=host.clientHeight;
  const metrics={draws:0,triangles:0,drawCalls:0,activeFps:0,pixelRatio:1,animationFrames:0,renderCpuMs:0,labelsCpuMs:0};
  const palette=()=>getComputedStyle(document.documentElement);
  const cssColor=(token)=>palette().getPropertyValue(token).trim();
  function material(token, {basic=false,opacity=1}={}) {
    const m=basic?new MeshBasicMaterial({color:cssColor(token),transparent:opacity<1,opacity,side:DoubleSide}):new MeshLambertMaterial({color:cssColor(token),flatShading:true,transparent:opacity<1,opacity});
    m.userData.token=token; materials.push(m); return m;
  }
  const floor=material('--surface'), structure=material('--surface-raised'), edge=material('--border'), muted=material('--text-muted'), text=material('--text'), teal=material('--found'), amber=material('--lost'), blue=material('--sighting');
  const zoneHighlight=material('--text-muted',{opacity:.16}), selectionMat=material('--match',{basic:true}), rail=material('--text-muted');
  const pinMaterials={lost:material('--lost',{basic:true}),found:material('--found',{basic:true}),sighting:material('--sighting',{basic:true})};
  function box(parent,x,y,z,w,h,d,m=structure) {const mesh=new Mesh(geometry,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;}
  // Every zone floor follows the database's scene coordinates and dimensions.
  for(const zone of zones) {
    const parent=zone.level===1?lower:top;
    const slab=box(parent,zone.x,-.2,zone.z,zone.width,.4,zone.depth,floor);
    slab.userData.zone=zone.id; pickables.push(slab); zoneMeshes.set(zone.id,slab);
    box(parent,zone.x,-.45,zone.z,zone.width+.15,.15,zone.depth+.15,edge);
    const hit=box(parent,zone.x,.04,zone.z,zone.width-.4,.06,zone.depth-.4,zoneHighlight);hit.visible=false;hit.userData.zone=zone.id;slab.userData.highlight=hit;
    const button=document.createElement('button');button.type='button';button.className='venue-zone-label';button.textContent=zone.name;button.setAttribute('aria-label',`Select ${zone.name}, level ${zone.level}`);button.addEventListener('click',()=>onZone(zone.id));labels.append(button);
    zoneLabels.push({zone,button,position:new Vector3(zone.x,.8,zone.z)});
  }
  // Open cutaway: ticket vending machines, gate lanes and circulation furniture.
  for(let i=0;i<4;i++) {const x=-15.3+i*2.1;box(top,x,1.1,-2.7,1.25,2.2,1.1);box(top,x,1.4,-2.08,.8,.75,.05,teal);box(topDetail,x,.45,-2.08,.7,.12,.05,edge);}
  for(let i=0;i<5;i++) {const z=-4+i*2;box(top,0,.65,z,2.4,1.3,.65,structure);box(top,0,1.32,z,2.4,.1,.65,teal);box(topDetail,.25,.85,z+.55,.15,.7,.65,edge);}
  for(const x of [6,15]) for(const z of [-5,5]) {box(topDetail,x,.45,z,3,.9,.7,edge);box(topDetail,x,.96,z,3,.15,1,structure);}
  // Entrances are small canopies, with service-color edge rails rather than textures.
  for(const zone of zones.filter(z=>z.type==='entrance')) {
    for(const dx of [-2.9,2.9]) for(const dz of [-1.8,1.8]) box(top,zone.x+dx,2.2,zone.z+dz,.28,4.4,.28,edge);
    box(top,zone.x,4.5,zone.z,7,.35,5,structure);box(top,zone.x,4.72,zone.z,7,.12,5,teal);
    box(top,zone.x,2.9,zone.z+2.3,5,.8,.2,text);
    for(let i=0;i<3;i++) box(topDetail,zone.x-1.3+i*1.3,2.9,zone.z+2.42,.8,.2,.04,floor);
  }
  // Stairs and a lift connect the concourse to the lower platform floor.
  for(let i=0;i<11;i++) box(lower,17.4,7.3-i*.68,-10+i*.38,2.2,.3,.45,structure);
  box(lower,20,3.8,-8,1.9,7.8,2.1,edge);box(lower,20,7.8,-8,2.1,.35,2.3,teal);
  // Twin platforms, edge safety strips, rails and a small low-poly train.
  for(const z of [-4,4]) {
    box(lower,0,.05,z+(z<0?2.15:-2.15),39,.08,.35,amber);
    for(const x of [-18,-6,6,18]) {box(lower,x,1.65,z+(z<0?-1.75:1.75),.3,3.3,.3,edge);box(lowerDetail,x,3.35,z+(z<0?-1.75:1.75),2,.5,.16,teal);}
    box(lower,0,-.4,z+(z<0?3.5:-3.5),44,.12,.16,rail);
    box(lower,0,-.4,z+(z<0?4.2:-4.2),44,.12,.16,rail);
  }
  for(let i=0;i<3;i++) {
    const x=-13+i*9;box(lower,x,1.15,0,8.6,2.5,2.7,structure);box(lower,x,2.42,0,8.6,.15,2.7,teal);
    for(let j=0;j<4;j++){box(lowerDetail,x-2.9+j*1.9,1.7,1.38,1.3,.75,.04,muted);box(lowerDetail,x-2.9+j*1.9,1.7,-1.38,1.3,.75,.04,muted);}
    box(lowerDetail,x,.8,1.4,8.6,.2,.03,teal);
  }
  // Subtle base slabs ground each level; no real-time shadows or postprocessing.
  box(lower,0,-.6,0,44,.2,15,edge);
  for(const x of [-19,19])box(lower,x,-.45,0,.2,.08,14,muted);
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
  const highlightRing=new Mesh(ringGeometry,selectionMat);highlightRing.rotation.x=-Math.PI/2;highlightRing.visible=false;markerGroup.add(highlightRing);
  const projected=new Vector3(), raycaster=new Raycaster(), pointer=new Vector2();
  // Preserve the specified desktop camera; portrait canvases need more distance
  // to retain both entrances within the narrower horizontal field of view.
  function initialPosition() { const polar=radians(55), azimuth=radians(35), aspect=host.clientWidth/Math.max(host.clientHeight,1), distance=aspect<1.1?90:55;return new Vector3(Math.sin(azimuth)*Math.sin(polar)*distance,Math.cos(polar)*distance-2,Math.cos(azimuth)*Math.sin(polar)*distance); }
  camera.position.copy(initialPosition());controls.target.set(0,-2,0);controls.update();
  function invalidate() {if(!disposed&&!document.hidden&&!raf)raf=requestAnimationFrame(frame);}
  function transitionCamera(target, distance=42) {
    const direction=camera.position.clone().sub(controls.target).normalize(), destination=target.clone().addScaledVector(direction,distance);
    if(reducedMotion){controls.target.copy(target);camera.position.copy(destination);cameraAnimation=null;controls.update();invalidate();return;}
    cameraAnimation={start:performance.now(),from:camera.position.clone(),to:destination,targetFrom:controls.target.clone(),targetTo:target};invalidate();
  }
  function animate(now) {
    let active=false;
    if(cameraAnimation){const t=Math.min(1,(now-cameraAnimation.start)/600),ease=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;camera.position.lerpVectors(cameraAnimation.from,cameraAnimation.to,ease);controls.target.lerpVectors(cameraAnimation.targetFrom,cameraAnimation.targetTo,ease);if(t===1)cameraAnimation=null;else active=true;}
    if(levelAnimation){const t=Math.min(1,(now-levelAnimation.start)/500),ease=t*t*(3-2*t);lower.position.y=levelAnimation.from+(levelAnimation.to-levelAnimation.from)*ease;positionMarkers();if(t===1)levelAnimation=null;else active=true;}
    return active;
  }
  function placeLabel(entry,position) {
    projected.copy(position).project(camera);
    const hidden=projected.z>1||projected.z < -1||Math.abs(projected.x)>1.2||Math.abs(projected.y)>1.2;
    if(entry.button.hidden!==hidden)entry.button.hidden=hidden;
    if(hidden)return;
    entry.button.style.transform=`translate(-50%,-50%) translate(${(projected.x*.5+.5)*viewportWidth}px,${(-projected.y*.5+.5)*viewportHeight}px)`;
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
    for(const entry of zoneLabels){if(mobile&&entry.zone.id!==selected){if(!entry.button.hidden)entry.button.hidden=true;selectLabel(entry,false);continue;}entry.position.y=(entry.zone.level===1?lower.position.y:0)+.8;placeLabel(entry,entry.position);selectLabel(entry,entry.zone.id===selected);}
    for(const entry of markerLabels){placeLabel(entry,entry.mesh.position.clone().add(new Vector3(0,1,0)));selectLabel(entry,entry.key===selectedItem);}
  }
  function frame(now) {
    raf=0;if(disposed||document.hidden)return;
    const active=animate(now), changed=controls.update();
    const clamped=controls.target.clone();clamped.x=Math.max(-30,Math.min(30,clamped.x));clamped.z=Math.max(-15,Math.min(15,clamped.z));clamped.y=Math.max(-16,Math.min(5,clamped.y));
    const delta=clamped.clone().sub(controls.target);camera.position.add(delta);controls.target.copy(clamped);
    const renderStart=performance.now();renderer.render(scene,camera);const labelsStart=performance.now();drawLabels();metrics.renderCpuMs=labelsStart-renderStart;metrics.labelsCpuMs=performance.now()-labelsStart;drawCount++;
    if(now-lastFrame>250)frames=[];
    if(lastFrame&&now-lastFrame<250)frames.push(now-lastFrame);
    if(frames.length>120)frames.shift();lastFrame=now;
    metrics.draws=drawCount;metrics.triangles=renderer.info.render.triangles;metrics.drawCalls=renderer.info.render.calls;metrics.activeFps=frames.length?1000/(frames.reduce((a,b)=>a+b,0)/frames.length):0;metrics.animationFrames=frames.length;
    if(active||changed)invalidate();
  }
  function resize(){const width=host.clientWidth,height=host.clientHeight;viewportWidth=width;viewportHeight=height;mobile=mobileViewport.matches;topDetail.visible=lowerDetail.visible=!mobile;renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?.85:2));metrics.pixelRatio=renderer.getPixelRatio();renderer.setSize(width,height,false);camera.aspect=width/Math.max(height,1);camera.updateProjectionMatrix();if(cameraUntouched){camera.position.copy(initialPosition());controls.target.set(0,-2,0);controls.update();}invalidate();}
  const observer=new ResizeObserver(resize);observer.observe(host);
  function theme(){scene.background=new Color(cssColor('--bg'));ambient.color.set(cssColor('--surface'));ambient.groundColor.set(cssColor('--border'));for(const m of materials)m.color.set(cssColor(m.userData.token));invalidate();}
  const themeObserver=new MutationObserver(theme);themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});theme();
  controls.addEventListener('change',invalidate);controls.addEventListener('start',()=>{cameraAnimation=null;cameraUntouched=false;frames=[];});
  const onVisibility=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else invalidate();};document.addEventListener('visibilitychange',onVisibility);
  const contextLost=event=>{event.preventDefault();onContextLoss();};canvas.addEventListener('webglcontextlost',contextLost);
  const zoneY=id=>zones.find(z=>z.id===id)?.level===1?lower.position.y:0;
  function positionMarkers(){highlightRing.visible=false;for(const entry of markerLabels)entry.mesh.position.y=zoneY(entry.zoneId)+1.3;if(selectedItem){const marker=markerLabels.find(e=>e.key===selectedItem);if(marker){highlightRing.position.set(marker.mesh.position.x,zoneY(marker.zoneId)+.2,marker.mesh.position.z);highlightRing.visible=true;}}}
  function clearMarkers(){for(const entry of markerLabels){markerGroup.remove(entry.mesh);entry.button.remove();}markerLabels.length=0;for(let i=pickables.length-1;i>=0;i--)if(pickables[i].userData.marker)pickables.splice(i,1);highlightRing.visible=false;}
  function setActivity(next,expandedZone){activity=next;expanded=expandedZone;clearMarkers();for(const z of next){
    const items=z.items||[];const clustered=items.length>6&&expanded!==z.id;
    for(const [index,item]of(clustered?[{id:z.id,type:'cluster',title:`${items.length} reports`}]:items).entries()){
      const type=['lost','found'].includes(item.type)?item.type:'sighting';const group=new Group();group.position.set(z.x+(index%4-(Math.min(items.length,4)-1)/2)*1.4,zoneY(z.id)+1.3,z.z-Math.floor(index/4)*1.4);
      const tip=new Mesh(pinGeometry,clustered?selectionMat:pinMaterials[type]);tip.rotation.z=Math.PI;group.add(tip);const cap=new Mesh(pinBase,clustered?selectionMat:pinMaterials[type]);cap.position.y=.65;group.add(cap);
      const key=clustered?null:keyOf(item);group.userData={marker:true,key,cluster:clustered?z.id:null,zone:z.id};tip.userData=cap.userData=group.userData;pickables.push(tip,cap);markerGroup.add(group);
      const button=document.createElement('button');button.type='button';button.className=`venue-marker-label ${clustered?'cluster':type}`;button.innerHTML=window.beaconIcon?.(clustered?'pin':type,16)||'';button.append(document.createTextNode(clustered?String(items.length):`${type==='sighting'?'Seen':type} · ${index+1}`));button.setAttribute('aria-label',clustered?`Expand ${items.length} reports in ${z.name}`:`${type}: ${item.title||item.text||'Report'}`);button.title=clustered?`${items.length} reports in ${z.name}`:(item.title||item.text||'Report');button.addEventListener('click',()=>clustered?onCluster(z.id):onItem(key));labels.append(button);markerLabels.push({key,zoneId:z.id,button,mesh:group});
    }
  }positionMarkers();invalidate();}
  function pick(event){const rect=canvas.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.intersectObjects(pickables,false)[0]?.object.userData;}
  const pointerDown=event=>{down={x:event.clientX,y:event.clientY};movement=0;};
  const pointerMove=event=>{if(down)movement=Math.hypot(event.clientX-down.x,event.clientY-down.y);if(down&&movement>5){canvas.style.cursor='grabbing';return;}const hit=pick(event);canvas.style.cursor=hit?'pointer':'grab';canvas.title=hit?.key?markerLabels.find(m=>m.key===hit.key)?.button.title||'Report':zones.find(z=>z.id===hit?.zone)?.name||'Drag to orbit';};
  const pointerUp=event=>{if(down&&movement<5){const hit=pick(event);if(hit?.cluster)onCluster(hit.cluster);else if(hit?.key)onItem(hit.key);else if(hit?.zone)onZone(hit.zone);}down=null;};
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);
  resize();
  return {
    setActivity,
    selectZone(id,frameCamera=true){selected=id;for(const[zid,mesh]of zoneMeshes)mesh.userData.highlight.visible=zid===id;const z=zones.find(z=>z.id===id);if(z&&frameCamera){cameraUntouched=false;transitionCamera(new Vector3(z.x,zoneY(id),z.z),Math.max(25,Math.min(45,z.width*1.5)));}invalidate();},
    selectItem(key){selectedItem=key;positionMarkers();invalidate();},
    setSeparated(value,instant=false){separated=value;const to=value?-14:-8;if(instant||reducedMotion){lower.position.y=to;positionMarkers();}else levelAnimation={start:performance.now(),from:lower.position.y,to};invalidate();},
    reset(){selected=null;selectedItem=null;cameraUntouched=true;highlightRing.visible=false;for(const mesh of zoneMeshes.values())mesh.userData.highlight.visible=false;if(reducedMotion){camera.position.copy(initialPosition());controls.target.set(0,-2,0);controls.update();}else cameraAnimation={start:performance.now(),from:camera.position.clone(),to:initialPosition(),targetFrom:controls.target.clone(),targetTo:new Vector3(0,-2,0)};invalidate();},
    getMetrics:()=>({...metrics,separated,idle:!raf,zoneCount:zones.length,markers:markerLabels.length,quality:mobile?'mobile-simplified':'full',antialias:renderer.getContext().getContextAttributes().antialias}),
    dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);observer.disconnect();themeObserver.disconnect();controls.dispose();document.removeEventListener('visibilitychange',onVisibility);canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',pointerUp);geometry.dispose();for(const g of mergedGeometry)g.dispose();pinGeometry.dispose();pinBase.dispose();ringGeometry.dispose();for(const m of materials)m.dispose();renderer.dispose();renderer.forceContextLoss();labels.remove();canvas.remove();}
  };
}
