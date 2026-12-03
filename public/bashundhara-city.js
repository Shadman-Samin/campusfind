// Geometry, materials and Panthapath surroundings from the supplied bashundharaCity.html.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Display positions connect existing report areas to the supplied architecture.
// They are orientation aids; database coordinates and provenance stay unchanged.
export const bashundharaZoneLayout = {
  'public-entry': { x: 0, y: 11.15, z: -1.2, width: 30, depth: 6.1 },
  'shopping-floors': { x: -28, y: 21.8, z: 9, width: 18, depth: 12 },
  'information-desk': { x: 21, y: .2, z: -5, width: 9, depth: 7 },
  'public-pickup': { x: -71, y: 4.1, z: -14.2, width: 14, depth: 5 },
  'outside-walkway': { x: -27, y: .5, z: -14.7, width: 27, depth: 3.4 },
};

export function buildBashundharaCity(world, renderer, hemi, sun, fill) {
  const scene = new THREE.Group();
  scene.name = 'Bashundhara City supplied model';
  world.add(scene);

const mats = {};
function material(name,color,roughness=.55,metalness=.12,extra={}){
  if(mats[name]) return mats[name];
  mats[name]=new THREE.MeshStandardMaterial({color,roughness,metalness,...extra}); return mats[name];
}
const MAT={
  ground:material('ground',0x68736f,.94), concrete:material('concrete',0xa8a69d,.9),
  mall:material('mall',0xc7c2b6,.5,.3), pale:material('pale',0xd6d0c2,.48,.22),
  warm:material('warm',0xb68b6b,.54,.25), copper:material('copper',0x875d49,.43,.48),
  dark:material('dark',0x29353b,.52,.25), glass:material('glass',0x57969b,.2,.68,{transparent:true,opacity:.76,side:THREE.DoubleSide}),
  glassDark:material('glassDark',0x284b55,.19,.58,{transparent:true,opacity:.86}),
  glassLit:material('glassLit',0xb8c8bd,.25,.35,{emissive:0x5a6c66,emissiveIntensity:.18}),
  steel:material('steel',0x727e82,.32,.78), steelLight:material('steelLight',0xb4b8b3,.31,.64),
  asphalt:material('asphalt',0x303b40,.98,0), line:material('line',0xe8e7dc,.82,0),
  sidewalk:material('sidewalk',0xbab7ac,.86,0), white:material('white',0xe6e0d5,.4,.15),
  red:material('red',0x9d4d39,.42,.25), foliage:material('foliage',0x385c47,.95,0),
  trunk:material('trunk',0x5a4435,.95,0), black:material('black',0x171c1d,.6,.1),
  warmLight:material('warmLight',0xffd39b,.35,.1,{emissive:0xffa74d,emissiveIntensity:.8}),
  coolLight:material('coolLight',0x8ad1e5,.3,.1,{emissive:0x45b3db,emissiveIntensity:.65})
};
function box(parent,x,y,z,w,h,d,mat,opts={}){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
  mesh.position.set(x,y,z); mesh.castShadow=opts.castShadow!==false; mesh.receiveShadow=opts.receiveShadow!==false;
  if(opts.rx) mesh.rotation.x=opts.rx; if(opts.ry) mesh.rotation.y=opts.ry; if(opts.rz) mesh.rotation.z=opts.rz;
  parent.add(mesh); return mesh;
}
function cyl(parent,x,y,z,rTop,rBot,h,mat,segments=20,opts={}){
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBot,h,segments,1,!!opts.open),mat);
  mesh.position.set(x,y,z); mesh.castShadow=opts.castShadow!==false; mesh.receiveShadow=true; parent.add(mesh); return mesh;
}
function sphere(parent,x,y,z,sx,sy,sz,mat,segments=16){
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,segments,Math.max(8,segments>>1)),mat);
  mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); mesh.castShadow=true; parent.add(mesh); return mesh;
}
function line3(parent,points,mat,r=.06,closed=false){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),closed,'catmullrom',.35);
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(12,points.length*6),r,7,closed),mat); parent.add(mesh); return mesh;
}
function makeTextTexture(text,opts={}){
  const c=document.createElement('canvas'); c.width=opts.width||1024; c.height=opts.height||256;
  const ctx=c.getContext('2d');
  ctx.clearRect(0,0,c.width,c.height);
  if(opts.bg){ctx.fillStyle=opts.bg;ctx.fillRect(0,0,c.width,c.height)}
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`${opts.weight||700} ${opts.fontSize||112}px ${opts.font||'Arial, sans-serif'}`;
  ctx.fillStyle=opts.color||'#f7f2e8';
  if(opts.shadow){ctx.shadowColor='rgba(0,0,0,.7)';ctx.shadowBlur=14;ctx.shadowOffsetY=5}
  ctx.fillText(text,c.width/2,c.height/2,c.width*.92);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;return tex;
}
function sign(parent,text,x,y,z,w,h,opts={}){
  const tex=makeTextTexture(text,opts);
  const m=new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide,depthWrite:false});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);mesh.position.set(x,y,z);if(opts.ry)mesh.rotation.y=opts.ry;parent.add(mesh);return mesh;
}

