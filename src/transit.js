import * as THREE from 'three';

export const TRANSIT_DURATION = 6;

const phase = (time, start, end) =>
  THREE.MathUtils.smootherstep(time, start, end);
const outward = new THREE.Vector3(0, 0, 1);
const forward = new THREE.Vector3(1, 0, 0);
const localUp = new THREE.Vector3(0, 1, 0);
const destinationLamps = [0xffb77a, 0x8affbd, 0xff9c70];

/** A pivot-sized tram. Its shot and hardware use the same local frame, even
 * when the randomly tilted rings put the pivot on the far side of the ship. */
export function createTransit(scene, camera) {
  const dock = new THREE.Group();
  dock.name = 'Transferencia entre anillos';
  dock.visible = false;
  scene.add(dock);

  const alloy = new THREE.MeshStandardMaterial({
    color: 0xb8c4cd,
    metalness: 0.52,
    roughness: 0.34,
  });
  const graphite = new THREE.MeshStandardMaterial({
    color: 0x26394d,
    metalness: 0.5,
    roughness: 0.45,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x285c73,
    emissive: 0x0b3544,
    emissiveIntensity: 0.65,
    metalness: 0.45,
    roughness: 0.19,
  });
  const light = (color) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const cyan = light(0x97fff0);
  const amber = light(0xffad64);
  const arrivalLight = light(destinationLamps[0]);

  function add(parent, geometry, material, x = 0, y = 0, z = 0) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }

  function collar(radius, thickness, material, parent) {
    const part = add(
      parent,
      new THREE.TorusGeometry(radius, thickness, 6, 32),
      material,
    );
    part.rotation.y = Math.PI / 2;
    return part;
  }

  function port(signal) {
    const group = new THREE.Group();
    dock.add(group);
    collar(0.137, 0.024, graphite, group);
    collar(0.132, 0.008, signal, group).position.x = 0.021;
    collar(0.132, 0.008, signal, group).position.x = -0.021;
    const jaws = [-1, 1].map((sign) => {
      const jaw = add(group, new THREE.BoxGeometry(0.035, 0.093, 0.146), alloy);
      add(
        jaw,
        new THREE.BoxGeometry(0.038, 0.013, 0.1),
        amber,
        0,
        -sign * 0.026,
        0,
      );
      return jaw;
    });
    return { group, jaws };
  }

  const departure = port(cyan);
  const arrival = port(arrivalLight);
  const pod = new THREE.Group();
  dock.add(pod);
  const body = add(pod, new THREE.SphereGeometry(1, 24, 16), alloy);
  body.scale.set(0.102, 0.058, 0.055);
  const canopy = add(
    pod,
    new THREE.SphereGeometry(1, 20, 12),
    glass,
    0.015,
    0.009,
    0.028,
  );
  canopy.scale.set(0.068, 0.045, 0.033);
  add(
    pod,
    new THREE.BoxGeometry(0.03, 0.007, 0.008),
    cyan,
    0.027,
    0.018,
    0.061,
  );
  for (const sign of [-1, 1]) {
    add(
      pod,
      new THREE.BoxGeometry(0.127, 0.017, 0.024),
      graphite,
      -0.011,
      sign * 0.052,
      -0.012,
    );
    add(
      pod,
      new THREE.BoxGeometry(0.068, 0.006, 0.01),
      cyan,
      0,
      sign * 0.057,
      0.002,
    );
  }
  const engine = add(
    pod,
    new THREE.SphereGeometry(1, 12, 8),
    amber,
    -0.097,
    0,
    0,
  );

  const arc = new THREE.QuadraticBezierCurve3();
  const railGeometry = new THREE.CylinderGeometry(0.009, 0.009, 1, 6);
  const railCount = 12;
  const rails = Array.from({ length: 2 * railCount }, () =>
    add(dock, railGeometry, graphite),
  );
  const guideHoops = Array.from({ length: 5 }, () =>
    collar(0.126, 0.006, graphite, dock),
  );
  const lampGeometry = new THREE.BoxGeometry(0.023, 0.011, 0.006);
  const guideLamps = Array.from({ length: 12 }, () =>
    add(dock, lampGeometry, cyan),
  );
  const sleeperGeo = new THREE.BoxGeometry(0.029, 0.245, 0.014);
  const sleepers = Array.from({ length: railCount + 1 }, () =>
    add(dock, sleeperGeo, alloy),
  );
  const plinthGeometry = new THREE.CylinderGeometry(0.091, 0.115, 1, 12);
  const plinths = [
    add(dock, plinthGeometry, graphite),
    add(dock, plinthGeometry, graphite),
  ];
  const bore = new THREE.Vector3(),
    next = new THREE.Vector3(),
    delta = new THREE.Vector3();
  const look = new THREE.Vector3(),
    eye = new THREE.Vector3(),
    point = new THREE.Vector3();
  const storedUp = new THREE.Vector3();
  const frame = new THREE.Matrix4();

  function span(mesh, a, b) {
    delta.subVectors(b, a);
    mesh.position.lerpVectors(a, b, 0.5);
    mesh.scale.y = delta.length();
    mesh.quaternion.setFromUnitVectors(localUp, delta.normalize());
  }

  function start(gimbals, sourceIndex, sector) {
    storedUp.copy(camera.up);
    scene.updateMatrixWorld(true);
    const angle = (sector * Math.PI) / 4;
    const sectorDirection = new THREE.Vector3(
      Math.cos(angle),
      Math.sin(angle),
      0,
    );
    const anchors = [sourceIndex, sourceIndex + 1].map((index) => {
      const ring = gimbals[index];
      const radius = ring.radius ?? 6.1 - index * 0.62;
      const hub = ring.joint.localToWorld(
        sectorDirection.clone().multiplyScalar(radius),
      );
      const normal = outward.clone().transformDirection(ring.joint.matrixWorld);
      return { hub, normal };
    });

    // The tram sits on the face of the pivot bearings. Raising its rails
    // above the armored rings keeps the crossing visible all the way in.
    const [a, b] = anchors;
    const axis = b.hub.clone().sub(a.hub).normalize();
    const exposed = a.normal.clone().add(b.normal).normalize();
    const tangent = exposed.clone().cross(axis).normalize();
    dock.quaternion.setFromRotationMatrix(
      frame.makeBasis(axis, tangent, exposed),
    );
    dock.position.lerpVectors(a.hub, b.hub, 0.5);
    dock.visible = true;
    dock.updateMatrixWorld(true);
    const [from, to] = anchors.map(({ hub, normal }, i) => {
      const base = dock.worldToLocal(hub.clone());
      const mouth = dock.worldToLocal(
        hub.clone().addScaledVector(normal, 0.34),
      );
      span(plinths[i], base, mouth);
      return mouth;
    });
    arc.v0.copy(from);
    arc.v2.copy(to);
    arc.v1.lerpVectors(from, to, 0.5).z += 0.12;
    departure.group.position.copy(from);
    arrival.group.position.copy(to);
    arrivalLight.color.set(destinationLamps[sourceIndex] ?? 0xa4ecff);

    for (let i = 0; i <= railCount; i++) {
      arc.getPoint(i / railCount, point);
      sleepers[i].position.copy(point);
      sleepers[i].position.z -= 0.082;
      if (i === railCount) continue;
      for (const [side, sign] of [-1, 1].entries()) {
        arc.getPoint(i / railCount, bore);
        arc.getPoint((i + 1) / railCount, next);
        bore.y += sign * 0.108;
        next.y += sign * 0.108;
        bore.z -= 0.067;
        next.z -= 0.067;
        span(rails[side * railCount + i], bore, next);
      }
      arc.getPoint((i + 0.5) / railCount, guideLamps[i].position);
      guideLamps[i].position.y -= 0.11;
      guideLamps[i].position.z -= 0.056;
    }
    guideHoops.forEach((hoop, i) => {
      arc.getPoint((i + 1) / (guideHoops.length + 1), hoop.position);
      const direction = arc.getTangent(
        (i + 1) / (guideHoops.length + 1),
        delta,
      );
      hoop.quaternion.setFromUnitVectors(outward, direction);
    });
    update(0);
  }

  function update(seconds) {
    const travel = phase(seconds, 1.15, 4.9);
    arc.getPoint(travel, pod.position);
    arc.getTangent(travel, delta);
    pod.quaternion.setFromUnitVectors(forward, delta);
    engine.scale.set(0.012 + 0.041 * Math.sin(travel * Math.PI), 0.026, 0.024);
    // Open the departure lock before launch, then open and seal the receiver.
    const leave = phase(seconds, 0.13, 0.92);
    const receive =
      phase(seconds, 3.5, 4.35) * (1 - phase(seconds, 5.24, 5.93));
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1;
      departure.jaws[i].position.y = sign * (0.055 + 0.095 * leave);
      arrival.jaws[i].position.y = sign * (0.055 + 0.095 * receive);
    }
    guideLamps.forEach((lamp, i) => {
      lamp.material =
        (i + 0.5) / guideLamps.length <= travel ? arrivalLight : cyan;
    });
    const approach = phase(seconds, 0, 1.6);
    const settle = phase(seconds, 4.8, TRANSIT_DURATION);
    look.copy(pod.position).multiplyScalar(0.54 + 0.3 * settle);
    eye.copy(look);
    eye.x += -0.84 * (1 - approach) + 0.17 * travel;
    eye.y += 0.33 + 0.12 * (1 - approach);
    eye.z +=
      (2.7 - 1.42 * approach - 0.25 * settle) / Math.min(1, camera.aspect);
    camera.position.copy(dock.localToWorld(eye));
    camera.up.copy(localUp).applyQuaternion(dock.quaternion);
    camera.lookAt(dock.localToWorld(look));
  }

  function hide() {
    dock.visible = false;
    camera.up.copy(storedUp);
  }

  return { start, update, hide };
}
