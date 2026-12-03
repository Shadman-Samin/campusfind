// Scene geometry, materials and surroundings copied verbatim from dmcCampus.html.
import * as THREE from 'three';
import sceneAreas from './scene-areas.json';

// Every supplied landmark shares its report-area ID with the catalogue.
export const dmcZoneLayout = {
  'information-desk': { x: 0, y: 1, z: 122, width: 68, depth: 24 },
  'public-pickup': { x: 0, y: 1, z: 175, width: 25, depth: 40 },
  'outside-walkway': { x: 0, y: 1, z: 143, width: 370, depth: 17 },
  ...Object.fromEntries(sceneAreas.hospital.map(({ id, x, y, z, width, depth }) => [id, { x, y, z, width, depth }])),
};

export function buildDmcCampus(world, renderer, hemi, sun, fill) {
  const scene = new THREE.Group();
  scene.name = 'DMC supplied campus';
  world.add(scene);

const mat = (color, roughness=.86, metalness=0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = {
  ground: mat(0x87937d), lawn: mat(0x91a17e), lawn2: mat(0x9eaa87), asphalt: mat(0x343c3b), asphalt2: mat(0x48514e),
  pavement: mat(0xb7b6a8), concrete: mat(0xb9b7ac), concreteDark: mat(0x777f79), white: mat(0xe2dfd1), cream: mat(0xd9d2bf),
  hospital: mat(0xd4d4c8), academic: mat(0xc9c8bb), hostel: mat(0xd0c7b7), brick: mat(0xa76c50), red: mat(0x9e5c4a),
  glass: new THREE.MeshStandardMaterial({ color: 0x2e494c, roughness: .3, metalness: .16, emissive: 0x071315, emissiveIntensity: .16 }),
  glassBlue: new THREE.MeshStandardMaterial({ color: 0x73969a, roughness: .32, metalness: .25, emissive: 0x132326, emissiveIntensity: .1 }),
  trim: mat(0xeee9da), dark: mat(0x273437), roadLine: mat(0xd9d1b4), tree: mat(0x536f4f), tree2: mat(0x718c61), trunk: mat(0x75604a),
  metal: new THREE.MeshStandardMaterial({color:0x687875, roughness:.43, metalness:.6}), water: new THREE.MeshStandardMaterial({color:0x718f8e, roughness:.22, metalness:.12}),
  terracotta: mat(0x9c6a53), yellow: mat(0xd0aa62), blue: mat(0x476f81),
};

const campus = new THREE.Group(); scene.add(campus);
const contextGroup = new THREE.Group(); scene.add(contextGroup);
const vegetationGroup = new THREE.Group(); scene.add(vegetationGroup);
const labelGroup = new THREE.Group(); scene.add(labelGroup);
const roadGroup = new THREE.Group(); campus.add(roadGroup);
const landmarkGroups = [];
const landmarkData = [];
const collidable = [];
const yGround = 0.2;

function meshBox(w,h,d, material, x=0,y=0,z=0, parent=campus, cast=true, receive=true) {
  const obj = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), material);
  obj.position.set(x,y,z); obj.castShadow=cast; obj.receiveShadow=receive; parent.add(obj); return obj;
}
function addPlane(w,d,material,x,z,parent=campus,y=.02) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w,d), material); p.rotation.x=-Math.PI/2; p.position.set(x,y,z); p.receiveShadow=true; parent.add(p); return p;
}
function addRoad(x,z,w,d, parent=roadGroup, color=false) {
  const r=meshBox(w,.28,d,color?M.asphalt2:M.asphalt,x,.06,z,parent,false,true); return r;
}
function addRoadMark(x,z,w,d,rotation=0) {
  const m=meshBox(w,.025,d,M.roadLine,x,.215,z,roadGroup,false,false); m.rotation.y=rotation; return m;
}
function makeCanvasTexture(draw, width=512, height=128) {
  const c=document.createElement('canvas'); c.width=width; c.height=height; const ctx=c.getContext('2d'); draw(ctx,width,height);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t;
}
function addSign(parent, text, x, y, z, width=16, color='#245d69') {
  const texture=makeCanvasTexture((ctx,w,h)=>{
    ctx.fillStyle=color; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(255,255,255,.65)'; ctx.lineWidth=5; ctx.strokeRect(5,5,w-10,h-10);
    ctx.fillStyle='#ffffff'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='700 39px Arial';
    ctx.fillText(text.toUpperCase(),w/2,h/2, w-28);
  });
  const m=new THREE.Mesh(new THREE.PlaneGeometry(width,width*.25),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  m.position.set(x,y,z); parent.add(m); return m;
}
function addLabel(text, x, y, z, scale=1) {
  const texture=makeCanvasTexture((ctx,w,h)=>{
    ctx.clearRect(0,0,w,h); ctx.fillStyle='rgba(10,25,24,.86)';
    const r=16; ctx.beginPath(); ctx.moveTo(r,0); ctx.arcTo(w,0,w,h,r); ctx.arcTo(w,h,0,h,r); ctx.arcTo(0,h,0,0,r); ctx.arcTo(0,0,w,0,r); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(178,216,166,.65)'; ctx.lineWidth=3; ctx.stroke();
    ctx.fillStyle='#e8f2e7'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='600 34px Arial'; ctx.fillText(text,w/2,h/2,w-28);
  },512,92);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));
  sprite.position.set(x,y,z); sprite.scale.set(30*scale,5.4*scale,1); labelGroup.add(sprite); return sprite;
}
function addTree(x,z,scale=1) {
  const g=new THREE.Group(); g.position.set(x,0,z); g.scale.setScalar(scale);
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.45,.72,5.7,7),M.trunk); trunk.position.y=2.85; trunk.castShadow=false; g.add(trunk);
  const crown=new THREE.Mesh(new THREE.SphereGeometry(3.2,9,7),Math.sin(x*.31+z*.17)>.0?M.tree:M.tree2); crown.position.y=7.0; crown.scale.set(1,1.15,.94); crown.castShadow=false; crown.receiveShadow=false; g.add(crown);
  const crown2=new THREE.Mesh(new THREE.SphereGeometry(2.2,8,6),M.tree); crown2.position.set(1.6,7.6,.2); crown2.castShadow=false; g.add(crown2);
  vegetationGroup.add(g); return g;
}
function addLamp(x,z) {
  const g=new THREE.Group(); g.position.set(x,0,z);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.13,.19,6.8,7),M.metal); pole.position.y=3.4; g.add(pole);
  const arm=meshBox(1.7,.14,.14,M.metal,.75,6.4,0,g,false,false);
  const head=new THREE.Mesh(new THREE.BoxGeometry(.8,.25,.55),new THREE.MeshStandardMaterial({color:0xc8d7bc,emissive:0x273b29,emissiveIntensity:.3})); head.position.set(1.45,6.25,0); g.add(head); vegetationGroup.add(g);
}

