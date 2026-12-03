// Campus architecture, materials and grounds ported from the supplied diuCampus.html.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Display positions keep existing public report zone IDs on the supplied landmarks.
// These are illustrative model coordinates; database location/provenance is unchanged.
export const campusZoneLayout = {
  'diu-campus-grounds': { x: 0, y: .4, z: 0, width: 420, depth: 290 },
  'ab4-knowledge-tower': { x: -111, y: 36, z: 8, width: 60, depth: 41 },
  'ab1-inspiration': { x: 116, y: 28, z: 72, width: 51, depth: 34 },
  'diu-cafeteria': { x: 153, y: 5, z: 129, width: 27, depth: 20 },
  'basketball-ground': { x: 130, y: .5, z: 140, width: 45, depth: 29 },
  'engineering-complex': { x: -4, y: 21, z: -102, width: 77, depth: 40 },
  'central-field': { x: 8, y: .5, z: 55, width: 142, depth: 88 },
  'central-mosque': { x: 91, y: 17, z: 113, width: 32, depth: 22 },
  'residential-areas': { x: 145, y: 33, z: -70, width: 48, depth: 35 },
  'bonomaya-lake': { x: 111, y: 5, z: 7, width: 24, depth: 16 },
  'lake-side-facilities': { x: 112, y: .5, z: -119, width: 75, depth: 65 },
  'gate-4': { x: -193, y: 7, z: 8, width: 8, depth: 20 },
  'gate-3': { x: -76, y: 7, z: 141, width: 20, depth: 8 },
  'gate-2-3': { x: 42, y: 7, z: 143, width: 20, depth: 8 },
  'gate-1': { x: 194, y: 7, z: 141, width: 20, depth: 8 },
};

