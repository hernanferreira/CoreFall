import * as THREE from 'three';
import { createTransit, TRANSIT_DURATION } from './transit.js';
import { createExteriorScene } from './exterior.js';
import './style.css';
import { createCrewMember } from './crew.js';
import {
  startMission,
  retryMission,
  finishMission,
  historySummary,
  clearRing,
} from './history.js';
import {
  enableAudio,
  getVolume,
  setVolume,
  music,
  tickMusic,
  effect,
  transferSound,
} from './audio.js';
import { createInterior } from './interior.js';
import {
  trackPosition,
  RING_RADIUS,
  RING_CIRCUMFERENCE,
  pivotSteps,
} from './track.js';
import { decks, suits, flightProfiles } from './config.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.querySelector('.scene').append(renderer.domElement);
const {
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
} = createInterior();

// The opening model uses a hierarchy of gimbals: every inner ring inherits
// the orientation of its parent, then turns 45 degrees around its own pivots.
const { introScene, introCamera, gimbals } = createExteriorScene(
  innerWidth / innerHeight,
);
let introTime = 0;
function setupGimbals() {
  for (const g of gimbals) {
    g.pivot = Math.floor(Math.random() * 4);
    const pivot = (g.pivot * Math.PI) / 4;
    g.axis.set(Math.cos(pivot), Math.sin(pivot), 0);
    g.angle = ((Math.random() < 0.5 ? -1 : 1) * Math.PI) / 4;
    g.joint.quaternion.identity();
    g.hubs.rotation.z = pivot;
  }
}
const transit = createTransit(introScene, introCamera);
const keys = new Set();
const recoveryDuration = 1.6;
let baseSpeed = 5.2;
let phaseLengths = [15, 15];
const trackUp = new THREE.Vector3(0, 1, 0);
const worldHeading = new THREE.Quaternion();
const localRoll = new THREE.Quaternion();
const rollAxis = new THREE.Vector3();
const cameraAim = new THREE.Vector3();
const number = (index) => String(index + 1).padStart(2, '0');
let state = 'menu';
let last = 0,
  elapsed = 0,
  transferTime = 0,
  idleTime = 0;
let ringIndex = 0,
  startPoint = 0,
  exitPoint = 0,
  startDistance = 0,
  routeLength = 1;
let mode = 0,
  phase = 0,
  transition = 0;
let distance = 0,
  x = 0,
  y = 0.55,
  vy = 0,
  shields = 3;
let invulnerable = 0,
  boostTime = 0,
  recovery = 0,
  spinSign = 1,
  fatalImpact = false;
let rigInForeground = false;

// Draw the whole suit together throughout recovery, even beside an opaque hatch.
const impactScene = new THREE.Scene();
scene.children
  .filter((child) => child.isLight)
  .forEach((light) => impactScene.add(light.clone()));
function foregroundSuit(active) {
  if (rigInForeground === active) return;
  (active ? impactScene : scene).add(astronaut);
  rigInForeground = active;
}

// Outer Dock: an open mechanical iris and three approach lights on the curve.
const iris = new THREE.Group();
const irisSteel = mat('#537188', { metalness: 0.7, roughness: 0.32 });
const signalColor = '#39ffdc';
function irisBand(inner, outer, start, arc, depth, material) {
  const geometry = new THREE.RingGeometry(inner, outer, 48, 1, start, arc);
  const band = new THREE.Mesh(geometry, material);
  band.position.set(0, 2.15, depth);
  iris.add(band);
}
irisSteel.side = THREE.DoubleSide;
const signal = new THREE.MeshBasicMaterial({
  color: signalColor,
  side: THREE.DoubleSide,
});
irisBand(3.25, 3.65, 0, 2 * Math.PI, 0, irisSteel);
irisBand(3.49, 3.56, 0, 2 * Math.PI, 0.03, signal);
const irisLeaves = [];
for (let i = 0; i < 8; i++) {
  const angle = (i * Math.PI) / 4;
  const blade = new THREE.Shape();
  // Each sector folds back towards its perimeter hinge as the pilot arrives.
  blade.moveTo(0, 0);
  blade.lineTo(-3.29, 0);
  blade.lineTo(-0.96, 2.33);
  blade.quadraticCurveTo(-0.3, 1.73, 0, 0);
  const hinge = new THREE.Group();
  hinge.position.set(
    3.29 * Math.cos(angle),
    2.15 + 3.29 * Math.sin(angle),
    0.06,
  );
  hinge.rotation.z = angle;
  iris.add(hinge);
  const leaf = new THREE.Mesh(
    new THREE.ExtrudeGeometry(blade, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 1,
    }),
    mat(i % 2 ? '#899fb2' : '#566d86', {
      metalness: 0.52,
      side: THREE.DoubleSide,
    }),
  );
  hinge.add(leaf);
  irisLeaves.push(leaf);
  irisBand(2.87, 2.97, angle + 0.16, 0.31, 0.19, signal);
}
scene.add(iris);
const approachLights = [24, 15, 6].map((offset) => {
  const material = new THREE.MeshBasicMaterial({ color: signalColor });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 3.4), material);
  scene.add(strip);
  return { offset, strip };
});