function addWindowInstanced(group, positions, w=.95, h=1.45, depth=.16, material=M.glass) {
  if (!positions.length) return;
  const im=new THREE.InstancedMesh(new THREE.BoxGeometry(w,h,depth),material,positions.length);
  const dummy=new THREE.Object3D();
  positions.forEach((p,i)=>{ dummy.position.set(p.x,p.y,p.z); dummy.rotation.y=p.rot||0; dummy.updateMatrix(); im.setMatrixAt(i,dummy.matrix); });
  im.instanceMatrix.needsUpdate=true; im.castShadow=false; im.receiveShadow=false; group.add(im); return im;
}
function createBlock(opts) {
  const {name, category, description, x,z,w,d,floors=4, material=M.hospital, style='modern', height:customH, facts=[], note, icon='▦', label=true} = opts;
  const group=new THREE.Group(); group.position.set(x,0,z); group.userData.landmark={name,category,description,facts,note,icon,x,z,w,d,floors};
  const fh=customH ? customH/floors : (style==='colonial'?6.25:4.0);
  const h=fh*floors;
  // Ground plinth and main envelope
  meshBox(w+1.6,1.5,d+1.6,M.concrete,0,.85,0,group,true,true);
  meshBox(w,h,d,material,0,1.5+h/2,0,group,true,true);
  // Floor plates, cornice bands and roof parapet
  for(let f=1;f<floors;f++) meshBox(w+.75,.22,d+.75,style==='colonial'?M.trim:M.concreteDark,0,1.5+fh*f,0,group,false,true);
  meshBox(w+.9,.7,d+.9,style==='colonial'?M.trim:M.concreteDark,0,1.5+h+.25,0,group,false,true);
  // Window arrays on all elevations, arranged by floor
  const front=[], back=[], left=[], right=[];
  const cols=Math.max(3,Math.floor(w/(style==='colonial'?5.4:4.5)));
  const rows=Math.max(2,floors- (style==='colonial'?0:0));
  const gap=w/(cols+1);
  for(let f=0;f<rows;f++){
    const wy=1.8+fh*f+Math.min(1.3,fh*.24);
    for(let c=0;c<cols;c++){
      const wx=-w/2+gap*(c+1);
      front.push({x:wx,y:wy,z:d/2+.105}); back.push({x:wx,y:wy,z:-d/2-.105});
    }
    const sideCols=Math.max(2,Math.floor(d/5.1));
    for(let c=0;c<sideCols;c++){
      const wz=-d/2+(d/(sideCols+1))*(c+1);
      left.push({x:-w/2-.105,y:wy,z:wz,rot:Math.PI/2}); right.push({x:w/2+.105,y:wy,z:wz,rot:Math.PI/2});
    }
  }
  const winW=style==='colonial'?1.65:1.5, winH=style==='colonial'?2.25:1.65;
  addWindowInstanced(group,front,winW,winH,.12,style==='glass' ? M.glassBlue:M.glass);
  addWindowInstanced(group,back,winW,winH,.12,style==='glass' ? M.glassBlue:M.glass);
  addWindowInstanced(group,left,winW,winH,.12,M.glass);
  addWindowInstanced(group,right,winW,winH,.12,M.glass);
  // Vertical facade piers / fins give large blocks more scale and rhythm
  if(style==='modern' || style==='hospital' || style==='hostel') {
    const finMat=style==='hospital'?M.white:M.concrete;
    for(let c=0;c<=cols;c++){
      const fx=-w/2+(w/cols)*c;
      meshBox(.22,h+.35,.38,finMat,fx,1.5+h/2,d/2+.13,group,false,false);
    }
    meshBox(w+.7,.42,d+.55,M.white,0,2.0,0,group,false,false);
  }
  // Main entrance porch on the south-facing elevation (positive Z)
  const porchW=Math.min(12,w*.25);
  meshBox(porchW,1.0,4.8,M.white,0,3.1,d/2+2.15,group,true,true);
  for(let px of [-porchW*.42,porchW*.42]){
    const pillar=new THREE.Mesh(new THREE.BoxGeometry(.75,3.2,.75),M.trim); pillar.position.set(px,2.6,d/2+3.6); pillar.castShadow=true; group.add(pillar);
  }
  const door=meshBox(Math.min(4,porchW*.42),2.7,.17,M.dark,0,1.75,d/2+.13,group,false,false);
  if(style!=='utility') addSign(group,name,0,Math.min(h-1.5,fh*floors*.78)+1,d/2+.22,Math.min(w*.58,34),category==='Hospital'?'#245b68':'#536957');
  // Rooftop service cores, water tanks and small equipment
  if(floors>=4){
    meshBox(Math.min(15,w*.28),3.2,Math.min(12,d*.65),M.concreteDark,-w*.18,1.5+h+2.3,0,group,true,true);
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.7,2.5,12),M.concreteDark); tank.position.set(w*.26,1.5+h+1.8,-d*.18); group.add(tank);
  }
  campus.add(group); landmarkGroups.push(group); landmarkData.push(group.userData.landmark); collidable.push(group);
  if(label) addLabel(name,x,1.5+h+9,z,1.0);
  return group;
}