// -----------------------------------------------------------------------------
// Site and Panthapath street plan
// -----------------------------------------------------------------------------
const site=new THREE.Group();scene.add(site);
box(site,0,-.7,13,500,1.4,230,MAT.ground,{castShadow:false});
// Mall forecourt and entrance apron
box(site,0,.02,-5,92,.12,16,MAT.sidewalk);
box(site,0,.09,-9,80,.08,7,MAT.concrete);
// Main road: broad multi-lane carriageway, parallel to the facade
box(site,0,-.02,-30,340,.18,25,MAT.asphalt,{castShadow:false});
// Lane separators and road edges
for(let x=-160;x<165;x+=12){box(site,x,.09,-24.7,6,.025,.16,MAT.line,{castShadow:false});box(site,x,.09,-35.3,6,.025,.16,MAT.line,{castShadow:false});}
box(site,0,.1,-30,340,.025,.22,material('medianline',0xd4bd8d,.6),{castShadow:false});
for(let x=-160;x<165;x+=12){box(site,x,.10,-30,.16,.025,1.15,MAT.line,{castShadow:false});}
// Kerbs and sidewalks
box(site,0,.2,-17.2,340,.4,.55,MAT.concrete);
box(site,0,.2,-42.9,340,.4,.55,MAT.concrete);
box(site,0,.21,-15.0,340,.42,3.4,MAT.sidewalk);
box(site,0,.21,-45.5,340,.42,4.7,MAT.sidewalk);
// Tactile paver strips
for(let x=-155;x<155;x+=.9){box(site,x,.435,-16.2,.47,.018,.16,material('tactile',0x9b8069,.8),{castShadow:false});}
// Crosswalk at central approach
for(let i=0;i<12;i++)box(site,-8+i*1.45,.105,-30,0.78,.028,5.4,MAT.white,{castShadow:false});
// Plaza paving grid
for(let x=-43;x<=43;x+=4)box(site,x,.13,-6,.055,.02,12,material('paveLine',0xaaa79e,.9),{castShadow:false});
for(let z=-11;z<=0;z+=3)box(site,0,.132,z,86,.02,.045,material('paveLine2',0xaaa79e,.9),{castShadow:false});

// -----------------------------------------------------------------------------
// Main Bashundhara City podium — 8 level retail massing
// -----------------------------------------------------------------------------
const mall=new THREE.Group();site.add(mall);
// Lower plinth and main podium volumes
box(mall,0,1.35,18.6,78,2.7,32,MAT.dark);
box(mall,0,11.7,18.6,78,18,32,MAT.mall);
// Slightly recessed central frontage, side shoulders and roof parapet
box(mall,-27,12.2,2.25,24,17,1.05,MAT.pale);
box(mall,27,12.2,2.25,24,17,1.05,MAT.pale);
box(mall,0,20.65,18.6,79.4,.75,33.4,MAT.steelLight);
// Side wings with restrained stepped shoulders
box(mall,-35,14.6,18.5,7,2.8,31,MAT.pale);
box(mall,35,14.6,18.5,7,2.8,31,MAT.pale);
// Horizontal facade bands / floor plates across front
for(let f=0;f<=8;f++){
  const y=2.8+f*2.22;
  box(mall,0,y,2.02,78.6,.22,.62,f%2?MAT.steelLight:MAT.warm);
  // thin dark shadow gap
  if(f<8)box(mall,0,y-.24,2.05,77.5,.045,.65,MAT.dark,{castShadow:false});
}
// Front glazing and shop bays, 8 levels
const frontGlass=material('frontGlass',0x477c83,.22,.62,{transparent:true,opacity:.8});
const windowDark=material('windowDark',0x1d3036,.23,.4);
for(let floor=0;floor<8;floor++){
  const y=3.9+floor*2.22;
  for(let bay=0;bay<14;bay++){
    const x=-35.1+bay*5.4;
    // Glass shopfront / ribbon window
    const h=floor===0?1.55:1.12;
    box(mall,x,y,1.83,4.35,h,.13,floor===0?MAT.glassLit:frontGlass,{castShadow:false});
    // Mullions
    box(mall,x-2.18,y,1.72,.09,h+.12,.17,MAT.steel,{castShadow:false});
    box(mall,x+2.18,y,1.72,.09,h+.12,.17,MAT.steel,{castShadow:false});
    // subtle warm spandrel panels
    if(floor>0)box(mall,x,y+(.82),1.84,4.38,.22,.15,floor%3===0?MAT.warm:MAT.pale,{castShadow:false});
  }
}
// Strong vertical facade piers and corner framing
for(let x=-37.2;x<=37.3;x+=10.8)box(mall,x,11.6,1.88,.28,17.4,.48,MAT.steelLight);
// Lower shopfront dark fascia and display lettering
box(mall,0,2.8,1.58,74,.48,.5,MAT.copper);
for(let x=-31;x<=31;x+=10.4){
  box(mall,x,3.12,1.48,8.2,.07,.12,MAT.warmLight,{castShadow:false});
}
// Corner curves on retail podium (quarter-cylinder architectural returns)
for(const side of [-1,1]){
  const curve=new THREE.Mesh(new THREE.CylinderGeometry(2.9,2.9,18,24,1,true,side===-1?Math.PI/2:Math.PI*1.5,Math.PI/2),MAT.pale);
  curve.position.set(side*37.8,11.5,4.2);curve.castShadow=true;curve.receiveShadow=true;mall.add(curve);
}
// Retail roof terrace, mechanical parapets and roof plant
box(mall,0,21.4,18.6,79,.65,33.5,MAT.pale);
for(let x=-37;x<=37;x+=5){box(mall,x,21.95,2.5,.13,.75,.25,MAT.steel);}
// Roof service blocks
box(mall,-27,23.1,22,13,2.9,10,MAT.mall);
box(mall,-27,24.65,22,13,.18,10,MAT.steelLight);
box(mall,30,22.8,25,10,2.3,8,MAT.pale);
// rooftop screen ribs
for(let x=-32;x<=-22;x+=2.2)box(mall,x,23.1,16,.11,2.9,.12,MAT.steel);