function chooseRoute() {
  startPoint = Math.floor(Math.random() * 8);
  startDistance = (startPoint * RING_CIRCUMFERENCE) / 8;
  const pivot = gimbals[Math.min(ringIndex + 1, gimbals.length - 1)].pivot;
  const { first: firstSteps, exit: exitSteps } = pivotSteps(startPoint, pivot);
  exitPoint = (startPoint + exitSteps) % 8;
  routeLength = (exitSteps * RING_CIRCUMFERENCE) / 8;
  function placeGate(object, sectors) {
    const along = startDistance + (sectors * RING_CIRCUMFERENCE) / 8;
    object.position.copy(trackPosition(0, 0, along));
    object.rotation.y = -along / RING_RADIUS;
  }
  placeGate(firstPivotMarker, firstSteps);
  placeGate(gate, exitSteps);
  const dockExit = true;
  gate.visible = !dockExit;
  iris.visible = dockExit;
  placeGate(iris, exitSteps);
  for (const { offset, strip } of approachLights) {
    const along = startDistance + routeLength - offset;
    strip.position.copy(trackPosition(3.65, 1.4, along));
    strip.rotation.y = -along / RING_RADIUS;
    strip.visible = dockExit;
  }
}

// A retry restores the current checkpoint. Only entering a new ring selects a new route.
function resetAttempt() {
  music(ringIndex + 1);
  setRingAppearance(ringIndex, startDistance + routeLength);
  foregroundSuit(false);
  document.body.classList.remove('intro-active', 'at-port');
  mode =
    phase =
    transition =
    distance =
    x =
    vy =
    invulnerable =
    boostTime =
    recovery =
      0;
  y = 0.55;
  fatalImpact = false;
  shields = decks[ringIndex].shield;
  obstacles.forEach((o) => {
    o.hit = false;
  });
  boosts.forEach((b) => {
    b.hit = false;
  });
  $('overlay').classList.add('hidden');
  $('deckName').textContent = decks[ringIndex].name;
  $('ringLabel').textContent = 'Ring ' + number(ringIndex);
  state = 'playing';
  last = performance.now();
}

function newGame() {
  const profile =
    flightProfiles[historySummary().attempts % flightProfiles.length];
  baseSpeed = profile.speed;
  phaseLengths = profile.phases;
  enableAudio();
  music(0);
  startMission();
  clearInputs();
  state = 'intro';
  ringIndex = 0;
  setupGimbals();
  chooseRoute();
  introTime = 0;
  elapsed = 0;
  document.body.classList.remove('at-port');
  document.body.classList.add('intro-active');
  $('overlay').classList.add('hidden');
  last = performance.now();
}

function beginTransfer() {
  transferSound('launch');
  music(-1);
  state = 'transfer';
  distance = routeLength;
  foregroundSuit(false);
  transferTime = 0;
  transit.start(gimbals, ringIndex, exitPoint);
  document.body.classList.add('intro-active');
}

function jump() {
  if (state !== 'playing' || transition || recovery) return;
  if (mode === 1) vy = 4.4;
  else if (y <= 0.57) vy = 6.8;
}
addEventListener('keydown', (event) => {
  if (
    state === 'repair' &&
    ['ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)
  ) {
    event.preventDefault();
    if (event.repeat) return;
    const switches = [...$('overlay').querySelectorAll('.switches button')];
    const selected = Math.max(0, switches.indexOf(document.activeElement));
    if (event.code === 'Space') switches[selected].click();
    else
      switches[(selected + (event.code === 'ArrowRight' ? 1 : 2)) % 3].focus();
    return;
  }
  if (state !== 'playing') return;
  if (['ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp'].includes(event.code))
    event.preventDefault();
  keys.add(event.code);
  if (!event.repeat && ['Space', 'ArrowUp'].includes(event.code)) jump();
});
addEventListener('keyup', (event) => keys.delete(event.code));
const touchControls = $('touchControls');
const heldPointers = new Map();
const hasTouch =
  navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches;
if (hasTouch)
  document.querySelector('.control-guide').textContent =
    'Hold ◀ or ▶ to move. Tap Boost to jump or fly.';
touchControls.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('button');
  if (!button || state !== 'playing') return;
  event.preventDefault();
  button.setPointerCapture(event.pointerId);
  heldPointers.set(event.pointerId, button.dataset.action);
  if (button.dataset.action === 'Space') jump();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  touchControls.addEventListener(type, (event) =>
    heldPointers.delete(event.pointerId),
  );
}
function clearInputs() {
  keys.clear();
  heldPointers.clear();
}
addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearInputs();
});
const menuCard = $('overlay').querySelector('.card');
const menuMarkup = menuCard.innerHTML;
const gearMemory = new Map();
function gearGet(k) {
  try {
    return localStorage.getItem('corefall.gear.' + k) ?? gearMemory.get(k);
  } catch {
    return gearMemory.get(k);
  }
}
function gearSet(k, v) {
  gearMemory.set(k, v);
  try {
    localStorage.setItem('corefall.gear.' + k, v);
  } catch {}
}
const owned = (i) => i === 0 || gearGet('owned.' + i) === 'yes';
const balance = () =>
  historySummary().earned -
  suits.reduce((sum, s, i) => sum + (owned(i) ? s[1] : 0), 0);