function createHistoricBuilding() {
  const x=48,z=-5,w=104,d=28,fh=6.25,h=fh*3;
  const group=new THREE.Group(); group.position.set(x,0,z);
  group.userData.landmark={name:'Historic Main Hospital Building',category:'Historic hospital',icon:'⌂',x,z,w,d,floors:3,
    description:'The landmark pre-1905 building began as the Bengal Secretariat and later became part of Dhaka University before serving as the teaching hospital of Dhaka Medical College. Its long pale façade, tall arched openings and central domed feature distinguish it from later hospital blocks.',
    facts:[['Origins','Built in 1904'],['Original use','Bengal Secretariat'],['DMC connection','Teaching hospital from 1946'],['Architecture','Colonial-era institutional'],['Model treatment','Long arcaded wings + central dome']],
    note:'The historic silhouette is based on published exterior photographs. The detailed façade and footprint are reconstructed illustratively.'};
  // stepped base, long wings and centre pavilion
  meshBox(w+4,1.7,d+4,M.concrete,-0, .95,0,group,true,true);
  meshBox(w,h,d,M.cream,0,1.8+h/2,0,group,true,true);
  // Central slightly taller entrance pavilion
  meshBox(31,h+4, d+1,M.white,0,1.8+(h+4)/2,0,group,true,true);
  // Wing roof cornices, horizontal string courses
  for(let y of [1.9+fh,1.9+fh*2,1.8+h]) meshBox(w+1.5,.65,d+1.4,M.trim,0,y,0,group,false,true);
  // Repeated dark arch-shaped ground-floor openings + upper windows, front/back
  const archShape=()=>{
    const s=new THREE.Shape(); s.moveTo(-.95,-1.55); s.lineTo(-.95,.15); s.bezierCurveTo(-.95,1.05,-.62,1.5,0,1.5); s.bezierCurveTo(.62,1.5,.95,1.05,.95,.15); s.lineTo(.95,-1.55); s.closePath(); return s;
  };
  const archGeo=new THREE.ShapeGeometry(archShape(),12);
  const archMat=new THREE.MeshStandardMaterial({color:0x263638,roughness:.5,side:THREE.DoubleSide});
  const columns=21;
  for(let i=0;i<columns;i++){
    const xx=-w/2+5.0+i*4.5;
    for(let side of [-1,1]){
      const a=new THREE.Mesh(archGeo,archMat); a.position.set(xx,6.0,side*(d/2+.12)); a.scale.set(1,1,1); if(side<0)a.rotation.y=Math.PI; group.add(a);
      const trim=new THREE.Mesh(new THREE.EdgesGeometry(archGeo),new THREE.LineBasicMaterial({color:0xeee5d1,transparent:true,opacity:.75})); trim.position.copy(a.position); trim.position.z+=side*.025; if(side<0)trim.rotation.y=Math.PI; group.add(trim);
      // Upper-level rectangular windows
      for(let f=1;f<=2;f++){
        const win=meshBox(1.8,2.45,.16,M.glass,xx,1.9+fh*f+1.7,side*(d/2+.13),group,false,false);
        if(side<0)win.rotation.y=0;
        meshBox(2.3,.22,.27,M.trim,xx,win.position.y+1.35,side*(d/2+.15),group,false,false);
      }
    }
  }
  // pilasters between arches, deep lower arcade impression
  for(let i=0;i<=columns;i++){
    const xx=-w/2+2.7+i*4.5;
    for(let side of [-1,1]){
      meshBox(.72,fh*2.9,.78,M.white,xx,1.9+h/2,side*(d/2+.05),group,false,false);
      meshBox(1.15,.42,1.12,M.trim,xx,2.1,side*(d/2+.06),group,false,false);
      meshBox(1.15,.42,1.12,M.trim,xx,1.9+h,side*(d/2+.06),group,false,false);
    }
  }
  // central portico, broad steps and pediment
  meshBox(27,1.3,9,M.concrete,0,1.1,d/2+4.1,group,false,true);
  for(let i=0;i<6;i++) meshBox(27,0.38,1.15,M.trim,0,.42+i*.36,d/2+7.1-i*.95,group,false,true);
  for(let xx of [-11,11]){
    const c=new THREE.Mesh(new THREE.CylinderGeometry(.85,.95,9.5,12),M.white); c.position.set(xx,6.5,d/2+5.8); c.castShadow=true; group.add(c);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,.55,12),M.trim); cap.position.set(xx,11.35,d/2+5.8); group.add(cap);
  }
  const ped=meshBox(30,2.3,1.2,M.white,0,12.3,d/2+5.7,group,false,true);
  // Dome: hemisphere with a low drum, lantern and finial
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(7.2,8.2,3,28),M.trim); drum.position.set(0,1.8+h+5,d*.03); drum.castShadow=true; group.add(drum);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(7.1,32,16,0,Math.PI*2,0,Math.PI/2),M.white); dome.position.set(0,1.8+h+6.4,d*.03); dome.castShadow=true; group.add(dome);
  const lantern=new THREE.Mesh(new THREE.CylinderGeometry(1.6,2.1,2.4,12),M.cream); lantern.position.set(0,1.8+h+13,d*.03); group.add(lantern);
  const finial=new THREE.Mesh(new THREE.ConeGeometry(.8,2.3,10),M.yellow); finial.position.set(0,1.8+h+15.2,d*.03); group.add(finial);
  // Smaller end pavilions and roof parapet
  for(let xx of [-48,48]){
    meshBox(13,5,31,M.white,xx,1.8+h+2.5,0,group,true,true);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(4,4,.7,20),M.trim); cap.position.set(xx,1.8+h+5.3,0); group.add(cap);
  }
  addSign(group,'Dhaka Medical College Hospital',0,14,d/2+.25,36,'#245b68');
  campus.add(group); landmarkGroups.push(group); landmarkData.push(group.userData.landmark); collidable.push(group);
  addLabel('Historic Main Hospital Building',x,1.8+h+23,z,1.08);
  return group;
}