export function buildDiuCampus(world, renderer, { mobile = false, weak = false } = {}) {
  const scene = new THREE.Group(); scene.name = 'DIU supplied campus'; world.add(scene);
  const mats = {
    grass: new THREE.MeshStandardMaterial({ color: 0x527f51, roughness: 1 }),
    lawn: new THREE.MeshStandardMaterial({ color: 0x6c995b, roughness: 1 }),
    field: new THREE.MeshStandardMaterial({ color: 0x397a43, roughness: 1 }),
    road: new THREE.MeshStandardMaterial({ color: 0x333e40, roughness: .94 }),
    roadLine: new THREE.MeshStandardMaterial({ color: 0xd6d3bd, roughness: .9 }),
    path: new THREE.MeshStandardMaterial({ color: 0xb9b6a8, roughness: .95 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0xd4d9d5, roughness: .88 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x899894, roughness: .9 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x6e9ca0, roughness: .2, metalness: .22, transparent: true, opacity: .86 }),
    window: new THREE.MeshStandardMaterial({ color: 0x365e68, metalness: .3, roughness: .25 }),
    water: new THREE.MeshPhysicalMaterial({ color: 0x428c9b, roughness: .16, metalness: .16, transparent: true, opacity: .9, clearcoat: .85, clearcoatRoughness: .12 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe7e8e0, roughness: .78 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xb9c7c1, roughness: .66 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x176e9a, roughness: .63 }),
    teal: new THREE.MeshStandardMaterial({ color: 0x267e82, roughness: .68 }),
    brick: new THREE.MeshStandardMaterial({ color: 0x93624d, roughness: .92 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x315c66, roughness: .7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x354449, roughness: .85 }),
    leaf1: new THREE.MeshStandardMaterial({ color: 0x2f653d, roughness: 1 }),
    leaf2: new THREE.MeshStandardMaterial({ color: 0x477f47, roughness: 1 }),
    leaf3: new THREE.MeshStandardMaterial({ color: 0x658e4b, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x604a34, roughness: 1 }),
    mint: new THREE.MeshStandardMaterial({ color: 0x78d9ac, roughness: .5, emissive: 0x153d2b, emissiveIntensity: .4 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xdab36c, roughness: .62 })
  };

  const campus = new THREE.Group(); scene.add(campus);
  const buildingRoots = new Map();
  const treeGroup = new THREE.Group(); campus.add(treeGroup);
  const SITE_W = 420, SITE_D = 290;

  function box(parent, w, h, d, material, x, y, z, cast = true, receive = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }
  function cylinder(parent, rt, rb, h, material, x, y, z, segments = 16) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segments), material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function groundPlane(parent, w, d, material, x, z, y = .02) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z); mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function line3D(parent, points, material, y = .25) {
    const pts = points.map(p => new THREE.Vector3(p[0], y, p[1]));
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geom, material); parent.add(line); return line;
  }
  function roadStrip(points, width, material = mats.road, dashed = false) {
    const verts = [], indices = [];
    for (let i = 0; i < points.length; i++) {
      const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
      const dx = next[0] - prev[0], dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len * width / 2, nz = dx / len * width / 2;
      verts.push(points[i][0] + nx, .16, points[i][1] + nz, points[i][0] - nx, .16, points[i][1] - nz);
      if (i < points.length - 1) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); geo.setIndex(indices); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material); mesh.receiveShadow = true; campus.add(mesh);
    if (dashed) {
      const dashMat = mats.roadLine;
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        const count = Math.floor(len / 13);
        for (let j = 0; j < count; j++) {
          const t = (j + .25) / count, x = a[0] + dx * t, z = a[1] + dz * t;
          const mark = box(campus, 3.2, .035, .18, dashMat, x, .19, z, false, false);
          mark.rotation.y = -Math.atan2(dz, dx);
        }
      }
    }
    return mesh;
  }
  function sidewalk(points, width) { roadStrip(points, width, mats.path, false); }

  // Campus land parcel, low perimeter edging and green ground.
  groundPlane(campus, SITE_W, SITE_D, mats.grass, 0, 0, -.12);
  box(campus, SITE_W, .65, 1.5, mats.concreteDark, 0, .2, -SITE_D / 2, false);
  box(campus, SITE_W, .65, 1.5, mats.concreteDark, 0, .2, SITE_D / 2, false);
  box(campus, 1.5, .65, SITE_D, mats.concreteDark, -SITE_W / 2, .2, 0, false);
  box(campus, 1.5, .65, SITE_D, mats.concreteDark, SITE_W / 2, .2, 0, false);

  // Internal road layout — broad entry spine and branches matching the annotated aerial plan.
  roadStrip([[-188, 12], [-165, 12], [-148, 32], [-138, 72], [-90, 111], [-32, 132], [28, 140], [96, 143], [162, 139], [195, 128]], 8.5, mats.road, true);
  roadStrip([[-172, -88], [-158, -55], [-149, -16], [-145, 26], [-145, 77], [-136, 118]], 7, mats.road, false);
  roadStrip([[-142, -104], [-89, -111], [-34, -115], [18, -118], [77, -121], [134, -119], [185, -105]], 6, mats.road, false);
  roadStrip([[-72, -104], [-74, -69], [-75, -28], [-76, 9], [-76, 47], [-73, 90], [-62, 132]], 6, mats.road, false);
  roadStrip([[86, -111], [92, -75], [99, -38], [112, -2], [126, 37], [146, 75], [171, 116]], 6, mats.road, false);
  roadStrip([[-179, 108], [-129, 105], [-88, 104], [-45, 108], [-5, 115], [38, 119]], 5, mats.road, false);
  roadStrip([[42, 143], [42, 109], [68, 108], [86, 101], [87, 72], [87, 35], [95, 6]], 5, mats.road, false);
  roadStrip([[163, -94], [176, -61], [184, -26], [188, 18], [193, 65], [194, 111]], 5, mats.road, false);

  // Walkways around major destinations.
  sidewalk([[-145, 25], [-112, 47], [-80, 61], [-45, 67], [-13, 68]], 2.8);
  sidewalk([[-45, 105], [-10, 115], [25, 118], [59, 113], [92, 101]], 2.4);
  sidewalk([[76, -54], [82, -22], [89, 10], [103, 40], [121, 67]], 2.3);
  sidewalk([[15, -82], [15, -49], [16, -16], [18, 14]], 2.2);

  // Field complex at the visual center / front of the academic cluster.
  const field = new THREE.Group(); campus.add(field); field.position.set(8, 0, 55);
  groundPlane(field, 142, 88, mats.field, 0, 0, .07);
  // Mowed pitch stripes.
  for (let i = -5; i <= 5; i++) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 85), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x43814a : 0x3c7645, roughness: 1 }));
    stripe.rotation.x = -Math.PI / 2; stripe.position.set(i * 12.8, .11, 0); field.add(stripe);
  }
  const whiteLine = new THREE.LineBasicMaterial({ color: 0xe8ead8 });
  line3D(field, [[-69,-42], [69,-42], [69,42], [-69,42], [-69,-42]], whiteLine, .17);
  line3D(field, [[0,-42], [0,42]], whiteLine, .17);
  const centerCircle = new THREE.Mesh(new THREE.RingGeometry(9.7, 10.1, 64), whiteLine);
  centerCircle.rotation.x = -Math.PI / 2; centerCircle.position.y = .18; field.add(centerCircle);
  const centerSpot = new THREE.Mesh(new THREE.CircleGeometry(.65, 20), new THREE.MeshBasicMaterial({ color: 0xf0eddc })); centerSpot.rotation.x = -Math.PI/2; centerSpot.position.y=.18; field.add(centerSpot);
  for (const side of [-1,1]) {
    line3D(field, [[side*69,-19],[side*48,-19],[side*48,19],[side*69,19]], whiteLine, .17);
    line3D(field, [[side*69,-10],[side*58,-10],[side*58,10],[side*69,10]], whiteLine, .17);
  }
  // Field perimeter fence posts and running/walking edge.
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x9cae9f, metalness: .48, roughness: .5 });
  for (let x = -72; x <= 72; x += 12) {
    for (const z of [-46,46]) cylinder(field, .14, .14, 2.1, fenceMat, x, 1.12, z, 8);
  }
  for (let z = -46; z <= 46; z += 12) {
    for (const x of [-72,72]) cylinder(field, .14, .14, 2.1, fenceMat, x, 1.12, z, 8);
  }

  // Sports courts / pool on the west side of the main field.
  const pool = new THREE.Group(); campus.add(pool); pool.position.set(-112,0,91);
  box(pool, 48, 1.4, 29, mats.concrete, 0, .4, 0);
  box(pool, 39, .4, 20, mats.water, 0, 1.1, 0, false, true);
  for (let i=-3;i<=3;i++) box(pool, .16,.04,19,new THREE.MeshStandardMaterial({color:0xcde8e5, transparent:true, opacity:.7}), i*5.4,1.34,0,false,false);
  box(pool, 42,.7,1.5,mats.white,0,1.05,-14,false);

  const golf = new THREE.Group(); campus.add(golf); golf.position.set(-165,0,111);
  groundPlane(golf, 42, 30, mats.lawn, 0,0,.08);
  for(let i=0;i<3;i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(3+i*3,3.2+i*3,48), new THREE.MeshBasicMaterial({color:0xe4d6aa, side:THREE.DoubleSide}));
    ring.rotation.x=-Math.PI/2; ring.position.set(-9+i*9,.16,0); golf.add(ring);
  }

  const basketball = new THREE.Group(); campus.add(basketball); basketball.position.set(130,0,140);
  groundPlane(basketball, 45, 29, new THREE.MeshStandardMaterial({color:0x3f7775, roughness:.9}),0,0,.08);
  line3D(basketball,[[-21,-13],[21,-13],[21,13],[-21,13],[-21,-13]],whiteLine,.17);
  line3D(basketball,[[0,-13],[0,13]],whiteLine,.17);
  for (const x of [-18,18]) {
    box(basketball,.35,3,.35,mats.dark,x,1.7,0,false);
    const board=box(basketball,5,3,.25,mats.white,x,4.0,0,false); board.rotation.y=Math.PI/2;
    cylinder(basketball,.75,.75,.16,mats.gold,x+(x<0?2.4:-2.4),3.2,0,16);
  }

  // Lake: a naturalistic landscaped water feature in the northern green zone.
  const lakeGroup = new THREE.Group(); campus.add(lakeGroup);
  lakeGroup.position.set(112,0,-119);
  const lakeShape = new THREE.Shape();
  lakeShape.moveTo(-34,-10); lakeShape.bezierCurveTo(-36,-26,-12,-33,7,-27); lakeShape.bezierCurveTo(26,-23,37,-8,31,8); lakeShape.bezierCurveTo(25,23,5,29,-15,20); lakeShape.bezierCurveTo(-33,15,-38,2,-34,-10);
  const lakeMesh = new THREE.Mesh(new THREE.ShapeGeometry(lakeShape, 32), mats.water);
  lakeMesh.rotation.x=-Math.PI/2; lakeMesh.position.y=.1; lakeMesh.receiveShadow=true; lakeGroup.add(lakeMesh);
  const shorePath = new THREE.Mesh(new THREE.TorusGeometry(34,1.3,8,100), mats.path); shorePath.rotation.x=Math.PI/2; shorePath.position.y=.16; lakeGroup.add(shorePath);
  for(let i=0;i<6;i++) {
    const ripple=new THREE.Mesh(new THREE.RingGeometry(3+i*3,3.12+i*3,48),new THREE.MeshBasicMaterial({color:0x9dd5d3,transparent:true,opacity:.13,side:THREE.DoubleSide}));
    ripple.rotation.x=-Math.PI/2; ripple.position.set(-8+i*2,.18,-3+i*1.2); lakeGroup.add(ripple);
  }

  // Reusable building generator: layered floors, glazing, window bays, roof plant and entrance canopy.
  const styleSets = {
    knowledge: { wall:mats.white, accent:mats.blue, glass:mats.window, roof:mats.roof, band:mats.trim },
    academic: { wall:new THREE.MeshStandardMaterial({color:0xe1e6e2,roughness:.75}), accent:mats.teal, glass:mats.window, roof:mats.roof, band:mats.trim },
    residential: { wall:new THREE.MeshStandardMaterial({color:0xc9d4d0,roughness:.82}), accent:mats.teal, glass:new THREE.MeshStandardMaterial({color:0x376b70,roughness:.28,metalness:.15}), roof:mats.roof, band:mats.white },
    brick: { wall:mats.brick, accent:mats.blue, glass:mats.window, roof:mats.roof, band:mats.trim },
    blue: { wall:new THREE.MeshStandardMaterial({color:0xdce2dc,roughness:.76}), accent:mats.blue, glass:new THREE.MeshStandardMaterial({color:0x4c7880,roughness:.27,metalness:.12}), roof:mats.blue, band:mats.white }
  };
  function makeFacadeSign(parent, text, w=17) {
    const c=document.createElement('canvas'); c.width=1024; c.height=180;
    const ctx=c.getContext('2d');
    ctx.fillStyle='rgba(12,57,72,.94)'; ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#dff5e9'; ctx.font='700 66px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(text.toUpperCase(),512,91,960);
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
    sprite.scale.set(w,3.2,1); sprite.position.set(0,0,0); parent.add(sprite); return sprite;
  }
  function buildBlock({id,name,x,z,w,d,floors=4,floorH=3.5,style='academic',heightScale=1,shape='rect',roofText=name,front='south',hasCanopy=true}) {
    const root=new THREE.Group(); root.position.set(x,0,z); campus.add(root); root.userData.poiId=id;
    const s=styleSets[style] || styleSets.academic;
    const totalH=floors*floorH*heightScale;
    // Raised plinth and podium.
    box(root,w+3,1.5,d+3,mats.concrete,0,.75,0);
    box(root,w,2.2,d,s.wall,0,1.8,0);
    // Upper storeys. Window bays use instancing so the detailed facades remain lightweight.
    const cols=Math.max(3,Math.floor(w/4.4));
    const gap=(w-3)/cols;
    const sideCols=Math.max(2,Math.floor(d/5));
    const frontWindows=new THREE.InstancedMesh(new THREE.BoxGeometry(2.25,1.55,.16),s.glass,floors*cols*2);
    const sideWindows=new THREE.InstancedMesh(new THREE.BoxGeometry(.16,1.55,2.05),s.glass,floors*sideCols*2);
    const winDummy=new THREE.Object3D(); let frontIndex=0,sideIndex=0;
    for(let f=0;f<floors;f++) {
      const fy=2.9+f*floorH*heightScale;
      const setback=(shape==='stepped' && f>floors*.65)?(f-Math.floor(floors*.65))*1.1:0;
      box(root,w-setback*2,floorH*heightScale,d-setback*1.2,s.wall,0,fy+floorH*heightScale/2,0);
      box(root,w-setback*2+.4,.28,d-setback*1.2+.4,s.band,0,fy+.15,0,false);
      for(let c=0;c<cols;c++) {
        const wx=-w/2+1.8+gap*(c+.5);
        for(const side of [-1,1]) {
          winDummy.position.set(wx,fy+floorH*heightScale*.55,side*(d/2+.045));
          winDummy.rotation.set(0,0,0); winDummy.scale.set(Math.min(1,gap*.74/2.25),1,1); winDummy.updateMatrix();
          frontWindows.setMatrixAt(frontIndex++,winDummy.matrix);
        }
        // Narrow balcony/ledge at selected bays on signature residential buildings.
        if(style==='residential' && c%2===0 && f>0) {
          box(root,2.8,.18,1.0,s.band,wx,fy+.65,front==='south'?d/2+.55:-d/2-.55,false);
          box(root,2.8,.72,.08,s.glass,wx,fy+1.06,front==='south'?d/2+1.0:-d/2-1.0,false);
        }
      }
      for(let c=0;c<sideCols;c++) {
        const wz=-d/2+2.3+(d-4.6)*(c+.5)/sideCols;
        for(const side of [-1,1]) {
          winDummy.position.set(side*(w/2+.045),fy+floorH*heightScale*.55,wz);
          winDummy.rotation.set(0,0,0); winDummy.scale.set(1,1,Math.min(1,(d-4.6)/sideCols/2.05*.72)); winDummy.updateMatrix();
          sideWindows.setMatrixAt(sideIndex++,winDummy.matrix);
        }
      }
    }
    frontWindows.count=frontIndex; sideWindows.count=sideIndex;
    frontWindows.castShadow=false; frontWindows.receiveShadow=false;
    sideWindows.castShadow=false; sideWindows.receiveShadow=false;
    root.add(frontWindows,sideWindows);
    // Roof, parapet and compact rooftop service block.
    box(root,w+1.2,.8,d+1.2,s.roof,0,totalH+2.8,0);
    box(root,w*.34,2.2,d*.34,mats.concreteDark,w*.22,totalH+4.2,-d*.12);
    // Entrance canopy facing the approach road.
    const signSide=front==='south'?1:-1;
    if(hasCanopy) {
      box(root,Math.min(w*.55,19),.42,5.8,s.accent,0,4.1,signSide*(d/2+3.0));
      for(const xx of [-Math.min(w*.24,7),Math.min(w*.24,7)]) cylinder(root,.23,.23,4.0,mats.concreteDark,xx,2.1,signSide*(d/2+4.7),10);
    }
    // Main vertical corner fins add scale and architectural rhythm.
    for(const xx of [-w/2+.7,w/2-.7]) box(root,.7,totalH-1,.85,s.accent,xx,totalH/2+2.8,signSide*(d/2+.12),false);
    if(roofText) {
      const signGroup=new THREE.Group(); signGroup.position.set(0,totalH+1.8,signSide*(d/2+.75));
      root.add(signGroup); makeFacadeSign(signGroup,roofText,Math.min(w*.82,25));
    }
    // Shallow entrance steps.
    for(let i=0;i<4;i++) box(root,Math.min(w*.55,18),.22,1.05,mats.concrete,0,.22+i*.28,signSide*(d/2+5.2+i*1.0),false);
    const poiId=id;
    root.traverse(obj=>{ if(obj.isMesh || obj.isSprite) obj.userData.poiId=poiId; });
    buildingRoots.set(id,root);
    return {root,height:totalH+7};
  }

  // Main academic structures. Their massing is interpreted from DIU campus photos and the handbook aerial layout.
  const knowledge = buildBlock({id:'knowledge',name:'Knowledge Tower',x:-111,z:8,w:57,d:38,floors:8,floorH:3.55,style:'knowledge',shape:'stepped'});
  // Signature rounded red/blue podium edge at the Knowledge Tower forecourt.
  const ktAtrium=new THREE.Mesh(new THREE.CylinderGeometry(13,13,3.3,48,1,false,0,Math.PI),new THREE.MeshStandardMaterial({color:0x315c68,roughness:.45,metalness:.18}));
  ktAtrium.rotation.y=Math.PI; ktAtrium.position.set(-111,3.2,33); ktAtrium.castShadow=true; campus.add(ktAtrium); ktAtrium.userData.poiId='knowledge';
  const ktRoof=new THREE.Mesh(new THREE.TorusGeometry(13,.72,8,64,Math.PI),mats.gold); ktRoof.rotation.x=Math.PI/2; ktRoof.position.set(-111,5,33); campus.add(ktRoof); ktRoof.userData.poiId='knowledge';
  const engineering=buildBlock({id:'engineering',name:'Engineering Campus',x:-4,z:-102,w:74,d:37,floors:4,floorH:3.45,style:'blue',shape:'rect'});
  const insp=buildBlock({id:'inspiration',name:'Inspiration Building',x:116,z:72,w:48,d:31,floors:6,floorH:3.45,style:'academic',shape:'stepped'});
  const scholar=buildBlock({id:'scholar',name:"Scholar's Home",x:-166,z:-55,w:33,d:29,floors:6,floorH:3.2,style:'residential',shape:'rect'});
  const yksg=buildBlock({id:'yksg',name:'YKSG 02 · Block A/B',x:145,z:-70,w:42,d:31,floors:8,floorH:3.2,style:'residential',shape:'rect'});
  const rasg1=buildBlock({id:'rasg1',name:'RASG 01',x:177,z:-15,w:30,d:27,floors:7,floorH:3.15,style:'residential'});
  const rasg2=buildBlock({id:'rasg2',name:'RASG 02',x:-39,z:-34,w:31,d:25,floors:6,floorH:3.15,style:'brick'});
  const falcon=buildBlock({id:'falcon',name:'Falcon Building',x:170,z:91,w:25,d:23,floors:4,floorH:3.2,style:'brick'});
  const innovation=buildBlock({id:'innovation',name:'Innovation Lab',x:83,z:17,w:29,d:23,floors:3,floorH:3.25,style:'blue'});
  const amarFood=buildBlock({id:'foodlab',name:'Amar Food Lab',x:-180,z:52,w:27,d:21,floors:2,floorH:3.25,style:'brick'});
  const school=buildBlock({id:'school',name:'School',x:194,z:128,w:27,d:22,floors:3,floorH:3.15,style:'academic'});
  const auditorium=buildBlock({id:'auditorium',name:'Shadhinota Sommelon Kendra',x:40,z:-133,w:57,d:34,floors:2,floorH:5.0,style:'blue',shape:'rect',hasCanopy:false});
  // Wide auditorium entrance portico and roof feature.
  box(auditorium.root,30,1.1,7,mats.blue,0,5.5,22,false);
  for(let x=-12;x<=12;x+=8) cylinder(auditorium.root,.48,.48,5,mats.white,x,3.0,25,12);

  // Small campus facilities and social spaces.
  function smallPavilion(id,name,x,z,w,d,accent=mats.teal,roofColor=mats.roof) {
    const g=new THREE.Group(); g.position.set(x,0,z); campus.add(g); g.userData.poiId=id;
    box(g,w,3.3,d,mats.white,0,2.0,0);
    box(g,w+1,.55,d+1,roofColor,0,3.95,0);
    for(let xx=-w/2+2;xx<w/2;xx+=4) box(g,.18,2.4,.22,accent,xx,2.0,d/2+.05,false);
    for(let xx=-w/2+1.3;xx<w/2;xx+=2.6) box(g,.13,.85,.13,mats.concreteDark,xx,1.1,d/2+1.2,false);
    box(g,w*.7,.24,3.6,accent,0,3.1,d/2+1.0,false);
    g.traverse(o=>{if(o.isMesh)o.userData.poiId=id;}); buildingRoots.set(id,g); return g;
  }
  smallPavilion('bonomaya','Bonomaya',111,7,22,14,mats.teal,mats.roof);
  smallPavilion('bonomaya2','Bonomaya 2',135,-1,19,13,mats.blue,mats.roof);
  smallPavilion('greenGarden','Green Garden',153,129,26,19,mats.teal,mats.blue);
  smallPavilion('studentLounge','Student Lounge',-70,89,26,16,mats.blue,mats.roof);
  smallPavilion('knowledgeValley','Knowledge Valley',-105,60,25,15,mats.teal,mats.roof);
  smallPavilion('admission','Admission Office',8,119,24,15,mats.blue,mats.roof);

  // Mosque with a simple dome and minaret.
  const mosque=new THREE.Group(); mosque.position.set(91,0,113); campus.add(mosque); mosque.userData.poiId='mosque';
  box(mosque,24,10,20,new THREE.MeshStandardMaterial({color:0xe6e8db,roughness:.72}),0,5.2,0);
  for(let xx of [-7,0,7]) box(mosque,4,7,20,mats.white,xx,3.8,0);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(6,24,16,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0x4d8582,roughness:.42,metalness:.12}));
  dome.position.set(0,10.2,0); dome.castShadow=true; mosque.add(dome);
  cylinder(mosque,.65,.85,22,mats.white,15,11,2,16); const minDome=new THREE.Mesh(new THREE.SphereGeometry(1.2,16,10,0,Math.PI*2,0,Math.PI/2),mats.teal); minDome.position.set(15,22,2); mosque.add(minDome);
  mosque.traverse(o=>{if(o.isMesh)o.userData.poiId='mosque';}); buildingRoots.set('mosque',mosque);

  // A second student residential wing represented at the far north edge.
  const rasgExt=buildBlock({id:'rasgExtension',name:'RASG 01 · Extension',x:-169,z:-115,w:36,d:25,floors:5,floorH:3.15,style:'residential'});

  // Gate structures and security kiosks.
  function gate(id,label,x,z,rotation=0) {
    const g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=rotation; campus.add(g); g.userData.poiId=id;
    box(g,2.2,4.8,2.2,mats.white,-7,2.4,0);
    box(g,2.2,4.8,2.2,mats.white,7,2.4,0);
    box(g,18,1.1,2.5,mats.blue,0,5.1,0);
    box(g,12,.35,3,mats.gold,0,4.35,0);
    box(g,4,2.3,2.2,mats.concreteDark,0,1.15,0);
    const sign=new THREE.Group(); sign.position.set(0,6.1,0); g.add(sign); makeFacadeSign(sign,label,10);
    g.traverse(o=>{if(o.isMesh||o.isSprite)o.userData.poiId=id;});
    buildingRoots.set(id,g); return g;
  }
  gate('gate01','Gate 01',194,141,0); gate('gate02','Gate 02',42,143,0); gate('gate03','Gate 03',-76,141,0); gate('gate04','Gate 04',-193,8,Math.PI/2);

  // Small service blocks and named sports facilities.
  const gym=buildBlock({id:'gym',name:'Gymnasium',x:68,z:-82,w:28,d:24,floors:2,floorH:3.7,style:'blue'});
  const transport=buildBlock({id:'transport',name:'Transport Shed',x:-126,z:-103,w:32,d:18,floors:1,floorH:3.1,style:'brick',hasCanopy:false});

  // Curbs, plazas and planted medians.
  groundPlane(campus, 165, 104, mats.lawn, 8, 55, .035);
  // Repaint the central field after the broad lawn base was laid, to keep markings clear.
  groundPlane(field,142,88,mats.field,0,0,.075);

  // Tree instancing: dense green campus canopy with distinct clustered height variation.
  const trunkGeo=new THREE.CylinderGeometry(.48,.75,5.3,7);
  const crownGeo=new THREE.SphereGeometry(1,9,7);
  function makeInstancedTrees(count, area, seed=13) {
    let state=seed; const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
    const trunks=new THREE.InstancedMesh(trunkGeo,mats.trunk,count);
    const crowns=[new THREE.InstancedMesh(crownGeo,mats.leaf1,count),new THREE.InstancedMesh(crownGeo,mats.leaf2,count),new THREE.InstancedMesh(crownGeo,mats.leaf3,count)];
    const dummy=new THREE.Object3D(); let accepted=0, tries=0;
    while(accepted<count && tries<count*5) {
      tries++;
      const x=area.minX+rand()*(area.maxX-area.minX), z=area.minZ+rand()*(area.maxZ-area.minZ);
      // Keep roads, sports fields, the lake and building footprints largely clear.
      const inField=Math.abs(x-8)<79 && Math.abs(z-55)<51;
      const inLake=(x-112)**2/1400+(z+119)**2/1100<1;
      const inRoad=(z>130&&z<148)||(Math.abs(x+145)<5)||(Math.abs(x-95)<4);
      const inCore= (x>-145&&x<-75&&z>-20&&z<35) || (x>90&&x<150&&z>50&&z<104) || (x>-45&&x<35&&z<-80&&z<-55);
      if(inField||inLake||inRoad||inCore) continue;
      const scale=2.8+rand()*2.6, crownScale=4.8+rand()*3.4;
      dummy.position.set(x,2.9,z); dummy.scale.set(1, .85+rand()*.45,1); dummy.updateMatrix(); trunks.setMatrixAt(accepted,dummy.matrix);
      dummy.position.set(x,6.4+rand()*1.2,z); dummy.scale.set(crownScale, crownScale*(.72+rand()*.28), crownScale); dummy.updateMatrix(); crowns[Math.floor(rand()*3)].setMatrixAt(accepted,dummy.matrix);
      accepted++;
    }
    trunks.count=accepted; trunks.castShadow=true; trunks.receiveShadow=true; treeGroup.add(trunks);
    for(const c of crowns){c.count=accepted;c.castShadow=true;c.receiveShadow=true;treeGroup.add(c);}
  }
  makeInstancedTrees(390,{minX:-202,maxX:205,minZ:-137,maxZ:137},24);

  // Individual palms and ornamental trees near paths / plazas.
  function palm(x,z,scale=1) {
    const g=new THREE.Group(); g.position.set(x,0,z); g.scale.setScalar(scale); treeGroup.add(g);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.27,.48,8,8),mats.trunk); trunk.position.y=4; trunk.castShadow=true; g.add(trunk);
    for(let i=0;i<9;i++) {
      const a=i*Math.PI*2/9; const leaf=new THREE.Mesh(new THREE.ConeGeometry(.52,7,5),mats.leaf2); leaf.position.set(Math.cos(a)*2.1,8.1+Math.sin(i*2)*.35,Math.sin(a)*2.1); leaf.rotation.z=-Math.cos(a)*.82; leaf.rotation.x=Math.sin(a)*.82; leaf.castShadow=true; g.add(leaf);
    }
  }
  for(const p of [[-145,85],[-130,100],[-100,117],[-54,124],[24,126],[57,130],[78,91],[112,104],[141,115],[170,112],[190,105],[-83,32],[-58,-8],[52,-55],[98,-86],[145,-105]]) palm(p[0],p[1],.8+Math.random()*.35);

  // A few campus lights and benches along the paths.
  function lamp(x,z) {
    const g=new THREE.Group(); g.position.set(x,0,z); campus.add(g);
    cylinder(g,.16,.23,6.2,mats.dark,0,3.1,0,8);
    box(g,1.1,.2,.55,mats.gold,0,6.1,0,false);
    const bulb=new THREE.PointLight(0xffe7b5,.25,17); bulb.position.set(0,5.8,0); g.add(bulb);
  }
  for(let x=-120;x<=145;x+=28){lamp(x,126);lamp(x,20);}
  function bench(x,z,rot=0){
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rot;campus.add(g);
    box(g,3.8,.35,1.1,mats.brick,0,1.05,0,false); box(g,3.8,.28,.3,mats.brick,0,1.55,-.42,false);
    for(const xx of [-1.4,1.4]) box(g,.22,1,.22,mats.dark,xx,.55,0,false);
  }
  for(const p of [[75,8,0],[105,20,.5],[124,-1,.3],[-85,63,.2],[-75,92,0],[140,-109,0],[104,-139,0]]) bench(...p);