const eva = new THREE.Group();
astronaut.add(eva);
for (const side of [-1, 1]) {
  const tank = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.12, 0.5, 4, 10),
    mat('#faf8e9'),
  );
  tank.position.set(side * 0.27, 0, 0.53);
  eva.add(tank);
  const cuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.035, 6, 16),
    mat('#913e3f'),
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(side * 0.42, -0.1, 0);
  eva.add(cuff);
}
const pilotNames = ['Original', 'Brinco', 'Remache', 'Órbita'];
const defaultParts = astronaut.children.filter((part) => part !== eva);
const crew = [1, 2, 3].map(createCrewMember);
crew.forEach((member) => astronaut.add(member.group));
let pilot = Math.max(0, pilotNames.indexOf(gearGet('pilot')));
function wear(i) {
  defaultParts.forEach((part) => (part.visible = pilot === 0));
  crew.forEach((member, index) => {
    member.group.visible = pilot === index + 1;
    if (member.group.visible) member.wear(i ? suits[i] : null);
  });
  const suit = suits[i];
  body.material.color.set(suit[2]);
  visor.material.color.set(suit[3]);
  pack.material.color.set(suit[4]);
  eva.visible = i === 4;
  for (const leg of legs) leg.material.color.set(i ? suit[2] : '#ffe1d8');
  for (const arm of astronaut.children.filter(
    (p) => p.geometry?.parameters.radius === 0.16,
  ))
    arm.material.color.set(i ? suit[2] : '#ffdad0');
}
const equipped = () => {
  const id = Number(gearGet('equipped') || 0);
  return suits[id] && owned(id) ? id : 0;
};
wear(equipped());
const fittingRoom = new THREE.Scene();
fittingRoom.background = new THREE.Color('#101e2e');
const fittingCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
const mannequin = astronaut.clone();
fittingRoom.add(
  mannequin,
  new THREE.HemisphereLight('#ecffff', '#526083', 2.4),
);
const rim = new THREE.DirectionalLight('#a0eeff', 3);
rim.position.set(-3, 3, 2);
fittingRoom.add(rim);
const keyLight = new THREE.DirectionalLight('#fff0cc', 2.6);
keyLight.position.set(2, 3, -3);
fittingRoom.add(keyLight);
const stand = new THREE.Mesh(
  new THREE.CylinderGeometry(0.96, 1.05, 0.13, 64),
  irisSteel,
);
stand.position.y = -0.83;
fittingRoom.add(stand);
const halo = new THREE.Mesh(
  new THREE.TorusGeometry(0.95, 0.013, 8, 80),
  signal,
);
halo.rotation.x = Math.PI / 2;
halo.position.y = -0.76;
fittingRoom.add(halo);
let turntable = 0;
function drawLocker(dt) {
  const stage = renderer.domElement.parentElement;
  const width = stage.clientWidth,
    height = stage.clientHeight;
  if (!width || !height) return;
  const ratio = renderer.getPixelRatio();
  if (
    renderer.domElement.width !== Math.floor(width * ratio) ||
    renderer.domElement.height !== Math.floor(height * ratio)
  )
    renderer.setSize(width, height, false);
  fittingCamera.aspect = width / height;
  fittingCamera.updateProjectionMatrix();
  fittingCamera.position.set(
    0,
    0.24,
    -3.85 * Math.max(1, 0.85 / fittingCamera.aspect),
  );
  fittingCamera.lookAt(0, 0, 0);
  turntable += dt;
  mannequin.rotation.y = 0.45 + turntable * 0.37;
  renderer.render(fittingRoom, fittingCamera);
}
function shop(selected = equipped()) {
  state = 'locker';
  document.body.classList.add('fitting');
  const stars = balance();
  menuCard.innerHTML =
    '<div class="fitting-stage"></div><section class="fitting-panel"><h1>Crew <span>locker</span></h1><fieldset class="pilot-picker"><legend>Pilot</legend></fieldset><p>Flight suits · ★ ' +
    stars +
    ' available</p><div class="suit-list"></div><button class="purchase"></button><button class="back-menu">Main menu</button></section>';
  menuCard.querySelector('.fitting-stage').append(renderer.domElement);
  const list = menuCard.querySelector('.suit-list');
  wear(selected);
  mannequin.children.forEach(
    (child, index) => (child.visible = astronaut.children[index].visible),
  );
  pilotNames.forEach((name, id) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.setAttribute('aria-pressed', String(id === pilot));
    button.onclick = () => {
      pilot = id;
      gearSet('pilot', name);
      turntable = 0;
      shop(selected);
    };
    menuCard.querySelector('.pilot-picker').append(button);
  });
  suits.forEach(([name, cost, color, glass, packColor], i) => {
    const button = document.createElement('button');
    button.style.setProperty('--shell', color);
    button.style.setProperty('--glass', glass);
    button.style.setProperty('--pack', packColor);
    button.innerHTML =
      '<span>' +
      name +
      '</span><strong>' +
      (i === equipped() ? 'Equipped' : owned(i) ? 'Owned' : '★ ' + cost) +
      '</strong>';
    button.setAttribute('aria-pressed', String(selected === i));
    button.onclick = () => {
      turntable = 0;
      shop(i);
    };
    list.append(button);
  });
  const purchase = menuCard.querySelector('.purchase');
  const i = selected,
    cost = suits[i][1];
  purchase.textContent =
    i === equipped()
      ? 'Equipped'
      : owned(i)
        ? 'Equip suit'
        : stars >= cost
          ? 'Buy and equip · ★ ' + cost
          : '★ ' + (cost - stars) + ' more needed';
  purchase.disabled = i === equipped() || (!owned(i) && stars < cost);
  purchase.onclick = async () => {
    purchase.disabled = true;
    const select = () => {
      if (!owned(i)) {
        if (balance() < cost) return;
        gearSet('owned.' + i, 'yes');
      }
      gearSet('equipped', String(i));
      wear(i);
    };
    if (navigator.locks)
      await navigator.locks.request('corefall-purchase', select);
    else select();
    if (state === 'locker') shop(i);
  };
  menuCard.querySelector('.back-menu').onclick = mainMenu;
}
function mainMenu() {
  if (state === 'locker') {
    document.querySelector('.scene').append(renderer.domElement);
    renderer.setSize(innerWidth, innerHeight);
    wear(equipped());
  }
  document.body.classList.remove('fitting');
  music(-1);
  state = 'menu';
  clearInputs();
  foregroundSuit(false);
  toast('');
  document.body.classList.remove('repair-room', 'intro-active');
  document.body.classList.add('at-port');
  $('overlay').classList.remove('hidden');
  menuCard.innerHTML = menuMarkup;
  const stats = historySummary();
  const rows = stats.best
    .map((run) => {
      const seconds = Math.round(run.seconds);
      return (
        '<li>' +
        Math.floor(seconds / 60) +
        ':' +
        String(seconds % 60).padStart(2, '0') +
        ' · ' +
        run.retries +
        ' retries</li>'
      );
    })
    .join('');
  menuCard.insertAdjacentHTML(
    'beforeend',
    '<details class="history"><summary>Flight log · ' +
      stats.attempts +
      ' attempts · ' +
      stats.wins +
      ' completed</summary><strong>Best times</strong>' +
      (rows
        ? '<ol>' + rows + '</ol>'
        : '<p>Complete a mission to record your first time.</p>') +
      '</details>',
  );
  $('start').onclick = newGame;
  $('start').insertAdjacentHTML(
    'afterend',
    ' <button id="locker">Crew &amp; suits · ★ ' +
      balance() +
      '</button><label class="volume">Audio volume <input type="range" min="0" max="100" value="' +
      Math.round(getVolume() * 100) +
      '"></label>',
  );
  $('locker').onclick = () => shop();
  menuCard.querySelector('input').oninput = (e) =>
    setVolume(Number(e.target.value) / 100);
}
mainMenu();