function createAuditorium(x,z) {
  const g=new THREE.Group();g.position.set(x,0,z);
  g.userData.landmark={name:'Shaheed Dr. Shamsul Alam Khan Milon Auditorium',category:'Auditorium',icon:'▤',x,z,w:42,d:32,floors:2,
    description:'A large institutional auditorium used for seminars, academic events and co-curricular programmes. It is named after Shaheed Dr. Shamsul Alam Khan Milon.',facts:[['Seating','About 1,000'],['Inaugurated','27 November 1996'],['Use','Seminars & academic events']],note:'Massing is illustrative; exact auditorium footprint is not surveyed.'};
  meshBox(44,1.3,34,M.concrete,0,.85,0,g,true,true);meshBox(42,10,32,M.hostel,0,6.5,0,g,true,true);
  meshBox(44,1,34,M.white,0,12,0,g,false,true);
  meshBox(24,4,2,M.glassBlue,0,4.1,16.1,g,false,false);
  for(let xx of [-15,-7,7,15]) meshBox(.55,7,.6,M.trim,xx,6.5,16.2,g,false,false);
  meshBox(14,3,5,M.white,0,3,18.6,g,true,true);
  addSign(g,'Milon Auditorium',0,9,16.35,22,'#586c56');
  campus.add(g);landmarkGroups.push(g);landmarkData.push(g.userData.landmark);collidable.push(g);addLabel('Milon Auditorium',x,18,z,1);return g;
}

function createSportsGround(x,z) {
  const g=new THREE.Group();g.position.set(x,0,z);
  g.userData.landmark={name:'Student Sports Ground',category:'Open space',icon:'◉',x,z,w:76,d:53,floors:0,
    description:'Open recreational grounds associated with the student residential zone. The institutional prospectus describes football, cricket and several indoor and outdoor sports facilities at Dr. Fazle Rabbi Hall.',facts:[['Use','Football & cricket'],['Other facilities','Tennis, squash, basketball, gym'],['Setting','Student residential zone']],note:'The field shape and markings are representative, not a match to a surveyed sports plan.'};
  const field=addPlane(74,52,M.lawn2,0,0,g,.28);field.rotation.z=0;
  const lineMat=new THREE.MeshBasicMaterial({color:0xd4dfc5});
  const boundary=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-34,.4,-22),new THREE.Vector3(34,.4,-22),new THREE.Vector3(34,.4,22),new THREE.Vector3(-34,.4,22)]),lineMat);g.add(boundary);
  const mid=new THREE.Mesh(new THREE.RingGeometry(7.4,7.8,48),lineMat);mid.rotation.x=-Math.PI/2;mid.position.y=.42;g.add(mid);
  const goalMat=M.white;
  for(let side of [-1,1]){
    meshBox(.35,3,.35,goalMat,side*31,1.8,0,g,false,false);
    meshBox(.35,3,.35,goalMat,side*31,1.8,-7,g,false,false);
    meshBox(.3,.3,7,goalMat,side*31,3.2,-3.5,g,false,false);
  }
  campus.add(g);landmarkGroups.push(g);landmarkData.push(g.userData.landmark);collidable.push(g);addLabel('Student Sports Ground',x,8,z,1);return g;
}

function createPond(x,z) {
  const g=new THREE.Group();g.position.set(x,0,z);
  g.userData.landmark={name:'Campus Pond & Green Court',category:'Landscape',icon:'≈',x,z,w:25,d:17,floors:0,
    description:'A small water feature and planted open space included in the interpretive site layout, reflecting the pond and playground identified in a published overall DMCH campus plan.',facts:[['Landscape','Pond + planted edge'],['Setting','Internal campus open space']],note:'Waterbody dimensions and exact location are schematic.'};
  const basin=new THREE.Mesh(new THREE.CylinderGeometry(12.5,12.5,.8,40),M.concreteDark);basin.position.y=.25;g.add(basin);
  const water=new THREE.Mesh(new THREE.CircleGeometry(11.6,40),M.water);water.rotation.x=-Math.PI/2;water.position.y=.73;g.add(water);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(12,.55,8,48),M.trim);rim.rotation.x=Math.PI/2;rim.position.y=.78;g.add(rim);
  campus.add(g);landmarkGroups.push(g);landmarkData.push(g.userData.landmark);collidable.push(g);addLabel('Pond & Green Court',x,8,z,.92);return g;
}

