import * as THREE from 'three';
import { createSpecialDeck } from './decks.js';
import { trackPosition, RING_RADIUS, RING_CIRCUMFERENCE } from './track.js';

// tabasargames · Assemble the playable corridor once. Changing decks swaps
// scenery and collision candidates while retaining the same circular track.
export function createInterior() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#10152d');
  scene.fog = new THREE.Fog('#10152d', 24, 95);
  const camera = new THREE.PerspectiveCamera(
    48,
    innerWidth / innerHeight,
    0.1,
    120,
  );
  scene.add(new THREE.HemisphereLight(0xdafaff, 0x5b366d, 2));
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(5, 12, 8);
  scene.add(light);
  const mat = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, ...extra });
  const floorMat = mat('#343c70');
  const stripeMat = mat('#a6f6da', {
    emissive: '#1a8e79',
    emissiveIntensity: 0.7,
  });
  for (let s = 0; s < RING_CIRCUMFERENCE; s += 2) {
    const floorPiece = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.35, 2.08),
      floorMat,
    );
    floorPiece.position.copy(trackPosition(0, -0.3, s));
    floorPiece.rotation.y = -s / RING_RADIUS;
    scene.add(floorPiece);
  }
  for (let z = 4; z > -310; z -= 4) {
    for (const x of [-3.9, 3.9]) {
      const s = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.15, 2.2),
        stripeMat,
      );
      s.position.set(x, 0.02, z);
      scene.add(s);
    }
  }
  // Structural ribs, windows and running lights give the route a readable scale.
  const hull = mat('#58628f', { metalness: 0.35, roughness: 0.55 });
  const neon = mat('#84ffe4', { emissive: '#33d0ae', emissiveIntensity: 1.3 });
  const violet = mat('#b6a1ff', {
    emissive: '#5b40ad',
    emissiveIntensity: 0.6,
  });
  const darkMetal = mat('#20294b', { metalness: 0.55, roughness: 0.45 });
  const coral = mat('#ff8f9f', { emissive: '#b52c60', emissiveIntensity: 0.3 });
  const gold = mat('#ffcf82', { emissive: '#b06525', emissiveIntensity: 0.4 });
  const shell = mat('#ece5d8', { metalness: 0.15, roughness: 0.6 });
  const leaf = mat('#82d7a7');
  // Reusable display panel on the far wall, clear of the player's path.
  function makeWallDisplay(title, subtitle) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#172848';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#80f3d9';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, 496, 240);
    ctx.fillStyle = '#8cf6d9';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('CORE / SYSTEMS', 35, 51);
    ctx.fillStyle = '#f2f5ff';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(title, 35, 123);
    ctx.fillStyle = '#f1b98f';
    ctx.font = 'bold 27px sans-serif';
    ctx.fillText(subtitle, 35, 185);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.2),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
    );
    screen.rotation.y = Math.PI / 2;
    return screen;
  }
  const displays = [
    makeWallDisplay('DOCK 01', 'WELCOME ABOARD'),
    makeWallDisplay('CAUTION', 'VARIABLE GRAVITY'),
    makeWallDisplay('MAINTENANCE', 'CORE ACCESS'),
  ];
  const glazing = [];
  for (let z = 0; z > -310; z -= 8) {
    // Leave the camera-facing side open so the character is never hidden.
    for (const side of [-1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5, 0.35), hull);
      pillar.position.set(side * 4.2, 2.3, z);
      scene.add(pillar);
      const lightStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 2.4, 0.4),
        neon,
      );
      lightStrip.position.set(side * 4.05, 2.1, z);
      scene.add(lightStrip);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 8), violet);
      rail.position.set(side * 4.3, 4.8, z - 4);
      scene.add(rail);
      const windowFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 2.2, 5.4),
        hull,
      );
      windowFrame.position.set(side * 4.28, 2.8, z - 4);
      scene.add(windowFrame);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 1.9, 5),
        mat('#182851', {
          emissive: '#142149',
          emissiveIntensity: 0.5,
          metalness: 0.5,
        }),
      );
      glass.position.set(side * 4.2, 2.8, z - 4);
      scene.add(glass);
      glazing.push(glass, windowFrame);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.22, 0.35), hull);
    beam.position.set(0, 4.9, z);
    scene.add(beam);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2, 0.035, 0.5), neon);
    panel.position.set(0, -0.09, z - 3);
    scene.add(panel);
  }
  for (let i = 0; i < 18; i++) {
    const z = -8 - i * 16;
    // Mechanical equipment alternates with screens to give every section texture.
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 1.35, 1.9),
      darkMetal,
    );
    box.position.set(-3.93, 1.15, z - 3);
    scene.add(box);
    for (let j = 0; j < 3; j++) {
      const meter = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.12, 0.32),
        j === 2 ? coral : neon,
      );
      meter.position.set(-3.69, 1.55 - j * 0.32, z - 3);
      scene.add(meter);
    }
    const duct = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 7, 8),
      gold,
    );
    duct.rotation.x = Math.PI / 2;
    duct.position.set(-3.92, 4.4, z - 4);
    scene.add(duct);
    if (i % 3 === 0) {
      const display = displays[Math.floor(i / 3) % 3].clone();
      display.position.set(-3.98, 2.9, z - 2);
      scene.add(display);
    }
    const floorPlate = new THREE.Mesh(
      new THREE.BoxGeometry(7.4, 0.025, 0.09),
      darkMetal,
    );
    floorPlate.position.set(0, -0.09, z);
    scene.add(floorPlate);
  }
  // The outer ring is a lived-in arrival and maintenance deck: lockers,
  // inspection instruments and small planters break up the repeating corridor.
  const arrivalDecor = [];
  for (let i = 0; i < 9; i++) {
    const z = -14 - i * 32;
    const cabinet = new THREE.Group();
    const cabinetBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 1.6, 1.25),
      shell,
    );
    cabinetBody.position.y = 0.8;
    cabinet.add(cabinetBody);
    const face = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.25, 1.03),
      darkMetal,
    );
    face.position.set(0.3, 0.86, 0);
    cabinet.add(face);
    const faceStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.13, 0.85),
      coral,
    );
    faceStrip.position.set(0.34, 1.3, 0);
    cabinet.add(faceStrip);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.32, 0.08),
      gold,
    );
    handle.position.set(0.35, 0.75, 0.3);
    cabinet.add(handle);
    cabinet.position.set(-3.78, 0, z);
    scene.add(cabinet);
    arrivalDecor.push(cabinet);
    const planter = new THREE.Group();
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.27, 0.46, 8),
      coral,
    );
    pot.position.y = 0.25;
    planter.add(pot);
    for (let n = 0; n < 5; n++) {
      const frond = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), leaf);
      frond.scale.set(0.65, 1.8, 0.65);
      frond.rotation.z = (n - 2) * 0.35;
      frond.position.set(0, 0.68, (n - 2) * 0.11);
      planter.add(frond);
    }
    planter.position.set(-3.65, 0, z - 5);
    scene.add(planter);
    arrivalDecor.push(planter);
  }
  // A prominent striped docking arch announces the first section of the deck.
  const dock = new THREE.Group();
  const dockFrame = mat('#f5d4a5');
  for (const side of [-1]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 4.2, 0.55),
      dockFrame,
    );
    post.position.set(side * 4.15, 2.1, 0);
    dock.add(post);
    for (let j = 0; j < 4; j++) {
      const marking = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.35, 0.59),
        coral,
      );
      marking.position.set(side * 4.15, 0.5 + j * 0.9, 0);
      dock.add(marking);
    }
  }
  const header = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 0.48, 0.55),
    dockFrame,
  );
  header.position.y = 4.3;
  dock.add(header);
  for (let i = 0; i < 5; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 6),
      i === 2 ? coral : neon,
    );
    bulb.position.set((i - 2) * 0.42, 4.3, 0.31);
    dock.add(bulb);
  }
  dock.position.z = -4;
  scene.add(dock);
  arrivalDecor.push(dock);
  const stars = new THREE.BufferGeometry(),
    coords = [];
  for (let i = 0; i < 450; i++)
    coords.push(
      (Math.random() - 0.5) * 110,
      Math.random() * 60 - 10,
      -Math.random() * 100 + 15,
    );
  stars.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  scene.add(
    new THREE.Points(
      stars,
      new THREE.PointsMaterial({ color: 0xc8d9ff, size: 0.12 }),
    ),
  );
  const astronaut = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 24, 16),
    mat('#ffb4b5'),
  );
  body.scale.set(0.85, 1, 0.7);
  astronaut.add(body);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 24, 16),
    mat('#334879', { metalness: 0.3, roughness: 0.2 }),
  );
  visor.position.set(0, 0.13, -0.36);
  visor.scale.set(1, 0.7, 0.5);
  astronaut.add(visor);
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.7, 0.35),
    mat('#ffe5a3'),
  );
  pack.position.set(0, 0, 0.38);
  astronaut.add(pack);
  for (const x of [-0.42, 0.42]) {
    const arm = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 8),
      mat('#ffdad0'),
    );
    arm.position.set(x, -0.05, 0);
    astronaut.add(arm);
  }
  scene.add(astronaut);
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.25, 4, 8),
      mat('#ffe1d8'),
    );
    leg.position.set(side * 0.2, -0.48, 0);
    astronaut.add(leg);
    legs.push(leg);
  }
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8),
    gold,
  );
  antenna.position.set(0.24, 0.61, 0);
  astronaut.add(antenna);
  const antennaTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 10, 8),
    neon,
  );
  antennaTip.position.set(0.24, 0.8, 0);
  astronaut.add(antennaTip);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), neon);
  badge.position.set(0.18, -0.12, -0.488);
  astronaut.add(badge);
  const visorGlimmer = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 10, 6),
    mat('#dcfff9', { emissive: '#81dacd', emissiveIntensity: 0.7 }),
  );
  visorGlimmer.scale.set(1.8, 0.45, 0.3);
  visorGlimmer.position.set(-0.1, 0.21, -0.54);
  astronaut.add(visorGlimmer);
  const obstacles = [];
  for (let i = 0; i < 28; i++) {
    const g = new THREE.Group();
    const x = [-2.1, 0, 2.1, 0, 2.1, -2.1][i % 6];
    const low = i % 3 === 0;
    if (low) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 0.85, 0.9),
        mat('#ffb459'),
      );
      crate.position.y = 0.43;
      g.add(crate);
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.12, 0.94),
        mat('#553c67'),
      );
      band.position.y = 0.48;
      g.add(band);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.08), neon);
      lamp.position.set(0, 0.7, 0.47);
      g.add(lamp);
    } else {
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 0.55, 8),
        mat('#ff8dad'),
      );
      shade.rotation.z = Math.PI;
      shade.position.y = 2.5;
      g.add(shade);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 12, 10),
        mat('#fff1a6', { emissive: '#ffcb68', emissiveIntensity: 1 }),
      );
      bulb.position.y = 2.18;
      g.add(bulb);
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8),
        mat('#e8e4ff'),
      );
      cord.position.y = 3.65;
      g.add(cord);
    }
    g.position.set(x, 0, -20 - i * 9);
    scene.add(g);
    obstacles.push({ mesh: g, z: g.position.z, x, low, hit: false });
  }
  // Each hatch has a generous opening; the player can move sideways through it.
  for (let i = 0; i < 7; i++) {
    const z = -45 - i * 32,
      opening = [-1.5, 1.5, 0][i % 3],
      group = new THREE.Group();
    const door = mat('#fd86a7', {
      emissive: '#a33460',
      emissiveIntensity: 0.5,
    });
    for (const [left, right] of [
      [-4, opening - 1.45],
      [opening + 1.45, 4],
    ]) {
      const width = right - left,
        panel = new THREE.Mesh(new THREE.BoxGeometry(width, 3.8, 0.45), door);
      panel.position.set((left + right) / 2, 1.9, 0);
      group.add(panel);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 3.8, 0.55), neon);
      trim.position.set(left < opening ? right : left, 1.9, 0);
      group.add(trim);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 0.55), hull);
    top.position.y = 4;
    group.add(top);
    group.position.z = z;
    scene.add(group);
    for (const side of [-1, 1]) {
      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.15, 1.5),
        gold,
      );
      marker.position.set(opening + side * 1.4, 0.08, 2);
      group.add(marker);
    }
    obstacles.push({ mesh: group, z, x: opening, hatch: true, hit: false });
  }
  const gate = new THREE.Group();
  const gateMat = mat('#92ffd4', {
    emissive: '#49e1a8',
    emissiveIntensity: 0.7,
  });
  for (const x of [-2.5, 2.5]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4, 0.3), gateMat);
    p.position.set(x, 2, 0);
    gate.add(p);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 0.3), gateMat);
  lintel.position.y = 4;
  gate.add(lintel);
  gate.position.z = -80;
  scene.add(gate);
  const firstPivotMarker = gate.clone();
  firstPivotMarker.traverse((part) => {
    if (part.isMesh) part.material = gold;
  });
  scene.add(firstPivotMarker);
  const boosts = [];
  for (let i = 0; i < 6; i++) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.07, 1.5), neon);
    pad.position.set(i % 2 ? 2 : -2, 0.04, -31 - i * 38);
    scene.add(pad);
    boosts.push({
      mesh: pad,
      x: pad.position.x,
      distance: -pad.position.z,
      hit: false,
    });
  }
  // Place the corridor modules and obstacle groups around the loop. The floor
  // segments already use world coordinates and are left untouched.
  for (const object of [...scene.children]) {
    if (object.isLight || object === stars || object === astronaut) continue;
    if (
      object.geometry?.type === 'BoxGeometry' &&
      object.geometry.parameters.width === 8 &&
      object.geometry.parameters.depth === 2.08
    )
      continue;
    const p = object.position.clone();
    const s = -p.z;
    object.position.copy(trackPosition(p.x, p.y, s));
    object.rotation.y -= s / RING_RADIUS;
  }
  // The next deck reuses the collision layout but has its own visual language:
  // warm reactor panels, violet conduits and gravity-control equipment.
  const gravityDecor = new THREE.Group();
  scene.add(gravityDecor);
  const reactorFrame = mat('#353364', { metalness: 0.5, roughness: 0.4 });
  const reactorGlow = mat('#ffa767', {
    emissive: '#ef632b',
    emissiveIntensity: 1.1,
  });
  const reactorCool = mat('#c8a8ff', {
    emissive: '#7747db',
    emissiveIntensity: 0.8,
  });
  for (let i = 0; i < 19; i++) {
    const s = 6 + i * 16,
      equipment = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 2.2, 1.55),
      reactorFrame,
    );
    base.position.y = 1.2;
    equipment.add(base);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.35, 0.95),
      reactorCool,
    );
    glass.position.set(0.31, 1.3, 0);
    equipment.add(glass);
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.055, 8, 24),
      reactorGlow,
    );
    coil.rotation.y = Math.PI / 2;
    coil.position.set(0.38, 1.3, 0);
    equipment.add(coil);
    for (let j = 0; j < 3; j++) {
      const indicator = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.1, 0.2),
        reactorGlow,
      );
      indicator.position.set(0.36, 0.48 + j * 0.18, 0.52);
      equipment.add(indicator);
    }
    equipment.position.copy(trackPosition(-3.7, 0, s));
    equipment.rotation.y = -s / RING_RADIUS;
    gravityDecor.add(equipment);
    const conduit = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.15, 5.2),
      reactorCool,
    );
    conduit.position.copy(trackPosition(-3.95, 4.5, s + 4));
    conduit.rotation.y = -(s + 4) / RING_RADIUS;
    gravityDecor.add(conduit);
  }
  gravityDecor.visible = false;
  const gravityDisplays = [
    makeWallDisplay('GRAVITY 02', 'FIELD CONTROL'),
    makeWallDisplay('SYSTEM', 'CALIBRATING PIVOTS'),
    makeWallDisplay('REACTOR', 'POWER ONLINE'),
  ];
  const gravityColors = {
    '343c70': '393353',
    '58628f': '746283',
    a6f6da: 'ffc47f',
    '84ffe4': 'ffba83',
    b6a1ff: 'd8b4ff',
    '20294b': '251c3d',
    ff8f9f: 'ffad69',
    ffcf82: 'b99cff',
    ece5d8: 'f3d4bd',
  };
  const hydroColors = {
    '343c70': '26403e',
    '58628f': 'a2b79f',
    a6f6da: '80e0ab',
    '84ffe4': '74e2c6',
    b6a1ff: 'ffdca1',
    '20294b': '193b37',
    ff8f9f: 'efa1a8',
    ffcf82: 'b5d89a',
    182851: '164649',
  };
  const workshopColors = {
    '343c70': '353842',
    '58628f': '738696',
    a6f6da: 'e9be78',
    '84ffe4': '9de7fc',
    b6a1ff: 'dd6344',
    '20294b': '212634',
    ff8f9f: 'e77050',
    ffcf82: 'eeb14c',
    182851: '31374b',
  };
  const deckPalettes = [
    null,
    gravityColors,
    hydroColors,
    workshopColors,
    { '343c70': '284457', '58628f': '9abac8', '84ffe4': 'b7dcff' },
    { '343c70': '1c2946', '58628f': '877b55', '84ffe4': 'ffdc91' },
    { '343c70': '3b3238', '58628f': '895740', '84ffe4': 'ff9f58' },
    { '343c70': '302943', '58628f': '675e88', '84ffe4': 'cfb2ff' },
  ];
  const wallDisplays = [
    displays,
    gravityDisplays,
    [
      makeWallDisplay('HYDROPONICS 03', 'ORBITAL IRRIGATION'),
      makeWallDisplay('CROPS', 'NUTRIENT LINE'),
      makeWallDisplay('NURSERY', 'GROW LIGHTS'),
    ],
    [
      makeWallDisplay('WORKSHOP 04', 'ORBITAL ASSEMBLY'),
      makeWallDisplay('HOISTS', 'SUSPENDED LOAD'),
      makeWallDisplay('ASSEMBLY', 'PIVOT ACCESS'),
    ],
  ];
  const variantsByMaterial = new Map();
  for (const [name, system] of [
    ['CRYOGENICS', 'VALVE PRESSURE'],
    ['OBSERVATORY', 'STAR CHART'],
    ['PROPULSION', 'COIL CHARGE'],
    ['CORE', 'GRAVITY FIELD'],
  ]) {
    wallDisplays.push([
      makeWallDisplay(name, system),
      makeWallDisplay('TELEMETRY', system),
      makeWallDisplay(name, 'CORE LINK'),
    ]);
  }
  // Recessed service bays on the far wall leave both gameplay cameras clear.
  const liner = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    darkMetal,
    32 * 4,
  );
  const fitting = new THREE.Object3D();
  for (let bay = 0; bay < 32; bay++) {
    const along = (bay * RING_CIRCUMFERENCE) / 32;
    const parts = [
      [-4.14, 0.63, 0.22, 0.92, 7.1],
      [-3.93, 4.32, 0.38, 0.17, 7.8],
      [-3.63, 4.65, 0.85, 0.19, 0.46],
      [-3.97, 1.17, 0.32, 0.08, 6.7],
    ];
    parts.forEach(([x, y, w, h, d], j) => {
      fitting.position.copy(trackPosition(x, y, along));
      fitting.rotation.y = -along / RING_RADIUS;
      fitting.scale.set(w, h, d);
      fitting.updateMatrix();
      liner.setMatrixAt(4 * bay + j, fitting.matrix);
    });
  }
  scene.add(liner);
  const ringMaterials = [];
  scene.traverse((object) => {
    if (
      !object.isMesh ||
      object === astronaut ||
      object.parent === astronaut ||
      object === gate ||
      object.parent === gate ||
      object === firstPivotMarker ||
      object.parent === firstPivotMarker
    )
      return;
    if (
      gravityDecor === object ||
      gravityDecor === object.parent ||
      object.parent?.parent === gravityDecor
    )
      return;
    const original = object.material;
    if (Array.isArray(original)) return;
    const key = original.color?.getHexString();
    const screenIndex = displays.findIndex(
      (display) =>
        display.material.map && display.material.map === original.map,
    );
    if (!deckPalettes.some((palette) => palette?.[key]) && screenIndex < 0)
      return;
    if (!variantsByMaterial.has(original)) {
      const variants = deckPalettes.map((palette, index) => {
        if (!palette || (!palette[key] && screenIndex < 0)) return original;
        const material = original.clone();
        if (palette[key]) {
          material.color.set('#' + palette[key]);
          if (original.emissive?.getHex())
            material.emissive.copy(material.color).multiplyScalar(0.35);
        }
        if (screenIndex >= 0)
          material.map = wallDisplays[index][screenIndex].material.map;
        return material;
      });
      variantsByMaterial.set(original, variants);
    }
    ringMaterials.push({ object, variants: variantsByMaterial.get(original) });
  });
  const originalObstacles = obstacles.slice();
  const specialDecks = new Map();
  function setRingAppearance(index, exitDistance) {
    for (const panel of glazing) panel.visible = index !== 5;
    gravityDecor.visible = index === 1;
    for (const mesh of arrivalDecor) mesh.visible = index === 0;
    for (const { object, variants } of ringMaterials)
      object.material = variants[index] ?? variants[0];
    if (index >= 2 && !specialDecks.has(index)) {
      const deck = createSpecialDeck(index, trackPosition, RING_RADIUS);
      scene.add(deck.group);
      specialDecks.set(index, deck);
    }
    for (const [number, deck] of specialDecks)
      deck.group.visible = number === index;
    for (const obstacle of originalObstacles) obstacle.mesh.visible = index < 2;
    const active = specialDecks.get(index)?.obstacles ?? originalObstacles;
    const clear = active.filter((o) => {
      if (!o.mesh || !o.hatch) return true;
      const delta =
        THREE.MathUtils.euclideanModulo(
          exitDistance + o.z + RING_CIRCUMFERENCE / 2,
          RING_CIRCUMFERENCE,
        ) -
        RING_CIRCUMFERENCE / 2;
      o.mesh.visible = Math.abs(delta) > 16;
      return o.mesh.visible;
    });
    obstacles.splice(0, obstacles.length, ...clear);
    const sky = [
      '#10152d',
      '#141126',
      '#0c2527',
      '#151d29',
      '#163046',
      '#070e22',
      '#331e20',
      '#231636',
    ][index];
    scene.background.set(sky);
    scene.fog.color.set(sky);
  }
  return {
    scene,
    camera,
    mat,
    darkMetal,
    astronaut,
    body,
    visor,
    pack,
    legs,
    obstacles,
    boosts,
    gate,
    firstPivotMarker,
    specialDecks,
    setRingAppearance,
  };
}