// -----------------------------------------------------------------------------
// Tower — upper corporate block, setbacks and glazed curved corner
// -----------------------------------------------------------------------------
const tower=new THREE.Group();site.add(tower);
// rear tower body (overall complex reads as a 19-storey landmark)
box(tower,15,39.1,22.7,25,35.4,21.5,MAT.pale);
box(tower,15,57.2,22.7,21.8,1.0,18.6,MAT.steelLight);
// stepped upper crown
box(tower,13.5,55.4,22.5,20.7,3.1,18.1,MAT.mall);
box(tower,13.5,57.25,22.5,19.8,.26,17.3,MAT.steel);
// Vertical recessed window slot on tower's left wall
box(tower,2.05,40.1,11.82,1.0,28.2,.22,windowDark);
for(let y=27;y<54;y+=3.25)box(tower,2.0,y,11.65,1.05,.12,.45,MAT.steelLight);
// Tower front: floor-to-floor glass windows between warm stone piers
for(let floor=0;floor<12;floor++){
  const y=25.5+floor*2.72;
  box(tower,15,y,11.78,21.2,1.57,.22,frontGlass,{castShadow:false});
  box(tower,15,y-1.0,11.65,24.8,.16,.55,MAT.warm);
  for(let bay=0;bay<7;bay++)box(tower,5.2+bay*3.22,y,11.5,.10,1.65,.28,MAT.steel,{castShadow:false});
}
for(let x=3.4;x<=26.8;x+=5.85)box(tower,x,40.5,11.55,.38,30,.45,MAT.pale);
// Right wall vertical glazing slots
for(let floor=0;floor<11;floor++){
  const y=26.8+floor*2.65;
  for(let bay=0;bay<4;bay++)box(tower,27.72,y,14.8+bay*4.2, .20,1.55,2.6,frontGlass,{castShadow:false});
}
// Signature cylindrical / curved glazed tower volume on the street-facing side
const cylX=27.2,cylZ=8.7,cylY=39.7,cylH=34.5,cylR=7.25;
const curvedGlass=new THREE.Mesh(new THREE.CylinderGeometry(cylR,cylR,cylH,48,1,false),material('curvedGlass',0x5d9da1,.18,.63,{transparent:true,opacity:.76,side:THREE.DoubleSide}));
curvedGlass.position.set(cylX,cylY,cylZ);curvedGlass.castShadow=true;tower.add(curvedGlass);
// Cylinder's slim vertical curtain-wall mullions and floor rings
for(let i=0;i<32;i++){
  const a=i/32*Math.PI*2;
  const x=cylX+Math.cos(a)*(cylR+.03),z=cylZ+Math.sin(a)*(cylR+.03);
  const mullion=box(tower,x,cylY,z,.075,cylH,.075,MAT.steelLight,{castShadow:false});
  mullion.rotation.y=-a;
}
for(let f=0;f<=13;f++){
  const y=22.5+f*2.65;
  const ring=new THREE.Mesh(new THREE.TorusGeometry(cylR+.06,.11,5,64),MAT.steelLight);
  ring.rotation.x=Math.PI/2;ring.position.set(cylX,y,cylZ);tower.add(ring);
}
// Curved tower cap / rooftop drum
cyl(tower,cylX,57.4,cylZ,7.45,7.45,1.1,MAT.steelLight,48);
cyl(tower,cylX,58.05,cylZ,6.9,6.9,.25,MAT.copper,48);
// rooftop antenna / mechanical details
cyl(tower,15,59.1,22.5,2.7,3.2,2.3,MAT.steel,24);
cyl(tower,15,60.8,22.5,.18,.28,1.25,MAT.steel,12);
for(let x=8;x<=22;x+=3.5)box(tower,x,58.1,31.9,.7,1.3,.35,MAT.dark);
// Side-edge warm vertical striping
for(let x=2.8;x<28;x+=8.2)box(tower,x,40.2,11.15,.13,30,.12,MAT.copper);