// Campus base and perimeter
meshBox(372,.8,270,M.ground,0,-.45,0,campus,false,true);
addPlane(364,262,M.lawn,0,0,campus,.01);
// Perimeter access roads and internal circulation
addRoad(0,-143,430,16); addRoad(0,143,430,17); addRoad(-196,0,16,300); addRoad(196,0,16,300);
addRoad(0,95,300,10); addRoad(0,-18,292,9); addRoad(-82,0,9,226); addRoad(80,8,9,218);
addRoad(0,56,190,8); addRoad(35,-91,220,8); addRoad(-143,0,8,190);
// Main southern approach and entrance forecourt
addRoad(0,175,25,65); addRoad(0,125,70,24);
addPlane(68,24,M.pavement,0,122,campus,.25);
// Road markings / crosswalks at key junctions
for(let i=-4;i<=4;i++) addRoadMark(i*2.2,130,.9,8,0);
for(let i=-3;i<=3;i++) addRoadMark(-82+i*2.3,0,.8,5,0);
// Sidewalks and small planted islands
for(let z of [-143,143]){addRoadMark(0,z-4,370,.22,0);addRoadMark(0,z+4,370,.22,0);}
for(let x of [-196,196]){addRoadMark(x-4,0,.22,270,0);addRoadMark(x+4,0,.22,270,0);}

// Entrance gate on south side
const gate=new THREE.Group();gate.position.set(0,0,132);
gate.userData.landmark={name:'Main Hospital Entrance',category:'Campus gateway',icon:'⌑',x:0,z:132,w:36,d:9,floors:0,
 description:'The principal public approach to the teaching-hospital grounds, represented with a sign gantry, boundary piers and a broad vehicle/pedestrian entry.',facts:[['Access','Public and emergency traffic'],['Approach','South-side forecourt'],['Setting','Chankharpul / campus edge']],note:'The gate design is symbolic and not a measured reproduction of the present entrance.'};
for(let x of [-18,18]){
 meshBox(3,11,3,M.brick,x,5.7,0,gate,true,true);meshBox(4.5,1.2,4.5,M.trim,x,11.7,0,gate,false,true);
}
meshBox(38,2,3,M.blue,0,12.2,0,gate,true,true);addSign(gate,'Dhaka Medical College Hospital',0,12.2,1.65,32,'#245b68');
for(let x of [-10,10]){const b=meshBox(.38,7,.38,M.metal,x,3.8,5,gate,false,false);}
campus.add(gate);landmarkGroups.push(gate);landmarkData.push(gate.userData.landmark);collidable.push(gate);addLabel('Main Entrance',0,23,132,.95);

// Main historic hospital building and major clinical blocks
const historic=createHistoricBuilding();
createBlock({name:'New DMCH-2 Hospital Block',category:'Hospital',description:'A later multi-storey hospital block within the expanded clinical campus. The current institutional prospectus describes New DMCH-2 as a major part of the hospital bed capacity, distinct from the historic main building.',x:131,z:-37,w:43,d:27,floors:10,material:M.hospital,style:'hospital',icon:'✚',facts:[['Function','Inpatient hospital services'],['Form','Modern multi-storey block'],['Model','Expanded clinical zone']],note:'The model uses a generic hospital-block massing; current floor-by-floor occupancy is not asserted.'});
createBlock({name:'Emergency & Casualty Block',category:'Hospital',description:'A high-activity clinical access point for emergency and casualty services, shown close to the internal road network for direct ambulance circulation.',x:125,z:25,w:37,d:26,floors:6,material:M.white,style:'hospital',icon:'✚',facts:[['Function','Emergency & casualty'],['Access','Internal ambulance road'],['Model','Clinical block massing']],note:'Exact department footprints and access routing are approximate.'});
createBlock({name:'Burn & Plastic Surgery Unit',category:'Specialist hospital',description:'A specialist treatment facility represented as a separate clinical block. Official institutional material identifies a dedicated Burn and Plastic Surgery Unit within the hospital complex.',x:127,z:82,w:40,d:27,floors:7,material:M.hospital,style:'hospital',icon:'✚',facts:[['Function','Burn & plastic surgery'],['Type','Specialist treatment'],['Model','Separate clinical block']],note:'The building is shown as a standalone block for visual legibility; its precise present-day footprint may differ.'});
createBlock({name:'Outpatient Department',category:'Hospital',description:'An outpatient-facing clinical building and patient arrival zone connected to the hospital’s internal movement network.',x:66,z:75,w:43,d:22,floors:5,material:M.white,style:'hospital',icon:'✚',facts:[['Function','Outpatient services'],['Setting','Patient-facing clinical zone'],['Access','Internal road + forecourt']],note:'This is a generalized representation of the OPD massing.'});
createBlock({name:'Nuclear Medicine Centre',category:'Specialist facility',description:'A specialist medical facility included among the wider Dhaka Medical College campus facilities.',x:163,z:78,w:23,d:18,floors:4,material:M.academic,style:'modern',icon:'⌬',facts:[['Function','Nuclear medicine'],['Type','Specialist facility']],note:'Building placement and size are approximate.'});

// Academic cluster: present academic building, new academic facility and anatomy extension
createBlock({name:'Main Academic Building',category:'Academic',description:'The present Dhaka Medical College academic building, completed in 1956, houses administrative functions, the library and several pre-clinical and para-clinical departments. It is a different building from the older hospital structure.',x:-42,z:4,w:59,d:25,floors:4,material:M.cream,style:'modern',icon:'▤',facts:[['Completed','1955–56'],['Use','Administration & academic departments'],['Facilities','Library, reading room, departments'],['Distinct from','Historic Main Hospital Building']],note:'The broad academic façade is reconstructed as a simplified institutional block.'});
createBlock({name:'New Academic Building',category:'Academic',description:'A later six-storey teaching facility with lecture halls, classrooms, simulation and distance-learning spaces, supporting the medical college’s academic programme.',x:10,z:-64,w:42,d:24,floors:6,material:M.hospital,style:'modern',icon:'▤',facts:[['Height','6 storeys'],['Facilities','Lecture halls & classrooms'],['Special use','Simulation lab / distance learning']],note:'The new academic block is shown as a separate later structure.'});
createBlock({name:'Anatomy & Pathology Extension',category:'Academic',description:'An extension associated with the older academic building, including anatomy teaching, dissection facilities and departmental museums.',x:-31,z:52,w:29,d:18,floors:2,material:M.cream,style:'hostel',icon:'▤',facts:[['Use','Anatomy / pathology teaching'],['Facilities','Dissection hall & museums']],note:'The extension is generalized and not an exact architectural survey.'});