const controlRoom = new THREE.Scene();
const roomCamera = new THREE.PerspectiveCamera(
  55,
  innerWidth / innerHeight,
  0.1,
  50,
);
roomCamera.position.set(0, 2.6, 6);
roomCamera.lookAt(0, 1.9, -3);
controlRoom.background = new THREE.Color('#071420');
controlRoom.add(new THREE.HemisphereLight(0xb5edff, 0x425569, 2));
function roomPanel(x, y, z, w, h, d, material) {
  const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  panel.position.set(x, y, z);
  controlRoom.add(panel);
  return panel;
}
roomPanel(0, -0.16, 0, 15, 0.3, 18, irisSteel);
for (const side of [-1, 1]) {
  for (let bay = 0; bay < 5; bay++) {
    const z = 4 - bay * 2;
    roomPanel(side * 5.6, 2.4, z, 0.35, 5, 0.34, irisSteel);
    roomPanel(side * 5.3, 3.7, z, 0.1, 0.14, 1.8, signal);
    roomPanel(side * 3.8, 1, z, 1.8, 1.6, 1.8, irisSteel);
    roomPanel(side * 3.8, 1.86, z, 1.4, 0.1, 1.3, signal);
  }
}
const gravityDial = new THREE.Mesh(
  new THREE.TorusGeometry(2, 0.12, 12, 64),
  signal,
);
gravityDial.position.set(0, 3, -5);
controlRoom.add(gravityDial);
const moduleColors = ['#ffc671', '#89dfff', '#ba9cff'];
const switches3D = moduleColors.map((color, i) => {
  const x = (i - 1) * 2.05;
  roomPanel(x, 0.86, -0.65, 1.96, 1.28, 1.15, darkMetal);
  roomPanel(x, 1.56, -0.65, 1.92, 0.17, 1.3, irisSteel);
  const lamp = mat(color, { emissive: color, emissiveIntensity: 0.22 });
  roomPanel(x, 1.65, -0.32, 1.49, 0.08, 0.18, lamp);
  const lever = roomPanel(x, 1.85, -0.65, 0.3, 0.55, 0.24, lamp);
  lever.rotation.x = -0.52;
  return lever;
});
const bus = roomPanel(0, 1, -4.7, 8, 0.1, 0.2, switches3D[0].material);
const gyro = gravityDial.clone();
gyro.scale.setScalar(0.78);
gyro.material = switches3D[1].material;
controlRoom.add(gyro);
const field = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.88, 1),
  switches3D[2].material,
);
field.position.copy(gravityDial.position);
controlRoom.add(field);
let roomTime = 0,
  settleTime = 0,
  gyroAligned = false;