// -----------------------------------------------------------------------------
// Central atrium: glazed vaulted dome / steel space-frame
// -----------------------------------------------------------------------------
const domeGroup=new THREE.Group();site.add(domeGroup);
const domeX=-10,domeY=22.1,domeZ=17.2,domeRX=14.2,domeRY=8.2,domeRZ=10.5;
const domeGlassMat=material('domeGlass',0x78aeb0,.25,.42,{transparent:true,opacity:.31,side:THREE.DoubleSide,metalness:.48});
const domeGeo=new THREE.SphereGeometry(1,36,18,0,Math.PI*2,0,Math.PI/2);
const dome=new THREE.Mesh(domeGeo,domeGlassMat);dome.scale.set(domeRX,domeRY,domeRZ);dome.position.set(domeX,domeY,domeZ);dome.castShadow=true;domeGroup.add(dome);
const ribMat=material('rib',0xb8bcb5,.27,.8);
// Meridian ribs over dome
for(let i=0;i<20;i++){
  const a=i/20*Math.PI*2;
  const pts=[];
  for(let j=0;j<=18;j++){
    const t=j/18*Math.PI/2;
    pts.push([domeX+domeRX*Math.sin(t)*Math.cos(a),domeY+domeRY*Math.cos(t),domeZ+domeRZ*Math.sin(t)*Math.sin(a)]);
  }
  line3(domeGroup,pts,ribMat,.085);
}
// Horizontal latitude hoops
for(let j=1;j<=5;j++){
  const t=j/6*Math.PI/2;const pts=[];
  for(let i=0;i<=64;i++){const a=i/64*Math.PI*2;pts.push([domeX+domeRX*Math.sin(t)*Math.cos(a),domeY+domeRY*Math.cos(t),domeZ+domeRZ*Math.sin(t)*Math.sin(a)]);}
  line3(domeGroup,pts,ribMat,.065,true);
}
// Dome base ring
const domeBase=new THREE.Mesh(new THREE.TorusGeometry(11.8,.2,8,72),MAT.steelLight);domeBase.rotation.x=Math.PI/2;domeBase.position.set(domeX,domeY,domeZ);domeGroup.add(domeBase);

// -----------------------------------------------------------------------------
// Grand front entry — broad stair, canopy, glazing, sign
// -----------------------------------------------------------------------------
// Main entry portal frame and curtain wall
box(site,0,5.55,1.3,25,8.7,.72,MAT.steel);
box(site,0,5.7,1.72,23,8.15,.12,material('entryGlass',0x1f4148,.2,.52,{transparent:true,opacity:.84}));
for(let x=-10;x<=10;x+=2.5)box(site,x,5.7,1.58,.1,8.15,.17,MAT.steelLight);
box(site,0,9.95,1.42,25,.32,.8,MAT.pale);
// Canopy slab with curved leading edge
box(site,0,10.55,-1.15,30,1.05,6.1,MAT.steelLight);
box(site,0,10.0,-1.15,29.2,.12,5.8,MAT.dark);
// Canopy front fascia: copper trim and warm soffit
box(site,0,10.65,-4.12,30,.5,.25,MAT.copper);
box(site,0,10.02,-1.1,26,.12,5.2,material('soffit',0xd0b99d,.55,.12));
// Curved arch ribs at canopy edges
for(const x of [-13,-9,9,13]){
  line3(site,[[x,10.2,1.7],[x,12.0,.0],[x,11.5,-2.8],[x,10.85,-4.0]],MAT.steel,.11);
}
// Entrance stairs — 7 broad tiers
for(let i=0;i<7;i++){
  const z=-9.2+i*.73; const y=.24+i*.28;
  box(site,0,y,z,29-i*.22,.38,.78,MAT.pale);
  box(site,0,y+.2,z-.37,29-i*.22,.035,.06,MAT.steelLight,{castShadow:false});
}
// Accessible ramp edges and handrails
for(const s of [-1,1]){
  box(site,s*16,1.1,-6.8,2.1,1.6,6.8,MAT.concrete);
  line3(site,[[s*14.4,1.1,-3.1],[s*14.4,1.65,-5.0],[s*14.4,2.4,-9.5]],MAT.steel,.065);
  for(let k=0;k<4;k++)cyl(site,s*14.4,1.25+k*.35,-3.7-k*1.5,.055,.055,.65,MAT.steel,8);
}
// Main illuminated sign and secondary vertical name blades
box(site,0,13.25,-4.25,31,2.0,.45,MAT.dark);
sign(site,'BASHUNDHARA CITY',0,13.25,-4.5,28.6,1.45,{color:'#f8ead4',fontSize:104,weight:800,shadow:true});
box(site,-17.5,8.2,1.05,1.2,5.5,.6,MAT.copper);
sign(site,'CITY',-17.5,8.25,.72,.84,2.8,{color:'#f4e5ca',fontSize:120,ry:0});
// Glass display fins around the atrium / side entrance
for(let s of [-1,1]){
  for(let j=0;j<4;j++){
    const x=s*(20+j*2.0);
    box(site,x,7.3,2.0,.11,9.5,.25,MAT.steelLight);
  }
}