// Female student residence zone opposite the college building
createBlock({name:'Shaheed Prof. Dr. Abdul Alim Chowdhury Hall',category:'Female student hall',description:'The historic female students’ hall situated opposite the college building. The hall was built in 1952 and named in 1972 after Shaheed Professor Dr. Abdul Alim Chowdhury.',x:-70,z:-48,w:35,d:20,floors:4,material:M.hostel,style:'hostel',icon:'⌂',facts:[['Built','1952'],['Named','1972'],['Rooms','70 in the original hall'],['Accommodation','About 180 students']],note:'The older hall and adjacent newer accommodation are represented as separate volumes.'});
createBlock({name:'Shaheed Dr. Shamsul Alam Khan Milon Hall',category:'Female student hall',description:'A female student residence adjacent to Alim Chowdhury Hall. The hall was built in 1975 and named after Shaheed Dr. Shamsul Alam Khan Milon in 1991.',x:-25,z:-48,w:33,d:21,floors:5,material:M.hospital,style:'hostel',icon:'⌂',facts:[['Built','1975'],['Named','1991'],['Accommodation','About 340 students']],note:'This is the student-hall building, not the separate intern hostel also named after Dr. Milon.'});
createBlock({name:'New Female Hostel Block',category:'Female student hall',description:'A newer four-storey residential block associated with the female hostel area, adjacent to the older halls.',x:15,z:-48,w:29,d:19,floors:4,material:M.academic,style:'hostel',icon:'⌂',facts:[['Use','Female student accommodation'],['Form','Newer four-storey block']],note:'The block is shown generically to distinguish it from the two named halls.'});

// Bakshibazar residential and sports cluster
createBlock({name:'Shaheed Dr. Fazle Rabbi Hall',category:'Male student hall',description:'The male students’ hall in the Bakshibazar area. The original four-storey building dates to 1950–55 and was named in 1972 after Shaheed Professor Dr. Fazle Rabbi. The wider hall complex includes additional residential blocks and sports facilities.',x:-147,z:-58,w:36,d:22,floors:4,material:M.brick,style:'hostel',icon:'⌂',facts:[['Built','1950–1955'],['Named','1972'],['Original hall','134 rooms / about 400 students'],['Additional blocks','Three four-storey residential blocks']],note:'The model groups the hall and its associated residential blocks into a recognizable Bakshibazar zone.'});
createBlock({name:'Fazle Rabbi Hall — Residential Blocks',category:'Male student residence',description:'Additional four-storey accommodation blocks associated with Shaheed Dr. Fazle Rabbi Hall, represented around the residential courtyard.',x:-111,z:-60,w:25,d:18,floors:4,material:M.hostel,style:'hostel',icon:'⌂',facts:[['Form','Three associated blocks'],['Accommodation','About 250 additional students']],note:'Multiple blocks are consolidated into a simplified cluster.'});
createBlock({name:'Shaheed Dr. Milon Intern Hostel',category:'Intern doctors’ hostel',description:'The male intern doctors’ hostel built in 1974–75 in the Bakshibazar premises. It was named after Shaheed Dr. Shamsul Alam Khan Milon in 1991.',x:-151,z:5,w:32,d:19,floors:5,material:M.academic,style:'hostel',icon:'⌂',facts:[['Built','1974–75'],['Named','1991'],['Use','Male intern doctors’ accommodation'],['Capacity','About 200 persons']],note:'Kept distinct from the female student hall that shares Dr. Milon’s name.'});
createSportsGround(-112,-116);

// Nursing education and residential facilities
createBlock({name:'Nursing College / Institute',category:'Nursing education',description:'The nursing education zone within the wider DMCH campus, including the nursing institute building and teaching facilities.',x:-139,z:92,w:39,d:22,floors:4,material:M.academic,style:'modern',icon:'▤',facts:[['Use','Nursing education'],['Building','Four-storey institute form']],note:'The nursing institute is represented as one main teaching block.'});
createBlock({name:'Nursing Students’ Hostel',category:'Nursing residence',description:'Residential accommodation for nursing students, represented as a separate four-storey hall beside the nursing education zone.',x:-91,z:92,w:30,d:19,floors:4,material:M.hostel,style:'hostel',icon:'⌂',facts:[['Use','Nursing student residence'],['Form','Four-storey dormitory']],note:'Historic and present hostel footprints are not surveyed.'});
createAuditorium(-112,-13);
createPond(38,112);

// Small service structures and campus utility buildings
createBlock({name:'Administrative / Service Annex',category:'Support facility',description:'A small service and administration volume included to give the campus a more complete institutional grain.',x:175,z:-92,w:20,d:16,floors:3,material:M.concrete,style:'utility',icon:'▦',label:false,facts:[['Use','Administration / services']],note:'Illustrative supporting structure.'});
createBlock({name:'Staff & Intern Service Block',category:'Support facility',description:'A low-rise ancillary facility beside the hospital circulation network.',x:85,z:-104,w:28,d:17,floors:3,material:M.concrete,style:'utility',icon:'▦',label:false,facts:[['Use','Staff / service support']],note:'Illustrative supporting structure.'});

