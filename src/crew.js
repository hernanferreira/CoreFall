import * as THREE from 'three';

const ball = new THREE.SphereGeometry(1, 24, 16);
const box = new THREE.BoxGeometry(2, 2, 2);
const hoop = new THREE.TorusGeometry(1, 0.085, 10, 64);
const paint = (color) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.38 });
const ivory = paint('#eae2cd'),
  steel = paint('#324254'),
  rubber = paint('#172034');
const cyan = new THREE.MeshStandardMaterial({
  color: '#cbffff',
  emissive: '#46f5ff',
  emissiveIntensity: 1.5,
});
function part(parent, geo, material, x, y, z, w, h = w, d = w) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
}
function joint(parent, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}
function spring() {
  const points = [];
  for (let n = 0; n <= 72; n++) {
    const angle = (n * Math.PI) / 8;
    points.push(
      new THREE.Vector3(
        0.047 * Math.cos(angle),
        n * 0.0026,
        0.047 * Math.sin(angle),
      ),
    );
  }
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points),
    72,
    0.012,
    6,
    false,
  );
}
export function createCrewMember(id) {
  const group = new THREE.Group(),
    limbs = [],
    rings = [];
  const base = ['#f48635', '#476ca9', '#9261df'][id - 1];
  const trim = ['#ffb13a', '#e6ab46', '#72e9ff'][id - 1];
  const shell = paint(base),
    accent = paint(trim);
  if (id === 1) {
    part(group, ball, steel, 0, 0.12, 0, 0.15, 0.26, 0.12);
    part(group, box, shell, 0, 0.22, 0, 0.18, 0.115, 0.13);
    part(group, ball, ivory, 0, 0.53, 0, 0.205, 0.19, 0.17);
    const crest = part(group, ball, shell, 0, 0.72, 0.075, 0.045, 0.13, 0.075);
    crest.rotation.x = 0.55;
    const coil = spring();
    for (const side of [-1, 1]) {
      part(
        group,
        ball,
        rubber,
        side * 0.088,
        0.55,
        -0.139,
        0.092,
        0.095,
        0.055,
      );
      part(group, ball, accent, side * 0.088, 0.55, -0.18, 0.064, 0.065, 0.027);
      part(group, ball, rubber, side * 0.088, 0.55, -0.2, 0.03, 0.038, 0.01);
      part(
        group,
        ball,
        ivory,
        side * 0.225,
        0.16,
        0,
        0.075,
        0.16,
        0.068,
      ).rotation.z = side * 0.23;
      part(group, ball, shell, side * 0.253, 0.015, -0.02, 0.06, 0.075, 0.06);
      const leg = joint(group, side * 0.108, -0.055, 0);
      limbs.push(leg);
      part(leg, ball, ivory, 0, -0.1, 0.025, 0.077, 0.135, 0.075).rotation.x =
        -0.28;
      part(leg, ball, steel, 0, -0.22, 0.055, 0.075);
      part(leg, coil, accent, 0, -0.424, 0.05, 1);
      part(leg, ball, steel, 0, -0.345, 0.05, 0.029, 0.11, 0.029);
      part(leg, ball, ivory, 0, -0.47, -0.045, 0.084, 0.065, 0.156);
      part(leg, ball, shell, 0, -0.45, -0.168, 0.065, 0.05, 0.07);
    }
  } else if (id === 2) {
    part(group, box, shell, 0, 0.1, 0, 0.26, 0.225, 0.155);
    part(group, box, accent, 0, 0.12, -0.16, 0.18, 0.13, 0.024);
    part(group, ball, steel, 0, 0.34, 0, 0.184, 0.062, 0.16);
    const skin = paint('#ba835e');
    part(group, ball, skin, 0, 0.48, -0.02, 0.137, 0.153, 0.124);
    part(group, ball, rubber, 0, 0.574, 0.006, 0.139, 0.073, 0.122);
    for (const s of [-1, 1]) {
      part(group, ball, rubber, s * 0.053, 0.49, -0.132, 0.018, 0.023, 0.012);
      part(
        group,
        box,
        accent,
        s * 0.305,
        0.235,
        0,
        0.108,
        0.1,
        0.15,
      ).rotation.z = -s * 0.18;
      part(group, ball, shell, s * 0.355, 0.029, 0, 0.118, 0.169, 0.13);
      part(group, box, accent, s * 0.36, -0.105, -0.012, 0.104, 0.072, 0.113);
      part(group, box, steel, s * 0.115, 0.14, 0.177, 0.082, 0.1, 0.045);
      const leg = joint(group, s * 0.145, -0.14, 0);
      limbs.push(leg);
      part(leg, ball, steel, 0, -0.14, 0, 0.105, 0.166, 0.102);
      part(leg, box, shell, 0, -0.255, 0, 0.102, 0.083, 0.104);
      part(leg, box, accent, 0, -0.35, -0.036, 0.116, 0.064, 0.14);
    }
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#a8e8ff',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      roughness: 0.12,
    });
    part(group, ball, glass, 0, 0.49, 0, 0.185, 0.196, 0.17);
  } else {
    part(group, ball, shell, 0, 0.08, 0, 0.277);
    part(group, ball, rubber, 0, 0.09, -0.16, 0.221, 0.185, 0.153);
    for (const tilt of [-0.77, 0.77]) {
      const ring = part(group, hoop, ivory, 0, 0.08, 0, 0.42, 0.51, 0.42);
      ring.rotation.set(0.24, tilt * 0.53, tilt);
      rings.push(ring);
    }
    for (const s of [-1, 1]) {
      part(group, ball, cyan, s * 0.081, 0.11, -0.298, 0.042, 0.063, 0.021);
      part(group, ball, steel, s * 0.35, -0.08, 0, 0.105, 0.045, 0.045);
      part(group, hoop, accent, s * 0.45, -0.08, -0.012, 0.063, 0.07, 0.06);
      const foot = joint(group, s * 0.14, -0.37, 0);
      limbs.push(foot);
      part(foot, ball, ivory, 0, 0, 0, 0.09, 0.096, 0.084);
      part(foot, ball, cyan, 0, -0.09, 0, 0.045, 0.069, 0.047);
    }
  }
  return {
    group,
    wear(suit) {
      shell.color.set(suit?.[2] ?? base);
      accent.color.set(suit?.[4] ?? trim);
    },
    pose(stride, time, rolling) {
      limbs.forEach((leg, i) => {
        leg.rotation.x = (i ? -1 : 1) * stride * (id === 2 ? 0.65 : 1);
      });
      rings.forEach((ring, i) => {
        ring.rotation.y =
          (i ? 1 : -1) * (0.38 + Math.sin(time * 0.002) * 0.32 + rolling * 1.8);
      });
    },
  };
}