// The landscape beyond the supplied campus stays rural: paddy fields, woodland,
// ponds and a handful of distant homesteads, leaving the campus itself intact.
const rural = new THREE.Group(); rural.name = 'Savar rural surroundings'; scene.add(rural);
const ruralMat = color => new THREE.MeshStandardMaterial({ color, roughness: 1 });
const meadow = ruralMat(0x78936d), bund = ruralMat(0x83a05f), soil = ruralMat(0xa99d75);
const cropMats = [0x739a52,0x8da75e,0x5f8c4f,0x9bac6a,0x6f9653].map(ruralMat);
groundPlane(rural, 2400, 2400, meadow, 0, 0, -.65);
const ponds = [{ x:-307, z:108, rx:62, rz:42 },{ x:280, z:-221, rx:70, rz:40 }];
const inPond = (x,z,margin=1) => ponds.some(p => ((x-p.x)/(p.rx*margin))**2+((z-p.z)/(p.rz*margin))**2 < 1);
let ruralSeed = 991;
const random = () => { ruralSeed = (ruralSeed * 1664525 + 1013904223) >>> 0; return ruralSeed / 4294967296; };
const plots = [
  [-385,-115,220,100],[-420,270,220,115],[-260,315,98,110],[-110,265,150,130],
  [82,283,195,126],[295,270,165,108],[415,100,182,180],[407,-93,183,135],
  [70,-255,220,114],[-155,-265,190,114],[-395,-310,242,180],[360,-391,246,190],
  [-605,40,180,210],[-584,340,210,220],[55,496,360,195],[625,205,210,245],
];
for (const [index,[x,z,w,d]] of plots.entries()) {
  groundPlane(rural,w+4,d+4,bund,x,z,-.61);
  groundPlane(rural,w,d,cropMats[index%cropMats.length],x,z,-.59);
  // Raised narrow field bunds and restrained crop rows read from an aerial view.
  for (let row=-d/2+12;row<d/2;row+=18)
    groundPlane(rural,w,.65,bund,x,z+row,-.575);
}
// A few quiet unpaved lanes link the scattered farms outside the boundary.
groundPlane(rural,740,4.5,soil,-10,173,-.55);
groundPlane(rural,4.5,680,soil,-236,-12,-.54);
groundPlane(rural,4.5,520,soil,242,47,-.54);
const pondBank = ruralMat(0x92a577);
const pondWater = new THREE.MeshPhysicalMaterial({color:0x4d9295,roughness:.2,metalness:.16,clearcoat:.7});
for (const [index,p] of ponds.entries()) {
  const shape = new THREE.Shape();
  shape.moveTo(-.96,-.22);
  shape.bezierCurveTo(-1.1,-.72,-.55,-1.05,-.08,-.88);
  shape.bezierCurveTo(.32,-1.12,1.08,-.62,.94,-.08);
  shape.bezierCurveTo(1.06,.48,.44,1.04,-.08,.91);
  shape.bezierCurveTo(-.68,1.04,-1.14,.4,-.96,-.22);
  for (const [material,scale,y] of [[pondBank,1.12,-.52],[pondWater,1,-.49]]) {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape,24),material);
    mesh.rotation.x = -Math.PI/2; mesh.scale.set(p.rx*scale,p.rz*scale,1);
    mesh.position.set(p.x,y,p.z); mesh.receiveShadow=true;
    mesh.name=material===pondWater?'rural pond '+(index+1):'grassy pond bank'; rural.add(mesh);
  }
}