const projected = new THREE.Vector3();
function drawControlRoom(dt) {
  roomTime += dt;
  const blend = THREE.MathUtils.smoothstep(roomTime, 0, 1.8);
  roomCamera.aspect = camera.aspect;
  const narrow = Math.max(1, 1.55 / roomCamera.aspect);
  roomCamera.position.set(
    (1 - blend) * 2.1,
    3.8 - blend * 0.65,
    (9 - 3.5 * blend) * narrow,
  );
  roomCamera.lookAt(0, 2.15, -1.3);
  roomCamera.updateProjectionMatrix();
  roomCamera.updateMatrixWorld();
  gyro.rotation.y = gyroAligned ? 0.15 : Math.sin(roomTime) * 1.05;
  field.rotation.y += dt * 0.35;
  const buttons = document.querySelectorAll('.switches button');
  switches3D.forEach((lever, i) => {
    projected.copy(lever.position);
    projected.y -= 0.55;
    projected.project(roomCamera);
    if (buttons[i]) {
      buttons[i].style.left = (projected.x * 0.5 + 0.5) * 100 + '%';
      buttons[i].style.top = (0.5 - projected.y * 0.5) * 100 + '%';
    }
  });
  renderer.render(controlRoom, roomCamera);
}
function enterControlRoom() {
  music(-1);
  state = 'repair';
  keys.clear();
  toast('');
  roomTime = settleTime = 0;
  gyroAligned = false;
  bus.scale.x = 0.22;
  field.scale.setScalar(0.45);
  switches3D.forEach((lever) => {
    lever.rotation.x = -0.52;
    lever.material.emissiveIntensity = 0.22;
  });
  document.body.classList.add('repair-room');
  $('overlay').classList.remove('hidden');
  const card = $('overlay').querySelector('.card');
  card.innerHTML =
    '<div class="eyebrow">CENTRAL CONSOLE</div><h1>Control <span>Room</span></h1><p id="signal" aria-live="polite"></p><div class="switches"><button>Power</button><button>Gyroscopes</button><button>Gravity</button></div><small>' +
    (hasTouch ? 'Tap the indicated module' : '← → Select · Space to activate') +
    '</small>';
  const switches = [...card.querySelectorAll('button')];
  const sequence = [0, 1, 2, 1, 2];
  let step = 0;
  function prompt() {
    return (
      'Step ' +
      (step + 1) +
      ' of 5 · Activate ' +
      switches[sequence[step]].textContent
    );
  }
  $('signal').textContent = prompt();
  switches.forEach(
    (button, index) =>
      (button.onclick = () => {
        if (settleTime) return;
        if (index !== sequence[step]) {
          $('signal').textContent = 'Wrong circuit. ' + prompt();
          return;
        }
        switches3D[index].rotation.x = 0.65;
        switches3D[index].material.emissiveIntensity += 0.55;
        if (index === 0) bus.scale.x = 1;
        if (index === 1) gyroAligned = true;
        if (index === 2) field.scale.setScalar(step === 4 ? 1 : 0.72);
        if (++step === sequence.length) {
          settleTime = 1.8;
          $('signal').textContent = 'Gravity stable · Repair complete';
        } else $('signal').textContent = prompt();
      }),
  );
  switches[0].focus();
}
function showEnd(win) {
  music(-1);
  state = 'end';
  foregroundSuit(false);
  $('toast').classList.add('hidden');
  $('overlay').classList.remove('hidden');
  const card = $('overlay').querySelector('.card');
  card.innerHTML = win
    ? '<div class="eyebrow">GRAVITY STABLE</div><h1>Congratulations, <span>pilot!</span></h1><p>Ship repaired. You cleared all eight rings in ' +
      elapsed.toFixed(1) +
      ' seconds.</p><button>New mission</button>'
    : '<div class="eyebrow">' +
      decks[ringIndex].name +
      '</div><h1>Shield <span>depleted.</span></h1><p>Resume at checkpoint ' +
      (startPoint + 1) +
      ' on ring ' +
      number(ringIndex) +
      ' with full shields.</p><button>Retry</button>';
  if (win) finishMission(elapsed);
  card.querySelector('button').onclick = win
    ? newGame
    : () => {
        retryMission();
        clearInputs();
        resetAttempt();
      };
  const back = document.createElement('button');
  back.className = 'back-menu';
  back.textContent = 'Main menu';
  back.onclick = mainMenu;
  card.append(back);
}

