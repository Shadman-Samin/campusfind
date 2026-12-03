// Station geometry and materials ported from the supplied metroStation.html.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Display coordinates align existing report zone IDs with the supplied architecture.
// Database coordinates remain unchanged: these are illustrative scene positions.
export const metroZoneLayout = {
  'entrance-north': { x: -60, y: .4, z: -13.8, width: 9, depth: 5 },
  'entrance-south': { x: 60, y: .4, z: 13.8, width: 9, depth: 5 },
  ticketing: { x: -31, y: 5.7, z: -7.5, width: 14, depth: 5 },
  gates: { x: -2, y: 5.7, z: 0, width: 5, depth: 17 },
  concourse: { x: 18, y: 5.7, z: 0, width: 22, depth: 14 },
  'stairs-lifts': { x: 33, y: 8, z: 5, width: 12, depth: 6 },
  'platform-1': { x: 0, y: 11.8, z: -9.15, width: 112, depth: 5 },
  'platform-2': { x: 0, y: 11.8, z: 9.15, width: 112, depth: 5 },
};

export function buildMetroStation(world, renderer, platform, { placeId, venueName }) {
  const scene = new THREE.Group();
  world.add(scene);
  const uttara = placeId.startsWith('metro-uttara');
  const stationName = venueName.replace(/ Metro (Station|Area)$/i, '').toUpperCase();
  const materialCache = new Map();
  const mat = (color, roughness = .72, metalness = 0, extra = {}) => {
    const key = JSON.stringify([color, roughness, metalness, extra]);
    if (!materialCache.has(key)) materialCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));
    return materialCache.get(key);
  };
  const concrete = mat(0x9ba3a4, .9);
  const concreteLight = mat(0xb6bcba, .88);
  const concreteDark = mat(0x59666c, .9);
  const steel = mat(0x526975, .38, .72);
  const steelLight = mat(0x9fb4bc, .3, .75);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x8fc9d7, roughness: .15, metalness: .12, transparent: true, opacity: .25, transmission: .18, thickness: .18, side: THREE.DoubleSide, depthWrite: false });
  const darkGlass = mat(0x172d3b, .16, .25, { transparent: true, opacity: .92 });
  const floorMat = mat(0x858d8c, .82);
  const yellow = mat(0xe4bd3d, .72);
  const white = mat(0xe7e8df, .52);
  const signage = mat(0x0d4354, .42, .16);
  const warmLight = new THREE.MeshStandardMaterial({ color: 0xffe8b3, emissive: 0xffd58a, emissiveIntensity: 1.15, roughness: .28 });

  function box(parent, name, x, y, z, sx, sy, sz, material, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.name = name || '';
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    if (opts.rotation) mesh.rotation.set(...opts.rotation);
    parent.add(mesh);
    return mesh;
  }
  function cylinder(parent, x, y, z, rt, rb, h, material, radial = 16) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, radial), material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function lineBeam(parent, a, b, radius, material, radial = 8) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const dir = new THREE.Vector3().subVectors(end, start);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), radial), material);
    mesh.position.copy(start).add(end).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true; parent.add(mesh); return mesh;
  }
  function makeCanvasTexture(draw, w = 512, h = 256) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }
  const concreteTexture = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#9da4a1'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const v = Math.random() * 38 - 19;
      ctx.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.random() * .08})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 2 + .4, Math.random() * 2 + .4);
    }
  }, 512, 512);
  concreteTexture.wrapS = concreteTexture.wrapT = THREE.RepeatWrapping;
  concreteTexture.repeat.set(5, 2);
  const asphaltTexture = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#323b40'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6500; i++) { const g = 35 + Math.random() * 35; ctx.fillStyle = `rgba(${g},${g+3},${g+4},${Math.random()*.22})`; ctx.fillRect(Math.random()*w, Math.random()*h, 1+Math.random()*2, 1+Math.random()*2); }
  }, 512, 512);
  asphaltTexture.wrapS = asphaltTexture.wrapT = THREE.RepeatWrapping; asphaltTexture.repeat.set(18, 18);
  const concretePbr = new THREE.MeshStandardMaterial({ color: 0xffffff, map: concreteTexture, roughness: .92 });
  const asphaltPbr = new THREE.MeshStandardMaterial({ color: 0xffffff, map: asphaltTexture, roughness: .98 });

  // Ground plane and a restrained Dhaka-like urban context.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), uttara ? mat(0x739568, .98) : asphaltPbr);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.24; ground.receiveShadow = true; scene.add(ground);
  box(scene, 'service road', 0, -.12, 27, 300, .18, 18, mat(0x29343a, .98), { castShadow: false });
  box(scene, 'road median', 0, -.04, 38, 300, .25, 1.1, mat(0x68736c), { castShadow: false });
  for (let x = -135; x <= 135; x += 18) box(scene, 'lane dash', x, -.015, 27, 7, .025, .22, yellow, { castShadow: false });

  // Distant blocks: procedural massing, intentionally subdued so the station remains the focus.
  let seed = 19;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const cityMats = [mat(0x6d7f83, .95), mat(0x82908d, .93), mat(0x9a9a8f, .92), mat(0x566c72, .9), mat(0xa69b8a, .92)];
  for (let side of [-1, 1]) {
    for (let i = 0; i < (uttara ? 6 : 25); i++) {
      const x = uttara ? -160 + i * 60 + rand() * 8 : -190 + i * 16 + rand() * 8;
      const z = side * ((uttara ? 120 : 68) + rand() * 75);
      const w = 8 + rand() * 12, d = 8 + rand() * 12, h = uttara ? 18 + rand() * 16 : 8 + rand() * 34;
      const b = box(scene, 'urban context', x, h / 2 - .2, z, w, h, d, cityMats[Math.floor(rand() * cityMats.length)], { castShadow: false });
      b.material.transparent = true; b.material.opacity = .72;
      // A few simple facade bands, not detailed enough to compete with the station.
      if (i % 3 === 0) for (let yy = 3; yy < h - 2; yy += 4) box(scene, 'facade strip', x, yy, z - side * (d / 2 + .03), w * .82, .24, .05, mat(0x293f49, .55), { castShadow: false });
    }
  }

  const station = new THREE.Group(); station.name = 'Dhaka Metro station'; scene.add(station);
  // Piers and cap beams supporting the elevated station box and guideway.
  for (const x of [-48, -24, 0, 24, 48]) {
    box(station, 'viaduct pier', x, 5.15, 0, 2.6, 10.3, 2.6, concrete, {});
    box(station, 'pier capital', x, 10.15, 0, 5.1, .8, 3.7, concreteLight, {});
    box(station, 'pier base', x, .25, 0, 3.5, .5, 3.5, concreteDark, {});
  }
  // Main elevated guideway deck and under-slung longitudinal girders.
  box(station, 'elevated concrete guideway', 0, 10.75, 0, 132, 1.1, 27, concretePbr);
  box(station, 'longitudinal girder north', 0, 9.85, -10.2, 132, 1.05, 1.3, concreteDark);
  box(station, 'longitudinal girder south', 0, 9.85, 10.2, 132, 1.05, 1.3, concreteDark);
  for (let x = -58; x <= 58; x += 12) {
    box(station, 'cross girder', x, 10.05, 0, 1.0, .75, 25, concrete, { castShadow: false });
  }

  // Platform slabs, tactile strips, edge markings and safety screen doors.
  const barrierGlass = new THREE.MeshPhysicalMaterial({ color: 0x89bfca, roughness: .18, metalness: .22, transparent: true, opacity: .38, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const zc = side * 9.15;
    box(station, 'platform slab', 0, 11.55, zc, 116, .32, 6.15, concreteLight);
    box(station, 'platform finish', 0, 11.73, zc, 115.6, .055, 6.0, floorMat, { castShadow: false });
    // Yellow warning strip and raised tactile paving near the platform edge.
    box(station, 'yellow platform edge', 0, 11.78, side * 6.38, 115.4, .055, .34, yellow, { castShadow: false });
    box(station, 'tactile strip', 0, 11.79, side * 6.82, 115.2, .065, .42, mat(0xd7c59a, .86), { castShadow: false });
    for (let x = -56; x <= 56; x += 1.1) box(station, 'tactile stud', x, 11.83, side * 6.84, .12, .035, .12, white, { castShadow: false });
    // Glass safety barrier / platform screen doors, interrupted at door bays.
    for (let x = -55; x <= 55; x += 2.6) {
      const inDoorBay = Math.abs((x + 55) % 13) < 2.4 || Math.abs((x + 55) % 13 - 2.6) < .001;
      if (!inDoorBay) {
        box(station, 'platform barrier glass', x, 12.72, side * 6.05, 2.25, 1.72, .12, barrierGlass, { castShadow: false });
      }
      box(station, 'barrier post', x - 1.22, 12.62, side * 6.05, .13, 1.86, .2, steelLight);
    }
    box(station, 'barrier top rail', 0, 13.62, side * 6.05, 115, .12, .24, steelLight);
  }
  // Tracks: ballast beds, sleepers, twin rails per line and overhead-free metro electrification details.
  for (const zc of [-3.65, 3.65]) {
    box(station, 'track bed', 0, 11.42, zc, 124, .28, 3.15, concreteDark);
    for (let x = -61; x <= 61; x += 2.25) box(station, 'concrete sleeper', x, 11.62, zc, .42, .18, 2.55, concreteLight, { castShadow: false });
    for (const rz of [-.72, .72]) {
      box(station, 'steel running rail', 0, 11.79, zc + rz, 126, .18, .13, steelLight, { castShadow: false });
      box(station, 'rail web', 0, 11.69, zc + rz, 126, .14, .075, steel, { castShadow: false });
    }
  }
  // Track-side cable troughs and equipment boxes.
  for (let x = -50; x <= 50; x += 20) for (const z of [-5.6, 5.6]) box(station, 'trackside equipment cabinet', x, 12.05, z, 1.1, .7, .62, mat(0x53656b, .82));

  // Concourse: open glazed station hall beneath the platforms.
  box(station, 'concourse floor slab', 0, 5.35, 0, 94, .55, 22.5, concreteLight);
  box(station, 'concourse floor finish', 0, 5.64, 0, 93.4, .08, 22, floorMat, { castShadow: false });
  box(station, 'concourse ceiling', 0, 9.1, 0, 94, .35, 22, concreteDark, { castShadow: false });
  // A shallow roof soffit grid and recessed lights.
  for (let x = -43; x <= 43; x += 8) {
    box(station, 'ceiling rib', x, 8.88, 0, .22, .22, 21.5, steel);
    for (const z of [-7, 0, 7]) box(station, 'recessed concourse light', x, 8.86, z, 2.1, .045, .22, warmLight, { castShadow: false });
  }
  // Glazed outer walls with structural mullions, left open at key entry bays.
  for (const side of [-1, 1]) {
    const z = side * 10.85;
    for (let x = -43; x <= 43; x += 8.6) {
      box(station, 'concourse glass panel', x, 7.2, z, 8.25, 3.05, .16, glass, { castShadow: false });
      box(station, 'glazing mullion', x - 4.15, 7.2, z, .18, 3.25, .25, steelLight);
    }
    box(station, 'concourse sill', 0, 5.91, z, 93, .25, .38, concreteDark);
    box(station, 'concourse lintel', 0, 8.84, z, 94, .28, .48, concreteDark);
  }
  for (let x = -42; x <= 42; x += 14) for (const z of [-9.6, 9.6]) {
    box(station, 'concourse support column', x, 7.45, z, .65, 3.55, .65, concreteLight);
    box(station, 'column base', x, 5.92, z, 1.1, .22, 1.1, steel);
  }

  // Ticket office, counters and ticket vending machines.
  const ticketGroup = new THREE.Group(); ticketGroup.position.set(-31, 5.68, -7.5); station.add(ticketGroup);
  box(ticketGroup, 'ticket office counter', 0, .63, 0, 10.5, 1.25, 1.2, concreteLight);
  box(ticketGroup, 'counter face', 0, .64, .63, 10.25, .82, .12, signage, { castShadow: false });
  box(ticketGroup, 'ticket office canopy', 0, 2.18, -.2, 11.1, .16, 2.35, steel);
  box(ticketGroup, 'ticket office fascia', 0, 2.55, .91, 10.8, .52, .18, signage);
  // Small luminous label surface on front of the counter canopy.
  const counterSign = makeCanvasTexture((ctx,w,h) => { ctx.fillStyle='#0d4858';ctx.fillRect(0,0,w,h);ctx.fillStyle='#e5f6f7';ctx.font='bold 46px Arial';ctx.textAlign='center';ctx.fillText('TICKETS  ·  INFORMATION',w/2,h*.66); }, 512, 128);
  const cSign = new THREE.Mesh(new THREE.PlaneGeometry(8.6, .78), new THREE.MeshBasicMaterial({ map: counterSign, transparent: false }));
  cSign.position.set(0, 2.55, 1.015); ticketGroup.add(cSign);
  for (let i = 0; i < 3; i++) {
    const tvm = new THREE.Group(); tvm.position.set(-5 + i * 2.5, 0, -2.7); ticketGroup.add(tvm);
    box(tvm, 'ticket vending machine', 0, 1.05, 0, 1.3, 2.1, .75, mat(0xe2e8e6, .48, .15));
    box(tvm, 'TVM screen', 0, 1.38, .39, .92, .65, .035, darkGlass, { castShadow: false });
    box(tvm, 'TVM screen glow', 0, 1.39, .414, .78, .48, .018, mat(0x4aafba, .25, .12, { emissive: 0x175c67, emissiveIntensity: .65 }), { castShadow: false });
    box(tvm, 'TVM ticket slot', 0, .72, .4, .35, .08, .04, steel, { castShadow: false });
    cylinder(tvm, 0, .45, .42, .09, .09, .08, yellow, 12).rotation.x = Math.PI / 2;
  }

  // AFC fare gates: multiple lanes with tap readers and a wider accessible lane.
  const afc = new THREE.Group(); afc.position.set(-2, 5.69, 0); station.add(afc);
  for (let i = 0; i < 5; i++) {
    const z = -5.2 + i * 2.25;
    box(afc, 'fare gate pedestal', 0, .58, z, 2.0, 1.15, .55, mat(0xd6dedc, .38, .22));
    box(afc, 'fare gate status screen', -.08, 1.2, z, .58, .12, .37, mat(0x1b4a4e, .3, .1, { emissive: 0x0a3438, emissiveIntensity: .4 }));
    box(afc, 'fare gate card reader', -.25, 1.28, z + .25, .35, .08, .2, mat(0x7ecac6, .32, .25, { emissive: 0x185a59, emissiveIntensity: .35 }));
    box(afc, 'fare gate swing flap', .76, .93, z, .08, .76, .48, new THREE.MeshStandardMaterial({ color: 0x60b7b9, roughness: .27, transparent: true, opacity: .78 }));
  }
  // Accessible wide lane.
  box(afc, 'accessible fare gate', 0, .55, 7.1, 2.0, 1.1, 1.45, mat(0xe0e5e1, .42, .12));
  box(afc, 'accessible gate indicator', -.2, 1.16, 7.1, .4, .11, .6, mat(0x78c8a0, .25, .1, { emissive: 0x175a3d, emissiveIntensity: .45 }));

  // Stair and escalator runs to the platform. The repeated treads make the circulation legible at a distance.
  function addStairAndEscalator(xStart, zCenter, direction = 1) {
    const group = new THREE.Group(); station.add(group);
    const run = 10.8, rise = 5.55, steps = 17;
    const xDir = direction;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const x = xStart + xDir * t * run;
      const y = 5.95 + t * rise;
      box(group, 'stair tread', x, y, zCenter - 1.75, .78, .18, 2.6, concreteLight);
      box(group, 'stair riser', x - xDir * .32, y - .08, zCenter - 1.75, .12, .28, 2.6, concreteDark, { castShadow: false });
    }
    // Escalator truss, dark moving step band, skirt panels and handrails.
    const x0 = xStart - xDir * .1, x1 = xStart + xDir * run;
    lineBeam(group, [x0, 6.0, zCenter + 1.0], [x1, 11.45, zCenter + 1.0], .18, concreteDark, 6);
    lineBeam(group, [x0, 6.18, zCenter + 1.0], [x1, 11.62, zCenter + 1.0], .06, steelLight, 8);
    lineBeam(group, [x0, 6.0, zCenter + 3.3], [x1, 11.45, zCenter + 3.3], .18, concreteDark, 6);
    lineBeam(group, [x0, 6.18, zCenter + 3.3], [x1, 11.62, zCenter + 3.3], .06, steelLight, 8);
    lineBeam(group, [x0, 6.08, zCenter + 2.15], [x1, 11.4, zCenter + 2.15], .55, mat(0x283a42, .86), 8);
    for (let i = 0; i < 17; i++) {
      const t = i / 16; const x = xStart + xDir * t * run; const y = 6.15 + t * 5.15;
      box(group, 'escalator step', x, y, zCenter + 2.15, .34, .09, 1.75, steelLight, { castShadow: false });
    }
    // Landing plates and small direction markers.
    box(group, 'stair lower landing', xStart - xDir * .9, 5.85, zCenter, 2.2, .2, 5.8, concreteLight);
    box(group, 'stair upper landing', x1 + xDir * .9, 11.5, zCenter, 2.4, .2, 5.8, concreteLight);
    return group;
  }
  addStairAndEscalator(-39, -7.0, 1);
  addStairAndEscalator(27.5, 3.8, 1);
  // Stair balustrades at the open ends.
  for (const x0 of [-39, 27.5]) {
    for (const z of [-9.6, -4.4, 1.2, 6.4]) {
      lineBeam(station, [x0, 6.3, z], [x0 + 10.4, 11.55, z], .055, steelLight, 8);
    }
  }

  // A stylized six-car metro train, stopped alongside both side platforms.
  function buildTrain(zCenter, reverse = false) {
    const train = new THREE.Group(); train.position.z = zCenter; station.add(train);
    const bodyMat = mat(0xd5dcda, .3, .38);
    const roofMat = mat(0x89989a, .42, .4);
    const lowerMat = mat(0x263b45, .38, .35);
    const stripeMat = mat(0x0f8294, .3, .28);
    const windowMat = new THREE.MeshPhysicalMaterial({ color: 0x142c3d, roughness: .12, metalness: .36, clearcoat: .7, clearcoatRoughness: .12 });
    const cars = 6, carLen = 11.4, gap = .22;
    for (let i = 0; i < cars; i++) {
      const x = (i - (cars - 1) / 2) * (carLen + gap);
      const car = new THREE.Group(); car.position.x = x; train.add(car);
      box(car, 'metro car body', 0, 13.66, 0, carLen, 3.28, 3.26, bodyMat);
      box(car, 'metro car roof', 0, 15.34, 0, carLen - .35, .22, 3.05, roofMat);
      box(car, 'metro lower skirt', 0, 12.22, 0, carLen - .25, .45, 3.3, lowerMat);
      box(car, 'metro waist stripe', 0, 13.05, 0, carLen - .05, .23, 3.29, stripeMat, { castShadow: false });
      for (const side of [-1, 1]) {
        // Windows and paired sliding doors on each visible flank.
        for (let j = 0; j < 5; j++) {
          const wx = -4.55 + j * 2.25;
          const isDoor = j === 2;
          if (isDoor) {
            box(car, 'train door window', wx, 14.05, side * 1.646, 1.05, 1.28, .035, windowMat, { castShadow: false });
            box(car, 'train door seam', wx + .58, 13.67, side * 1.67, .045, 2.6, .025, steelLight, { castShadow: false });
            box(car, 'door warning strip', wx, 12.99, side * 1.67, 1.9, .08, .035, yellow, { castShadow: false });
          } else {
            box(car, 'train passenger window', wx, 14.05, side * 1.646, 1.72, 1.25, .035, windowMat, { castShadow: false });
          }
        }
        for (let j = -1; j <= 1; j++) box(car, 'interior ceiling light', j * 3.2, 15.43, side * .2, 1.1, .035, .055, warmLight, { castShadow: false });
      }
      // Bogies and wheels are visible in the gaps below the skirt.
      for (const bx of [-3.6, 3.6]) {
        box(car, 'bogie', bx, 11.96, 0, 1.7, .32, 2.35, concreteDark);
        for (const side of [-1, 1]) cylinder(car, bx, 12.0, side * 1.22, .42, .42, .22, mat(0x202a2e, .5, .45), 16).rotation.x = Math.PI / 2;
      }
    }
    // Distinct cab face at the lead end.
    const leadX = reverse ? -36 : 36;
    box(train, 'train cab face', leadX, 13.75, 0, .22, 2.65, 3.15, bodyMat);
    box(train, 'train cab windscreen', leadX + (reverse ? -.13 : .13), 14.18, 0, .045, 1.13, 2.55, windowMat, { castShadow: false });
    for (const s of [-1, 1]) {
      box(train, 'train headlight', leadX + (reverse ? -.16 : .16), 12.88, s * .96, .07, .22, .3, warmLight, { castShadow: false });
    }
    return train;
  }
  buildTrain(-3.65, false);
  buildTrain(3.65, true);

  // Canopy / roof system: steel portal ribs, slim purlins and translucent roof panels.
  const canopyGlass = new THREE.MeshPhysicalMaterial({ color: 0xaacbd0, roughness: .22, metalness: .2, transparent: true, opacity: .48, side: THREE.DoubleSide, transmission: .08, thickness: .15 });
  for (let x = -54; x <= 54; x += 9) {
    // Main transverse portal frame following the platform roof profile.
    lineBeam(station, [x, 17.65, -13.1], [x, 19.45, 0], .16, steel, 10);
    lineBeam(station, [x, 19.45, 0], [x, 17.65, 13.1], .16, steel, 10);
    lineBeam(station, [x, 17.6, -13.1], [x, 17.6, 13.1], .11, steelLight, 8);
    for (const z of [-12.7, 12.7]) box(station, 'canopy support post', x, 14.75, z, .26, 5.5, .26, steel);
  }
  // Roof wings are kept translucent to preserve visibility of platform furniture below.
  for (const side of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(112, .2, 8.6), canopyGlass);
    roof.position.set(0, 18.45, side * 8.45); roof.rotation.x = side * .045; roof.receiveShadow = true; station.add(roof);
    for (let x = -55; x <= 55; x += 4.5) box(station, 'roof purlin', x, 18.52, side * 8.45, .09, .11, 8.8, steel, { castShadow: false });
    box(station, 'canopy fascia', 0, 17.9, side * 12.75, 113, .55, .28, signage);
  }
  // Signboard along the fascia.
  const fasciaTexture = makeCanvasTexture((ctx,w,h) => {
    ctx.fillStyle='#0a475a'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#e7f4f3'; ctx.font='bold 58px Arial'; ctx.textAlign='center'; ctx.fillText(`${stationName}  ·  MRT LINE 6`,w/2,h*.66);
    ctx.fillStyle='#9ed9d8'; ctx.font='24px Arial'; ctx.fillText('DHAKA MASS TRANSIT COMPANY LIMITED',w/2,h*.9);
  }, 1024, 180);
  const fascia = new THREE.Mesh(new THREE.PlaneGeometry(34, 5.3), new THREE.MeshBasicMaterial({ map: fasciaTexture }));
  fascia.position.set(-34, 18.0, -12.94); fascia.rotation.y = 0; station.add(fascia);

  // Concourse and platform wayfinding signs.
  function makeSign(text, width = 5.2, height = 1.25, bg = '#0b5263') {
    const texture = makeCanvasTexture((ctx,w,h) => {
      ctx.fillStyle = bg; ctx.fillRect(0,0,w,h);
      ctx.fillStyle = '#f3faf8'; ctx.font = 'bold 42px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w/2, h/2);
      ctx.strokeStyle = 'rgba(155,226,228,.65)'; ctx.lineWidth = 5; ctx.strokeRect(4,4,w-8,h-8);
    }, 512, 128);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
    mesh.castShadow = false; return mesh;
  }
  const concourseSign = makeSign('CONCOURSE  /  EXIT', 8.5, 1.8);
  concourseSign.position.set(3, 8.35, -10.45); station.add(concourseSign);
  const platformSign = makeSign('PLATFORM  1  →', 7.2, 1.5);
  platformSign.position.set(11, 16.2, -11.9); platformSign.rotation.x = -.08; station.add(platformSign);
  const platformSign2 = makeSign('PLATFORM  2  →', 7.2, 1.5);
  platformSign2.position.set(11, 16.2, 11.9); platformSign2.rotation.y = Math.PI; platformSign2.rotation.x = -.08; station.add(platformSign2);
  const entrySign = makeSign('ENTRY  /  প্রবেশ', 7.0, 1.45, '#14515c');
  entrySign.position.set(-44, 8.1, 0); entrySign.rotation.y = Math.PI / 2; station.add(entrySign);
  // Small information boards on platform columns.
  for (const side of [-1, 1]) for (const x of [-43, 0, 43]) {
    const p = makeSign('MRT  LINE  6', 3.3, .9, '#174b59'); p.position.set(x, 15.4, side * 11.65); p.rotation.y = side < 0 ? 0 : Math.PI; station.add(p);
  }

  // Lighting fixtures and platform benches / bins.
  for (const side of [-1, 1]) {
    for (let x = -48; x <= 48; x += 16) {
      box(station, 'platform light fitting', x, 17.45, side * 9.15, 5.3, .12, .35, warmLight, { castShadow: false });
      box(station, 'platform bench seat', x + 3, 12.55, side * 9.3, 3.0, .16, .72, steelLight);
      for (const legX of [x + 1.9, x + 4.1]) box(station, 'bench leg', legX, 12.15, side * 9.3, .12, .75, .12, steel);
      box(station, 'platform waste bin', x - 4.5, 12.25, side * 10.6, .62, 1.05, .62, mat(0x426d68, .7));
    }
  }

  // Exterior stairs from street to concourse at both station ends.
  function exteriorStair(x, z, dir) {
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      box(station, 'street access stair', x + dir * t * 9.5, .32 + t * 4.8, z, .8, .2, 4.2, concreteLight);
    }
    lineBeam(station, [x, .65, z - 2.3], [x + dir * 9.5, 5.55, z - 2.3], .06, steelLight);
    lineBeam(station, [x, .65, z + 2.3], [x + dir * 9.5, 5.55, z + 2.3], .06, steelLight);
  }
  exteriorStair(-62, -13.8, 1); exteriorStair(62, 13.8, -1);

  // Keep real-time shadows focused on the major structural masses; tiny repeated details stay lightweight.
  const shadowCasters = new Set([
    'viaduct pier', 'pier capital', 'pier base', 'elevated concrete guideway',
    'longitudinal girder north', 'longitudinal girder south', 'platform slab',
    'concourse floor slab', 'concourse ceiling', 'concourse support column',
    'metro car body', 'metro car roof', 'ticket office canopy', 'canopy support post'
  ]);
  station.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = shadowCasters.has(object.name);
      object.receiveShadow = true;
    }
  });

  if (uttara) {
    const grass = mat(0x659260, .98), bank = mat(0x8aa975, .98);
    const water = new THREE.MeshPhysicalMaterial({ color: 0x397e87, roughness: .22, metalness: .28, clearcoat: .7 });
    // An irregular shoreline leaves the station and its street access unobstructed.
    const shore = new THREE.Shape();
    shore.moveTo(-84, -25);
    shore.bezierCurveTo(-103, 0, -78, 31, -35, 34);
    shore.bezierCurveTo(6, 49, 77, 31, 88, 5);
    shore.bezierCurveTo(102, -25, 52, -43, 10, -32);
    shore.bezierCurveTo(-27, -44, -64, -43, -84, -25);
    for (const [material, scale, y, name] of [[bank, 1.07, -.19, 'lake bank'], [water, 1, -.16, 'Uttara lake']]) {
      const lake = new THREE.Mesh(new THREE.ShapeGeometry(shore, 32), material);
      lake.rotation.x = -Math.PI / 2;
      lake.position.set(-8, y, -80); lake.scale.setScalar(scale); lake.name = name;
      scene.add(lake);
    }
    const trunk = mat(0x74614c, .95), leaves = [mat(0x406f4c), mat(0x537d50), mat(0x75965c)];
    for (let i = 0; i < 72; i++) {
      const angle = rand() * Math.PI * 2;
      const x = -8 + Math.cos(angle) * (100 + rand() * 35);
      const z = -80 + Math.sin(angle) * (51 + rand() * 15);
      if (z > -23 && Math.abs(x) < 78) continue;
      const height = 3 + rand() * 3;
      cylinder(scene, x, height / 2, z, .24, .4, height, trunk, 7);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(height * .7, 1), leaves[i % leaves.length]);
      crown.position.set(x, height + 1, z); crown.scale.y = 1.25; crown.castShadow = true; scene.add(crown);
    }
    for (const [x, z, w, d] of [[-114, 50, 72, 28], [0, 60, 98, 32], [113, 53, 72, 28]])
      box(scene, 'green open area', x, -.17, z, w, .08, d, grass, { castShadow: false });
  }

  // Move the supplied upper deck as one piece when the explorer separates levels.
  const bounds = new THREE.Box3(), center = new THREE.Vector3();
  for (const object of [...station.children]) {
    bounds.setFromObject(object).getCenter(center);
    if (center.y >= 9.3) platform.add(object);
  }
  let modelTriangles = 0;
  const resources = { geometries: new Set(), materials: new Set(materialCache.values()), textures: new Set([concreteTexture, asphaltTexture]) };
  for (const group of [scene, platform]) group.traverse(object => {
    if (!object.isMesh) return;
    modelTriangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
    resources.geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      resources.materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.textures.add(value);
    }
  });
  // Batch static meshes without changing their geometry, textures or shadows.
  for (const group of [scene, platform]) {
    group.updateMatrixWorld(true);
    const batches = new Map(), meshes = [];
    group.traverse(mesh => {
      if (!mesh.isMesh) return;
      const key = `${mesh.material.uuid}:${mesh.castShadow}:${mesh.receiveShadow}`;
      if (!batches.has(key)) batches.set(key, { material: mesh.material, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, parts: [] });
      const part = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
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
      mesh.castShadow = batch.castShadow; mesh.receiveShadow = batch.receiveShadow; group.add(mesh);
    }
  }
  return {
    stationName, modelTriangles,
    surroundings: uttara ? 'lake-and-greenery' : 'urban',
    dispose() {
      for (const geometry of resources.geometries) geometry.dispose();
      for (const material of resources.materials) material.dispose();
      for (const texture of resources.textures) texture.dispose();
    }
  };
}