const homesteads = [
  [-429,172,12,8,5],[-449,185,10,7,4],[-300,-216,14,10,6],[-320,-228,9,7,4.5],
  [324,201,13,9,5.5],[346,216,10,8,4.5],[439,-248,17,11,7],
  [-470,-407,15,10,6],[295,421,13,8,5],[-218,464,16,11,7],[542,18,18,12,8],
];
const villageWalls = [0xc2b397,0xa88970,0xd0c8ad].map(ruralMat);
const villageRoofs = [0x5a7775,0x8c6652,0x6c7c74].map(ruralMat);
for (const [index,[x,z,w,d,h]] of homesteads.entries()) {
  groundPlane(rural,w+12,d+12,soil,x,z,-.52);
  box(rural,w,h,d,villageWalls[index%3],x,h/2-.5,z,true,true).name='distant rural home';
  // Corrugated pitched roofs and small shaded verandas suggest local homesteads.
  const rise=2, slope=Math.atan2(rise,d/2+1), roofDepth=Math.hypot(d/2+1,rise);
  for(const side of [-1,1]) {
    const roof=box(rural,w+2,.28,roofDepth,villageRoofs[index%3],x,h+.45,z+side*(d/4+.5),true,true);
    roof.rotation.x=side*slope;
  }
  box(rural,w*.72,.25,2.5,villageRoofs[index%3],x,h*.62,z+d/2+1.1,false,true);
  for(const dx of [-w*.26,w*.26]) box(rural,1.3,1.4,.08,mats.dark,x+dx,h*.5,z+d/2+.06,false,false);
}