// Storefront signs across podium; deliberately generic, no invented real tenants
const storeNames=['FASHION','ELECTRONICS','LIFESTYLE','BOOKS','DINING','MARKET'];
for(let i=0;i<storeNames.length;i++){
  const x=-29+i*11.6;
  box(site,x,4.0,1.34,8.8,.62,.12,material('storeSign'+i,i%2?0x6a5246:0x334c54,.4,.28));
  sign(site,storeNames[i],x,4.0,1.255,7.6,.38,{color:'#f1eadd',fontSize:74,weight:700});
}

// -----------------------------------------------------------------------------
// Surrounding Dhaka commercial blocks — varied height, rooftop equipment
// -----------------------------------------------------------------------------
let contextBuildings = 0;
function contextBuilding(x,z,w,d,h,seed=1){
  contextBuildings++;
  const g=new THREE.Group();site.add(g);
  const palette=[0xbab6aa,0x9faaa8,0xc2b7a4,0x8a9699,0xb1a99a,0x9eaaa7];
  const base=material('ctx'+seed,palette[seed%palette.length],.72,.14);
  box(g,x,h/2,z,w,h,d,base);
  box(g,x,h+.3,z,w+.7,.6,d+.7,MAT.steelLight);
  // vertical glass strips on the front (south) face
  const floors=Math.max(3,Math.floor(h/2.7));
  for(let f=0;f<floors;f++){
    const y=1.6+f*2.65;
    for(let b=0;b<Math.floor(w/2.3);b++){
      const xx=x-w/2+1.25+b*2.3;
      box(g,xx,y,z-d/2-.035,1.28,1.25,.09,seed%2?frontGlass:MAT.glassDark,{castShadow:false});
      box(g,xx,y-.75,z-d/2-.08,1.55,.1,.12,MAT.pale,{castShadow:false});
    }
  }
  // rooftop water tanks / lift machine room
  box(g,x,h+1.45,z,w*.35,2.3,d*.32,MAT.concrete);
  for(let i=0;i<2;i++)cyl(g,x-w*.25+i*w*.5,h+1.0,z,1.15,1.15,1.8,MAT.steel,16);
  return g;
}
contextBuilding(-88,37,29,24,28,2);
contextBuilding(-58,49,22,22,36,3);
contextBuilding(64,43,29,26,40,4);
contextBuilding(95,57,27,24,31,5);
contextBuilding(-105,-2,19,18,18,1);
contextBuilding(110,-1,23,21,24,6);
contextBuilding(-50,80,24,22,48,4);
contextBuilding(-14,78,27,24,34,2);
contextBuilding(45,84,32,25,45,3);
contextBuilding(86,91,22,22,52,5);
// distant low-rise silhouettes / skyline
for(let i=0;i<18;i++){
  contextBuildings++;
  const x=-160+i*18.3;const h=12+(i*17%23);const w=12+(i*7%8);
  const b=box(site,x,h/2,115+(i%3)*8,w,h,14,material('far'+i,[0x87999c,0x9eaaa6,0xa7a9a1][i%3],.85,.05));
}