function hitObject(obstacle) {
  effect();
  spinSign = x >= obstacle.x ? 1 : -1;
  if (obstacle.hatch) spinSign *= -1; // Push away from the door leaf towards its opening.
  if (Math.abs(x) > 2.75 && Math.sign(x) === spinSign) spinSign *= -1;
  rollAxis.set(0.62, 0.35 * spinSign, 0.84 * spinSign).normalize();
  fatalImpact = shields === 0;
  shields = Math.max(0, shields - 1);
  recovery = recoveryDuration;
  invulnerable = recoveryDuration + 0.55;
  boostTime = 0;
  vy = y > 2.9 ? -2.4 : 5.3;
  foregroundSuit(true);
}

function updatePlay(dt) {
  elapsed += dt;
  specialDecks.get(ringIndex)?.update?.(elapsed);
  const shifting = transition > 0;
  if (shifting) {
    transition = Math.max(0, transition - dt);
    if (!transition) {
      mode = 1 - mode;
      phase = 0;
      if (!recovery) vy = 0;
    }
  } else {
    phase += dt;
    if (phase >= phaseLengths[mode]) {
      transition = 1;
      phase = phaseLengths[mode];
    }
  }
  boostTime = Math.max(0, boostTime - dt);
  invulnerable = Math.max(0, invulnerable - dt);
  const touchHeld = (action) =>
    Array.from(heldPointers.values()).includes(action);
  const steering =
    Number(keys.has('ArrowRight') || touchHeld('ArrowRight')) -
    Number(keys.has('ArrowLeft') || touchHeld('ArrowLeft'));
  if (recovery > 0) {
    const t = 1 - recovery / recoveryDuration;
    // Reverse briefly, then accelerate back to cruise speed. The clock keeps ticking.
    const speed =
      -6 * Math.exp(-8 * t) +
      baseSpeed * THREE.MathUtils.smoothstep(t, 0.35, 1);
    distance = Math.max(0, distance + speed * dt);
    x +=
      dt *
      (spinSign * 4.8 * Math.exp(-5 * t) +
        steering * 5 * THREE.MathUtils.smoothstep(t, 0.65, 1));
    recovery = Math.max(0, recovery - dt);
    if (recovery === 0) {
      foregroundSuit(false);
      if (fatalImpact) {
        showEnd(false);
        return;
      }
      effect(true);
    }
  } else {
    distance += dt * (boostTime ? (ringIndex === 6 ? 9 : 7.2) : baseSpeed);
    x += steering * dt * 5;
  }
  x = THREE.MathUtils.clamp(x, -3.1, 3.1);
  if (!shifting || recovery) {
    vy -= (mode === 0 ? 15 : 2.4) * dt;
    y += vy * dt;
  }
  if (y < 0.55) {
    y = 0.55;
    vy = 0;
  }
  if (y > 3.6) {
    y = 3.6;
    vy = Math.min(0, vy);
  }
  const fromStart = (along) =>
    (along - startDistance + RING_CIRCUMFERENCE) % RING_CIRCUMFERENCE;
  for (const b of boosts) {
    if (
      !recovery &&
      !b.hit &&
      Math.abs(fromStart(b.distance) - distance) < 0.8 &&
      Math.abs(x - b.x) < 0.9 &&
      y < 1.1
    ) {
      b.hit = true;
      boostTime = ringIndex === 6 ? 4 : 2.5;
    }
  }
  if (!shifting && !transition && !invulnerable) {
    for (const o of obstacles) {
      if (o.hit || Math.abs(fromStart(-o.z) - distance) >= 0.75) continue;
      const collision = o.collides
        ? o.collides(x, y)
        : o.hatch
          ? Math.abs(x - o.x) > 1.05
          : Math.abs(x - o.x) < 0.85 && (o.low ? y < 1.25 : y > 1.55 && y < 3);
      if (collision) {
        o.hit = true;
        hitObject(o);
        break;
      }
    }
  }
  if (!recovery && distance >= routeLength) {
    clearRing(ringIndex + 1);
    if (ringIndex === decks.length - 1) enterControlRoom();
    else beginTransfer();
  }
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.toggle('hidden', !message);
}
function renderDeck(now) {
  const opening = 1 - THREE.MathUtils.smoothstep(routeLength - distance, 2, 14);
  for (const leaf of irisLeaves) leaf.rotation.y = -opening * 1.55;
  const along = startDistance + distance;
  const p = recovery ? 1 - recovery / recoveryDuration : 0;
  const lift = recovery ? 0.28 * Math.sin(Math.PI * p) : 0;
  astronaut.position.copy(trackPosition(x, y + lift, along));
  worldHeading.setFromAxisAngle(trackUp, -along / RING_RADIUS);
  if (recovery) {
    // A full turn about a tilted axis ends at exactly the upright orientation.
    localRoll.setFromAxisAngle(
      rollAxis,
      (1 - Math.pow(1 - p, 2.1)) * 2 * Math.PI,
    );
  } else {
    localRoll.setFromAxisAngle(
      rollBankAxis,
      mode === 1 ? Math.sin(now * 0.002) * 0.12 : 0,
    );
  }
  astronaut.quaternion.copy(worldHeading).multiply(localRoll);
  const stride = recovery
    ? 0.32 * Math.sin(Math.PI * p)
    : mode === 0 && state === 'playing'
      ? Math.sin(now * 0.014) * 0.5
      : 0.25;
  legs[0].rotation.x = stride;
  legs[1].rotation.x = -stride;
  if (pilot) crew[pilot - 1].pose(stride, now, recovery > 0 ? 1 : 0);
  const blend = transition
    ? THREE.MathUtils.smoothstep(mode === 0 ? 1 - transition : transition, 0, 1)
    : mode;
  camera.position.copy(
    trackPosition(
      THREE.MathUtils.lerp(10, 0, blend),
      THREE.MathUtils.lerp(4, 3, blend),
      along - THREE.MathUtils.lerp(4, 9, blend),
    ),
  );
  camera.lookAt(trackPosition(0, 1, along + 3));
  $('mode').textContent = transition
    ? 'Shifting'
    : mode
      ? 'Zero gravity'
      : 'Active';
  $('count').textContent = transition
    ? 'Shift in progress'
    : 'SHIFT IN ' + Math.max(0, phaseLengths[mode] - phase).toFixed(1) + ' S';
  $('timer').style.width = (1 - phase / phaseLengths[mode]) * 100 + '%';
  $('shields').textContent =
    '♥ '.repeat(shields) + '♡ '.repeat(decks[ringIndex].shield - shields);
  const percent = Math.min(100, Math.floor((distance / routeLength) * 100));
  $('distance').textContent = percent + '%';
  $('progress').style.width = percent + '%';
  approachLights.forEach(({ strip }, index) => {
    const pulse = (1 + Math.cos(now * 0.006 - index * 1.65)) / 2;
    strip.material.color.set(signalColor).multiplyScalar(0.45 + 0.55 * pulse);
  });
  const approaching = routeLength - distance < 26 && !transition && !recovery;
  toast(
    state !== 'playing'
      ? ''
      : recovery
        ? 'Stabilizing suit'
        : transition
          ? 'SHIFT'
          : phase > phaseLengths[mode] - 3
            ? 'SHIFT imminent'
            : approaching
              ? 'Second pivot · Exit'
              : '',
  );
  renderer.render(scene, camera);
  if (rigInForeground) {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(impactScene, camera);
    renderer.autoClear = true;
  }
}
const rollBankAxis = new THREE.Vector3(0, 0, 1);