// Broadleaf belts and groves use instancing, keeping the rural horizon dense
// without adding hundreds of draw calls or obscuring open agricultural plots.
const ruralCount = weak ? 550 : 950;
const ruralTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.55,.85,7,6),mats.trunk,ruralCount);
const ruralCrownGeo = new THREE.SphereGeometry(1,7,5);
const ruralCrowns = [mats.leaf1,mats.leaf2,mats.leaf3].map(m => new THREE.InstancedMesh(ruralCrownGeo,m,ruralCount));
const crownCounts=[0,0,0], dummy = new THREE.Object3D();
let trees = 0;
for(let attempt=0;trees<ruralCount&&attempt<ruralCount*10;attempt++) {
  const angle=random()*Math.PI*2;
  const radius=attempt%3===0?285+random()*105:360+random()*410;
  const x=Math.cos(angle)*radius, z=Math.sin(angle)*radius;
  if(Math.abs(x)<230&&Math.abs(z)<174||inPond(x,z,1.25))continue;
  if(Math.abs(z-173)<9||Math.abs(x+236)<9||Math.abs(x-242)<9)continue;
  if(homesteads.some(([hx,hz,w,d])=>Math.abs(x-hx)<w/2+9&&Math.abs(z-hz)<d/2+9))continue;
  const inPlot=plots.some(([px,pz,w,d])=>Math.abs(x-px)<w/2-5&&Math.abs(z-pz)<d/2-5);
  if(inPlot&&random()>.04)continue;
  const size=5+random()*4.5, height=.8+random()*.7, color=trees%3;
  dummy.position.set(x,3*height-.6,z);dummy.scale.set(1,height,1);dummy.updateMatrix();
  ruralTrunks.setMatrixAt(trees,dummy.matrix);
  dummy.position.set(x,7*height,z);dummy.scale.set(size,size*(.85+random()*.35),size);dummy.updateMatrix();
  ruralCrowns[color].setMatrixAt(crownCounts[color]++,dummy.matrix); trees++;
}
ruralTrunks.count=trees;ruralTrunks.castShadow=true;ruralTrunks.receiveShadow=true;rural.add(ruralTrunks);
for(const [i,crown] of ruralCrowns.entries()) {
  crown.count=crownCounts[i];crown.castShadow=true;crown.receiveShadow=true;rural.add(crown);
}