// -----------------------------------------------------------------------------
// Street trees, palms, lighting, sign poles, utility details
// -----------------------------------------------------------------------------
function tree(x,z,scale=1,palm=false){
  const g=new THREE.Group();site.add(g);g.position.set(x,0,z);g.scale.setScalar(scale);
  cyl(g,0,2.0,0,.28,.43,4,MAT.trunk,9);
  if(palm){
    sphere(g,0,4.2,0,.55,.6,.55,MAT.foliage,10);
    for(let i=0;i<9;i++){
      const a=i/9*Math.PI*2;
      const p0=new THREE.Vector3(0,4.15,0),p1=new THREE.Vector3(Math.cos(a)*1.5,4.5+Math.sin(i*5)*.3,Math.sin(a)*1.5),p2=new THREE.Vector3(Math.cos(a)*3.1,3.7,Math.sin(a)*3.1);
      const curve=new THREE.QuadraticBezierCurve3(p0,p1,p2);
      const leaf=new THREE.Mesh(new THREE.TubeGeometry(curve,12,.105,5,false),material('palmLeaf'+i,0x47704e,.95,0));g.add(leaf);
    }
  }else{
    sphere(g,-.7,4.0,0,1.35,1.4,1.3,MAT.foliage,12);
    sphere(g,.65,4.2,.1,1.35,1.5,1.25,MAT.foliage,12);
    sphere(g,0,5.0,0,1.4,1.5,1.35,MAT.foliage,12);
    sphere(g,0,3.5,.2,1.15,1.05,1.2,MAT.foliage,12);
  }
  return g;
}
for(let x=-42;x<=42;x+=14){tree(x,-14.7,1.02,x%28===0);}
for(let x=-100;x<=100;x+=25){tree(x,-43.6,.85,x%50===0);}
for(let x=-47;x<=47;x+=23){tree(x,45,1.3,x%46===0);}
function streetLamp(x,z){
  cyl(site,x,3.9,z,.11,.16,7.8,MAT.steel,10);
  line3(site,[[x,7.6,z],[x,8.3,z],[x+1.25,8.3,z],[x+1.8,7.8,z]],MAT.steel,.1);
  sphere(site,x+1.75,7.72,z,.36,.18,.3,MAT.warmLight,10);
}
for(let x=-145;x<=145;x+=22)streetLamp(x,-17.2);
for(let x=-130;x<=130;x+=38)streetLamp(x,-43.2);
// Road-side bollards
for(let x=-35;x<=35;x+=2.8)cyl(site,x,.75,-11.8,.16,.16,1.35,MAT.steel,10);
// Traffic signals and pole-mounted signs
function trafficSignal(x,z){
  cyl(site,x,3.3,z,.12,.15,6.6,MAT.steel,10);
  box(site,x,6.0,z-.12,.9,1.9,.44,MAT.black);
  for(let i=0;i<3;i++)sphere(site,x,6.55-i*.56,z-.38,.17,.17,.1,material('signal'+i,[0x4b302b,0x54462a,0x28543e][i],.45,0,{emissive:[0x9d2f26,0xb38d27,0x2a9d55][i],emissiveIntensity:.25}),10);
}
trafficSignal(-42,-18);trafficSignal(44,-18);
// Bus-stop shelter at one end of the street
box(site,-71,1.7,-13.2,12,.22,3.0,MAT.steelLight);
for(let x=-76;x<=-66;x+=5)cyl(site,x,2.5,-14.2,.08,.08,3.6,MAT.steel,8);
box(site,-71,3.95,-14.2,12,.18,3.0,MAT.glass);
box(site,-71,1.2,-13.5,10,.28,.6,MAT.dark);