function renderIntro(dt) {
  introTime += dt;
  gimbals.forEach((g, i) => {
    const t = THREE.MathUtils.smoothstep(
      introTime,
      1.7 + i * 0.45,
      4.3 + i * 0.45,
    );
    g.joint.quaternion.setFromAxisAngle(g.axis, g.angle * t);
  });
  const approach = THREE.MathUtils.smoothstep(introTime, 0, 4);
  const orbit = THREE.MathUtils.smoothstep(introTime, 4.5, 10.5);
  const radius =
    THREE.MathUtils.lerp(34, 22, approach) *
    Math.max(1, 1 / introCamera.aspect);
  introCamera.position.set(
    Math.sin(orbit * 0.85) * radius,
    1 + 4 * orbit,
    Math.cos(orbit * 0.85) * radius,
  );
  introCamera.lookAt(0, 0, 0);
  toast(
    introTime < 3.6
      ? 'Gravity failure. Reach the control room.'
      : introTime < 7.6
        ? 'Follow the exit lights to the second pivot.'
        : 'Cross all eight rings. Restore gravity.',
  );
  renderer.render(introScene, introCamera);
  if (introTime >= 11.5) resetAttempt();
}
function renderTransit(dt) {
  const before = transferTime;
  transferTime += dt;
  if (before < 4.7 && transferTime >= 4.7) transferSound('dock');
  transit.update(transferTime);
  const destination = number(ringIndex + 1) + ' · ' + decks[ringIndex + 1].name;
  toast(
    transferTime < 1.3
      ? 'Releasing capsule'
      : transferTime < 4.7
        ? '★ +' + (ringIndex + 1) * 10 + ' · Transfer to ' + destination
        : 'Docking · ' + destination,
  );
  renderer.render(introScene, introCamera);
  if (transferTime >= TRANSIT_DURATION) {
    transit.hide();
    ringIndex++;
    chooseRoute();
    resetAttempt();
  }
}