// Tag architecture before batching, retaining ray picking on its actual surfaces.
const poiZones = {
  knowledge:'ab4-knowledge-tower',inspiration:'ab1-inspiration',engineering:'engineering-complex',
  greenGarden:'diu-cafeteria',mosque:'central-mosque',bonomaya:'bonomaya-lake',bonomaya2:'bonomaya-lake',
  scholar:'residential-areas',yksg:'residential-areas',rasg1:'residential-areas',rasg2:'residential-areas',rasgExtension:'residential-areas',
  gate01:'gate-1',gate02:'gate-2-3',gate03:'gate-3',gate04:'gate-4',
};
field.userData.zone='central-field';basketball.userData.zone='basketball-ground';
lakeGroup.userData.zone='lake-side-facilities';
const pickables=[];
campus.traverse(object => {
  if(!object.isMesh&&!object.isSprite)return;
  let ancestor=object, zone;
  while(ancestor&&ancestor!==campus&&!zone) {
    zone=ancestor.userData.zone||poiZones[ancestor.userData.poiId];ancestor=ancestor.parent;
  }
  if(zone)object.userData.zone=zone;
  if(zone&&object.isMesh)pickables.push(object);
});

const resources={geometries:new Set(),materials:new Set(),textures:new Set(),instances:new Set()};
let modelTriangles=0;
scene.traverse(object => {
  if(object.geometry)resources.geometries.add(object.geometry);
  if(object.isInstancedMesh)resources.instances.add(object);
  if(object.isMesh)modelTriangles+=(object.geometry.index?.count??object.geometry.attributes.position.count)/3*(object.isInstancedMesh?object.count:1);
  for(const material of Array.isArray(object.material)?object.material:object.material?[object.material]:[]) {
    resources.materials.add(material);
    for(const value of Object.values(material))if(value?.isTexture)resources.textures.add(value);
  }
});
// Merge identical materials within each report zone, preserving vertex positions,
// surface attributes, material properties and shadow flags from the supplied file.
scene.updateMatrixWorld(true);
const batches=new Map(), originals=[];
scene.traverse(mesh => {
  if(!mesh.isMesh||mesh.isInstancedMesh||Array.isArray(mesh.material)||mesh.material.transparent)return;
  const attributes=Object.keys(mesh.geometry.attributes).sort().join(',');
  const key=[mesh.material.uuid,mesh.userData.zone||'',mesh.castShadow,mesh.receiveShadow,attributes].join(':');
  if(!batches.has(key))batches.set(key,{material:mesh.material,zone:mesh.userData.zone,castShadow:mesh.castShadow,receiveShadow:mesh.receiveShadow,parts:[]});
  const part=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  if(part.index){const expanded=part.toNonIndexed();part.dispose();batches.get(key).parts.push(expanded);}
  else batches.get(key).parts.push(part);
  originals.push(mesh);
});
for(const mesh of originals){mesh.removeFromParent();const index=pickables.indexOf(mesh);if(index>=0)pickables.splice(index,1);}
for(const batch of batches.values()) {
  const geometry=mergeGeometries(batch.parts,false);
  for(const part of batch.parts)part.dispose();
  resources.geometries.add(geometry);
  const mesh=new THREE.Mesh(geometry,batch.material);mesh.castShadow=batch.castShadow;mesh.receiveShadow=batch.receiveShadow;
  if(batch.zone){mesh.userData.zone=batch.zone;pickables.push(mesh);}
  scene.add(mesh);
}
return {
  pickables,modelTriangles,surroundings:'rural-green',ruralTrees:trees,ruralPonds:ponds.length,ruralBuildings:homesteads.length,
  dispose(){
    scene.removeFromParent();
    for(const mesh of resources.instances)mesh.dispose();
    for(const geometry of resources.geometries)geometry.dispose();
    for(const material of resources.materials)material.dispose();
    for(const texture of resources.textures)texture.dispose();
  },
};
}