// -----------------------------------------------------------------------------
// Vehicle and pedestrian assets for a living Dhaka streetscape
// -----------------------------------------------------------------------------
const traffic=[];
function vehicle(type,color,x,z,dir=1,scale=1){
  const g=new THREE.Group();site.add(g);g.position.set(x,.0,z);g.scale.setScalar(scale);g.userData={dir,type};
  const bodyMat=material('vehicle'+color,color,.48,.18);
  if(type==='bus'){
    box(g,0,1.75,0,10.4,2.8,2.9,bodyMat);
    box(g,0,2.68,-.015,9.7,1.05,2.77,MAT.glassDark);
    box(g,0,.62,0,10.2,.38,2.95,MAT.dark);
    for(let i=-4;i<=4;i+=1.35)box(g,i,2.55,-1.48,.9,.78,.08,MAT.glassLit,{castShadow:false});
    box(g,0,.95,-1.5,8.8,.25,.08,MAT.warm);
  }else if(type==='cng'){
    box(g,0,.88,0,2.7,.85,1.45,material('cnggreen',0x397e68,.5,.2));
    box(g,0,1.55,0,2.1,.65,1.3,MAT.glassDark);
    box(g,0,1.95,0,2.0,.12,1.25,MAT.steel);
    box(g,0,.35,0,2.35,.2,1.5,MAT.black);
  }else{
    box(g,0,.76,0,4.4,1.05,1.95,bodyMat);
    box(g,.28,1.45,0,2.35,.7,1.72,MAT.glassDark);
    box(g,-1.6,.78,0,.75,.7,1.86,bodyMat);
    box(g,1.75,.7,0,.42,.28,1.9,MAT.dark);
    box(g,2.22,.77,-.72,.12,.19,.12,MAT.warmLight);
    box(g,2.22,.77,.72,.12,.19,.12,MAT.warmLight);
  }
  const wheelR=type==='bus'?.55:type==='cng'?.34:.46;
  const length=type==='bus'?3.9:type==='cng'?.8:1.45;
  for(const xx of (type==='bus'?[-3.65,0,3.65]:type==='cng'?[-.8,.8]:[-1.35,1.35])){
    for(const zz of [-.88,.88]){
      const wh=cyl(g,xx,wheelR,zz,wheelR,wheelR,.26,MAT.black,12);wh.rotation.x=Math.PI/2;
      cyl(g,xx,wheelR,zz+(zz>0?.14:-.14),wheelR*.48,wheelR*.48,.035,MAT.steelLight,10).rotation.x=Math.PI/2;
    }
  }
  if(type==='cng'){
    cyl(g,-1.3,.55,0,.29,.29,1.3,MAT.black,10).rotation.z=Math.PI/2;
  }
  traffic.push(g);return g;
}
// Vehicle lanes travel left/right along Panthapath
vehicle('bus',0x9a553e,-92,-34.0,1,1.0);
vehicle('car',0xddd7c8,-36,-34.0,1,.95);
vehicle('cng',0x2e8b69,30,-34.0,1,1.0);
vehicle('car',0x3c6579,88,-34.0,1,1.0);
vehicle('car',0x8c5141,110,-27.1,-1,1.0);
vehicle('cng',0x3a8665,53,-27.1,-1,1.0);
vehicle('car',0xd6d8d1,-5,-27.1,-1,.94);
vehicle('bus',0x657b87,-83,-27.1,-1,.82);
vehicle('car',0xcaa45e,-121,-34.0,1,.9);

function person(x,z,scale=1,shirt=0x6e8990){
  const g=new THREE.Group();site.add(g);g.position.set(x,0,z);g.scale.setScalar(scale);
  const skin=material('skin'+shirt,0xb78c6e,.9,0);
  cyl(g,.0,.73,0,.19,.22,.95,material('shirt'+shirt,shirt,.85,0),9);
  sphere(g,0,1.42,0,.2,.23,.2,skin,10);
  const leg=material('pants'+shirt,0x28353a,.9,0);
  for(const s of [-1,1]){cyl(g,s*.1,.25,0,.085,.095,.5,leg,8);}
  return g;
}
const people=[];
for(let i=0;i<26;i++){
  const x=-26+(i*11.73%52),z=-10+(i%4)*2.5;
  const p=person(x,z,.75+(i%3)*.12,[0x506f87,0x8d5a4f,0x9c9a79,0x435b54,0x9c6c49][i%5]);
  p.userData.phase=i*.7;people.push(p);
}
// Rickshaw-like three wheelers in the approach lane
function rickshaw(x,z,scale=1){
  const g=new THREE.Group();site.add(g);g.position.set(x,.0,z);g.scale.setScalar(scale);
  box(g,0,.75,0,2.5,.55,1.2,material('rickBody',0x276b58,.6,.08));
  box(g,-.08,1.38,0,2.0,.95,1.12,material('rickHood',0xd7c39d,.65,0));
  for(let s of [-1,1]){
    line3(g,[[-1.05,.9,s*.58],[-1.05,1.9,s*.58],[.8,1.9,s*.58],[1.0,.9,s*.58]],MAT.steel,.055);
  }
  for(const xx of [-.8,.9]){const w=cyl(g,xx,.38,0,.34,.34,.24,MAT.black,10);w.rotation.x=Math.PI/2;}
  traffic.push(g);g.userData={dir:1,type:'rickshaw'};return g;
}
rickshaw(-55,-12.3,.9);rickshaw(18,-12.2,.82);