// tabasargames · Frame loop. The current state chooses the camera and input rules.
function animate(now) {
  tickMusic();
  const hideControls = !hasTouch || state !== 'playing';
  if (touchControls.hidden !== hideControls) {
    touchControls.hidden = hideControls;
    heldPointers.clear();
  }
  requestAnimationFrame(animate);
  const dt =
    last && !document.hidden
      ? Math.min(0.25, Math.max(0, (now - last) / 1000))
      : 0;
  last = now;
  if (state === 'locker') drawLocker(dt);
  else if (state === 'menu') {
    idleTime += dt;
    const wide = introCamera.aspect >= 1.15;
    const angle = 0.34 + 0.1 * Math.sin(idleTime * 0.09);
    const radius = (wide ? 24 : 33) * Math.max(1, 1 / introCamera.aspect);
    introCamera.position.set(
      Math.sin(angle) * radius,
      4,
      Math.cos(angle) * radius,
    );
    cameraAim.set(wide ? -3.9 : 0, wide ? -0.5 : -1.8, 1);
    introCamera.lookAt(cameraAim);
    renderer.render(introScene, introCamera);
  } else if (state === 'intro') renderIntro(dt);
  else if (state === 'transfer') renderTransit(dt);
  else if (state === 'repair') {
    drawControlRoom(dt);
    if (settleTime) {
      settleTime = Math.max(0, settleTime - dt);
      if (!settleTime) {
        document.body.classList.remove('repair-room');
        showEnd(true);
      }
    } else elapsed += dt;
  } else {
    // Small physics steps keep fast obstacles from slipping between frames.
    let remaining = dt;
    while (state === 'playing' && remaining > 0) {
      const step = Math.min(remaining, 1 / 60);
      updatePlay(step);
      remaining -= step;
    }
    if (state !== 'transfer' && state !== 'repair') renderDeck(now);
  }
}

function stationaryConfiguration() {
  setupGimbals();
  for (const g of gimbals) g.joint.quaternion.setFromAxisAngle(g.axis, g.angle);
}
stationaryConfiguration();
if (import.meta.env.DEV) {
  const preview = new URLSearchParams(location.search).get('preview') || '';
  const match = /^(anillo[1-8]|conexion[1-7])$/.exec(preview);
  if (match) {
    ringIndex = Number(preview.at(-1)) - 1;
    chooseRoute();
    resetAttempt();
    if (preview.startsWith('conexion')) beginTransfer();
  }
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  introCamera.aspect = camera.aspect;
  introCamera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
requestAnimationFrame(animate);