// A small language movement memorial garden at the north edge (Central Shaheed Minar shown beyond the site)
const memorial=new THREE.Group(); memorial.position.set(6,0,-155);
memorial.userData.landmark={name:'Central Shaheed Minar — North Edge Context',category:'Neighbouring landmark',icon:'✧',x:6,z:-155,w:34,d:20,floors:0,
 description:'The Central Shaheed Minar borders the northern edge of the Dhaka Medical College area. It is shown as a neighbouring landmark to orient the campus in its wider civic setting, not as a building inside the current hospital plot.',facts:[['Relationship','North of the campus'],['Significance','Language Movement memorial'],['Campus role','Neighbouring civic landmark']],note:'The monument is a simplified contextual massing and is outside the modeled campus boundary.'};
addPlane(44,30,M.pavement,0,0,memorial,.24);
const base=meshBox(33,1.4,12,M.white,0,.95,0,memorial,true,true);
for(let x of [-9,-3,3,9]){
 const slab=meshBox(1.5,17,1.8,M.white,x,9.8,0,memorial,true,true); slab.rotation.z=x===-9?-.12:x===9?.12:0;
}
meshBox(22,.8,3,M.white,0,18.7,0,memorial,false,false);
campus.add(memorial);landmarkGroups.push(memorial);landmarkData.push(memorial.userData.landmark);collidable.push(memorial);addLabel('Central Shaheed Minar · North',6,28,-155,1.05);

// Campus walls, low boundary piers and gates
for(let x=-182;x<=182;x+=18){
 if(Math.abs(x)<23) continue;
 meshBox(.8,2.5,.8,M.concreteDark,x,1.45,136,campus,false,false);
}
for(let z=-132;z<=132;z+=18){
 meshBox(.8,2.5,.8,M.concreteDark,-186,1.45,z,campus,false,false);
 meshBox(.8,2.5,.8,M.concreteDark,186,1.45,z,campus,false,false);
}
// Tree-lined streets, courtyards and planted medians
const treeSpots=[
 [-176,-121],[-164,-121],[-151,-121],[-138,-121],[-125,-121],[-25,-126],[-10,-126],[8,-126],[26,-126],[45,-126],[65,-126],[84,-126],[103,-126],[123,-126],[143,-126],[162,-126],
 [-177,121],[-160,121],[-142,121],[-123,121],[-105,121],[-86,121],[-66,121],[-45,121],[45,121],[65,121],[85,121],[105,121],[126,121],[147,121],[169,121],
 [-175,-95],[-175,-75],[-175,-48],[-175,-25],[-175,23],[-175,46],[-175,70],[-175,96],
 [175,-115],[175,-80],[175,-50],[175,-20],[175,13],[175,45],[175,75],[175,103],
 [-95,-82],[-75,-93],[-52,-94],[-17,-96],[12,-97],[47,-89],[70,-84],[95,-87],
 [-102,28],[-93,55],[-66,78],[-38,82],[-10,88],[18,92],[48,94],[75,102],[102,103],
 [20,-9],[6,17],[-9,35],[2,62],[47,46],[90,0],[156,45],[146,-73]
];
for(let i=0;i<treeSpots.length;i++) addTree(treeSpots[i][0],treeSpots[i][1],.75+(i%4)*.12);
// palms around the ceremonial approach
function addPalm(x,z,s=1){
 const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(s);
 const stem=new THREE.Mesh(new THREE.CylinderGeometry(.32,.52,10,8),M.trunk);stem.position.y=5;stem.castShadow=true;g.add(stem);
 for(let i=0;i<9;i++){
  const angle=i*Math.PI*2/9;const leaf=new THREE.Mesh(new THREE.ConeGeometry(.65,7,5),M.tree2);leaf.position.set(Math.cos(angle)*2.8,9.1+Math.sin(i*1.7)*.6,Math.sin(angle)*2.8);leaf.rotation.z=-Math.cos(angle)*.9;leaf.rotation.x=Math.sin(angle)*.8;g.add(leaf);
 }
 vegetationGroup.add(g);
}
for(let x of [-26,-18,-10,-2,6,14,22,30]) addPalm(x,113,.9);
for(let x of [-188,188]) for(let z of [-95,-48,0,48,95]) addLamp(x,z);
for(let z of [-117,-65,-15,42,91]) addLamp(0,z);