// -----------------------------------------------------------------------------
// Atmosphere: warm sun, high haze, procedural cloud wisps
// -----------------------------------------------------------------------------
function cloud(x,y,z,s){
  const g=new THREE.Group();scene.add(g);g.position.set(x,y,z);g.scale.setScalar(s);
  const cloudMat=new THREE.MeshStandardMaterial({color:0xe5edf0,transparent:true,opacity:.22,roughness:1,depthWrite:false});
  sphere(g,0,0,0,5,1.1,2.1,cloudMat,12);sphere(g,3,.3,.1,3.6,1.0,1.8,cloudMat,12);sphere(g,-3,.25,0,3.4,.95,1.6,cloudMat,12);return g;
}
cloud(-90,75,90,2.2);cloud(56,88,130,2.8);cloud(145,62,10,1.8);
// A subtle atmospheric sun disc
const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(5,20,12),new THREE.MeshBasicMaterial({color:0xffe0b0,transparent:true,opacity:.22}));sunDisc.position.set(-105,100,-130);scene.add(sunDisc);


// Keep public report areas selectable on their architectural surfaces.
for (const group of [mall, tower, domeGroup]) group.traverse(mesh => {
  if (mesh.isMesh) mesh.userData.zone = 'shopping-floors';
});
for (const mesh of site.children) {
  if (!mesh.isMesh) continue;
  const { x, y, z } = mesh.position;
  if (Math.abs(x) <= 17.5 && z >= -10 && z <= 1.75 && y > .3 && y < 14)
    mesh.userData.zone = 'public-entry';
  if (x >= -77 && x <= -65 && z >= -16 && z <= -11)
    mesh.userData.zone = 'public-pickup';
}

// Keep moving vehicles in their own groups while batching the streetscape.
const resources = { geometries: new Set(), materials: new Set(Object.values(mats)), textures: new Set() };
const batches = new Map(), meshes = [], pickables = [];
let modelTriangles = 0;
scene.updateMatrixWorld(true);
const inverse = scene.matrixWorld.clone().invert();
const movingGroups = new Set(traffic);
scene.traverse(mesh => {
  if (!mesh.isMesh) return;
  modelTriangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  resources.geometries.add(mesh.geometry);
  resources.materials.add(mesh.material);
  for (const value of Object.values(mesh.material)) if (value?.isTexture) resources.textures.add(value);
  const zone = mesh.userData.zone;
  const parent = movingGroups.has(mesh.parent) ? mesh.parent : scene;
  const key = [parent.uuid, mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, zone || ''].join(':');
  if (!batches.has(key)) batches.set(key, { parent, material: mesh.material, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, zone, parts: [] });
  const parentInverse = parent === scene ? inverse : parent.matrixWorld.clone().invert();
  const part = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(parentInverse, mesh.matrixWorld));
  if (part.index) {
    const unindexed = part.toNonIndexed(); part.dispose(); batches.get(key).parts.push(unindexed);
  } else batches.get(key).parts.push(part);
  meshes.push(mesh);
});
for (const mesh of meshes) mesh.removeFromParent();
for (const batch of batches.values()) {
  const geometry = mergeGeometries(batch.parts, false);
  for (const part of batch.parts) part.dispose();
  resources.geometries.add(geometry);
  const mesh = new THREE.Mesh(geometry, batch.material);
  mesh.castShadow = batch.castShadow; mesh.receiveShadow = batch.receiveShadow;
  if (batch.zone) { mesh.userData.zone = batch.zone; pickables.push(mesh); }
  batch.parent.add(mesh);
}
return {
  pickables, modelTriangles, surroundings: 'supplied-panthapath', contextBuildings, trafficCount: traffic.length,
  animate(dt) {
    for (const vehicle of traffic) {
      vehicle.position.x += vehicle.userData.dir * dt * (vehicle.userData.type === 'bus' ? 8.5 : vehicle.userData.type === 'rickshaw' ? 4.2 : 11.5);
      if (vehicle.userData.dir > 0 && vehicle.position.x > 178) vehicle.position.x = -178;
      if (vehicle.userData.dir < 0 && vehicle.position.x < -178) vehicle.position.x = 178;
    }
  },
  getTrafficPositions: () => traffic.map(vehicle => ({ x: vehicle.position.x, z: vehicle.position.z, type: vehicle.userData.type, direction: vehicle.userData.dir })),
  setDusk(isNight) {
    hemi.intensity = isNight ? .43 : 2;
    sun.intensity = isNight ? .28 : 3.25;
    fill.intensity = isNight ? .25 : .9;
    renderer.toneMappingExposure = isNight ? .8 : 1.18;
    MAT.warmLight.emissiveIntensity = isNight ? 2.5 : .8;
    MAT.coolLight.emissiveIntensity = isNight ? 1.9 : .65;
    for (const material of [frontGlass, windowDark]) {
      material.emissive.setHex(isNight ? 0x18343a : 0x000000);
      material.emissiveIntensity = isNight ? .22 : 0;
    }
  },
  dispose() {
    scene.removeFromParent();
    for (const geometry of resources.geometries) geometry.dispose();
    for (const material of resources.materials) material.dispose();
    for (const texture of resources.textures) texture.dispose();
  },
};
}