// Surrounding Dhaka urban fabric: compact mixed-use blocks, streets, rooftops and roadside commerce
const contextBuildings=[];
const cityPalette=[mat(0xc3b6a3),mat(0xb8b5a7),mat(0xc9c1ad),mat(0x9fa9a5),mat(0xd0c8b8),mat(0xb69d8a),mat(0xaab7b0)];
function cityBlock(x,z,w,d,floors,idx=0){
 const g=new THREE.Group();g.position.set(x,0,z);
 const h=floors*3.1;
 meshBox(w,h,d,cityPalette[idx%cityPalette.length],0,h/2,0,g,false,true);
 // dense horizontal window bands
 const cols=Math.max(2,Math.floor(w/4.3)), rows=floors;
 const front=[];const back=[];
 for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
  const xx=-w/2+(w/(cols+1))*(c+1); const yy=2+r*3.1;
  front.push({x:xx,y:yy,z:d/2+.08});back.push({x:xx,y:yy,z:-d/2-.08});
 }
 addWindowInstanced(g,front,1.15,1.05,.1,M.glass);addWindowInstanced(g,back,1.15,1.05,.1,M.glass);
 meshBox(w+.8,.65,d+.8,M.concreteDark,0,h+.3,0,g,false,true);
 if(floors>=6){meshBox(w*.22,2.5,d*.3, M.concreteDark,-w*.16,h+1.5,0,g,true,true);}
 contextGroup.add(g);contextBuildings.push(g);
}
// Wide city roads outside the campus boundary
const cityRoadMat=M.asphalt;
meshBox(640,.3,22,cityRoadMat,0,-.02,166,contextGroup,false,true);
meshBox(22,.3,600,cityRoadMat,216,-.02,0,contextGroup,false,true);
meshBox(600,.3,22,cityRoadMat,0,-.02,-168,contextGroup,false,true);
meshBox(22,.3,600,cityRoadMat,-216,-.02,0,contextGroup,false,true);
// North-west / west / east / south perimeter buildings in irregular Dhaka clusters
let seed=31;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
for(let side=0;side<4;side++){
 for(let i=0;i<18;i++){
  let x,z;
  if(side===0){x=-286+i*34+(rand()-.5)*9;z=-225-rand()*50;}
  if(side===1){x=-286+i*34+(rand()-.5)*10;z=220+rand()*55;}
  if(side===2){x=225+rand()*55;z=-180+i*22+(rand()-.5)*8;}
  if(side===3){x=-225-rand()*55;z=-180+i*22+(rand()-.5)*8;}
  const w=12+rand()*10,d=11+rand()*12,f=2+Math.floor(rand()*7);
  cityBlock(x,z,w,d,f,Math.floor(rand()*cityPalette.length));
 }
}
// Street-side small shops, kiosks and parked vehicles
const shopMat=mat(0xb77e59);
for(let i=0;i<12;i++){
 const x=-172+i*30; const z=154;
 const sh=meshBox(11,4,7,shopMat,x,2.1,z,contextGroup,true,true);
 meshBox(10,1.2,.24,M.blue,x,2.4,z+3.65,contextGroup,false,false);
}
const vehicleMats=[mat(0xd0d2c7),mat(0x476d78),mat(0xc18c58),mat(0x555b5a),mat(0xb5b1a4)];
function addVehicle(x,z,rot=0,type='car'){
 const g=new THREE.Group();g.position.set(x,.1,z);g.rotation.y=rot;
 const isBus=type==='bus';const L=isBus?11:5.5,W=isBus?2.7:2.35,H=isBus?3.3:1.8;
 meshBox(L,H,W,vehicleMats[Math.floor(rand()*vehicleMats.length)],0,H/2,0,g,true,true);
 meshBox(L*.72,H*.42,.07,M.glass,0,H*.72,W/2+.04,g,false,false);
 if(!isBus){for(let side of [-1,1])for(let xx of [-1.7,1.7]){const wh=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.25,12),M.dark);wh.rotation.z=Math.PI/2;wh.position.set(xx,.4,side*W*.45);g.add(wh);}}
 contextGroup.add(g);
}
for(let i=0;i<11;i++) addVehicle(-100+i*19,158,0,i%5===0?'bus':'car');
for(let i=0;i<5;i++) addVehicle(210,-95+i*39,Math.PI/2,'car');
for(let i=0;i<6;i++) addVehicle(-210,-95+i*35,Math.PI/2,'car');

// Selected-object ground ring
const selectionRing=new THREE.Mesh(new THREE.RingGeometry(7.5,8.15,64),new THREE.MeshBasicMaterial({color:0xb8e3a7,transparent:true,opacity:.9,side:THREE.DoubleSide}));
selectionRing.rotation.x=-Math.PI/2;selectionRing.position.y=.55;selectionRing.visible=false;scene.add(selectionRing);

// Connect existing report areas to the supplied surfaces without changing them.
const reportLandmarks = Object.fromEntries(sceneAreas.hospital.map(zone => [zone.model_id, zone.id]));
const pickables = [];
for (const group of landmarkGroups) {
  group.traverse(object => {
    if (!object.isMesh) return;
    object.userData.zone = reportLandmarks[group.userData.landmark.name];
    pickables.push(object);
  });
}
const resources = { geometries: new Set(), materials: new Set(), textures: new Set(), instances: new Set() };
let modelTriangles = 0;
scene.traverse(object => {
  if (object.geometry) resources.geometries.add(object.geometry);
  if (object.isInstancedMesh) resources.instances.add(object);
  if (object.isMesh) modelTriangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3 * (object.isInstancedMesh ? object.count : 1);
  for (const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) {
    resources.materials.add(material);
    for (const value of Object.values(material)) if (value?.isTexture) resources.textures.add(value);
  }
});
return {
  pickables, modelTriangles, surroundings: 'supplied-dhaka',
  contextBuildings: contextBuildings.length, landmarkCount: landmarkGroups.length,
  selectLandmark(data) {
    selectionRing.visible = Boolean(data);
    if (!data) return;
    selectionRing.position.set(data.x, .58, data.z);
    selectionRing.scale.set(Math.max(1, (data.w || data.width || 18) / 18), Math.max(1, (data.d || data.depth || 18) / 18), 1);
  },
  setDusk(isNight) {
    hemi.intensity = isNight ? .45 : 2.1;
    sun.intensity = isNight ? .24 : 3.0;
    fill.intensity = isNight ? .18 : .8;
    renderer.toneMappingExposure = isNight ? .72 : 1.08;
    M.glass.emissive.setHex(isNight ? 0x688c7c : 0x071315);
    M.glass.emissiveIntensity = isNight ? .65 : .16;
    M.glassBlue.emissive.setHex(isNight ? 0x527b89 : 0x132326);
    M.glassBlue.emissiveIntensity = isNight ? .45 : .1;
  },
  dispose() {
    scene.removeFromParent();
    for (const mesh of resources.instances) mesh.dispose();
    for (const geometry of resources.geometries) geometry.dispose();
    for (const material of resources.materials) material.dispose();
    for (const texture of resources.textures) texture.dispose();
  },
};
}
