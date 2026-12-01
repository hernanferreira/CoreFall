import * as THREE from 'three';

const tau = Math.PI * 2;

const shapes = {
  panel: new THREE.BoxGeometry(1, 1, 1),
  cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
  oval: new THREE.SphereGeometry(0.5, 12, 8),
  collar: new THREE.TorusGeometry(0.45, 0.055, 6, 24),
  leaf: new THREE.OctahedronGeometry(0.5, 0),
};

function surface(color, metalness = 0.16, glow = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness: 0.55,
    emissive: color,
    emissiveIntensity: glow,
    flatShading: false,
  });
}

const garden = {
  dark: surface('#163b39'),
  trim: surface('#e4efbb', 0.35),
  water: surface('#46e3d2', 0.3, 0.28),
  stem: surface('#287962'),
  leaf: surface('#81d981'),
  newLeaf: surface('#cce888'),
  flower: surface('#ff9b9d', 0.1, 0.19),
  light: surface('#ffe3a3', 0.08, 0.9),
};
const shop = {
  iron: surface('#2c3647', 0.65),
  steel: surface('#91a9b6', 0.62),
  paint: surface('#e45332', 0.39),
  amber: surface('#ffca5c', 0.35, 0.36),
  cold: surface('#99efff', 0.2, 1.15),
  black: surface('#161e2a', 0.52),
};

// Each bay is authored in a tangent frame. Repeated fixtures share their geometry
// and material so an entire deck costs one draw call per shape/material pair.
function fixtures(trackPosition, radius) {
  const batches = new Map();
  const frame = new THREE.Object3D();
  const part = new THREE.Object3D();

  function bay(distance, x = 0) {
    frame.position.copy(trackPosition(x, 0, distance));
    frame.rotation.y = -distance / radius;
    frame.updateMatrix();
  }

  function place(
    shape,
    material,
    x,
    y,
    z,
    width,
    height,
    depth,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const key = shape + material.uuid;
    if (!batches.has(key))
      batches.set(key, { geometry: shapes[shape], material, matrices: [] });
    part.position.set(x, y, z);
    part.rotation.set(rx, ry, rz);
    part.scale.set(width, height, depth);
    part.updateMatrix();
    batches
      .get(key)
      .matrices.push(
        new THREE.Matrix4().multiplyMatrices(frame.matrix, part.matrix),
      );
  }

  function finish() {
    const group = new THREE.Group();
    for (const { geometry, material, matrices } of batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    return group;
  }

  return { bay, place, finish };
}

function sprout(place, x, y, z, size) {
  place(
    'cylinder',
    garden.stem,
    x,
    y + 0.34 * size,
    z,
    0.07 * size,
    0.74 * size,
    0.07 * size,
  );
  for (let i = 0; i < 3; i++) {
    const side = i % 2 ? -1 : 1;
    place(
      'leaf',
      i === 2 ? garden.newLeaf : garden.leaf,
      x + 0.06 * size,
      y + (0.28 + i * 0.2) * size,
      z + side * 0.18 * size,
      0.18 * size,
      0.64 * size,
      0.32 * size,
      side * 0.85,
      0.4,
      0.12,
    );
  }
  place(
    'oval',
    garden.flower,
    x,
    y + 0.8 * size,
    z,
    0.17 * size,
    0.21 * size,
    0.17 * size,
  );
}

function hydroponicBay(place) {
  // Two planted tiers and a water manifold run along the outboard hull.
  for (const shelf of [0.26, 1.56]) {
    place('panel', garden.dark, 0, shelf, 0, 0.89, 0.32, 5.6);
    place('panel', garden.water, 0.456, shelf + 0.04, 0, 0.02, 0.055, 5.4);
    for (let i = 0; i < 6; i++)
      sprout(place, 0.02, shelf + 0.16, -2.18 + i * 0.86, 0.9 + (i % 3) * 0.12);
  }
  for (const z of [-2.42, 2.42]) {
    place('cylinder', garden.trim, -0.24, 1.84, z, 0.095, 3.6, 0.095);
    place(
      'collar',
      garden.water,
      0.08,
      2.8,
      z,
      0.39,
      0.39,
      0.39,
      0,
      Math.PI / 2,
    );
  }
  place('panel', garden.trim, 0.04, 3.72, 0, 0.8, 0.16, 5.7);
  place('panel', garden.light, 0.06, 3.62, 0, 0.61, 0.05, 5.56);
}

function workshopBay(place, flipped) {
  // A folded manipulator in profile: articulated links, pin joints, tool and bench.
  const sign = flipped ? -1 : 1;
  place('panel', shop.iron, -0.03, 0.44, 0, 0.85, 0.82, 5.3);
  place('panel', shop.steel, 0.05, 0.89, 0, 0.95, 0.12, 5.45);
  place('cylinder', shop.paint, 0, 1.15, -1.4 * sign, 0.58, 0.48, 0.58);
  const joints = [
    [1.38, -1.4],
    [2.58, -0.91],
    [2.03, 0.42],
    [1.55, 0.82],
  ];
  for (let i = 1; i < joints.length; i++) {
    const [ay, az] = joints[i - 1];
    const [by, bz] = joints[i];
    const rot = Math.atan2(sign * (bz - az), by - ay);
    place(
      'panel',
      i === 2 ? shop.amber : shop.paint,
      0.08,
      (ay + by) / 2,
      (sign * (az + bz)) / 2,
      0.25,
      Math.hypot(by - ay, bz - az),
      0.28,
      rot,
    );
  }
  for (const [y, z] of joints) {
    place(
      'cylinder',
      shop.black,
      0.11,
      y,
      z * sign,
      0.39,
      0.36,
      0.39,
      0,
      0,
      Math.PI / 2,
    );
    place(
      'cylinder',
      shop.steel,
      0.31,
      y,
      z * sign,
      0.22,
      0.055,
      0.22,
      0,
      0,
      Math.PI / 2,
    );
  }
  place('cylinder', shop.cold, 0.08, 1.39, 0.88 * sign, 0.07, 0.23, 0.07);
  for (let i = 0; i < 6; i++) {
    place(
      'panel',
      shop.amber,
      0.415,
      0.56,
      -2.35 + i * 0.78,
      0.035,
      0.24,
      0.15,
      -0.48,
    );
  }
  place('panel', shop.iron, -0.08, 3.67, 0, 0.57, 0.36, 5.58);
  place('panel', shop.cold, 0.02, 3.47, 0.4, 0.31, 0.05, 3.9);
}

// Patterns are authored in eighths. Every sector starts and ends with a clear
// approach because any one of its boundaries can be a spawn or transfer pivot.
export function createSpecialDeck(index, trackPosition, radius) {
  const hydro = index === 2;
  const sectorLength = (tau * radius) / 8;
  const build = fixtures(trackPosition, radius);
  const obstacles = [];
  const { place } = build;

  if (index >= 4) {
    const colors = ['#94eaff', '#fde6a2', '#ff853d', '#daacff'];
    const glow = surface(colors[index - 4], 0.24, 1.1);
    const shell = [garden.trim, shop.steel, shop.iron, garden.dark][index - 4];
    const jets = [],
      pressureLamps = [];
    for (let sector = 0; sector < 8; sector++) {
      const start = sector * sectorLength;
      const side = sector % 2 ? 1 : -1;
      for (let bay = 0; bay < 4; bay++) {
        build.bay(start + ((bay + 0.5) * sectorLength) / 4);
        if (index === 4) {
          for (const height of [1.2, 2.8]) {
            place(
              'cylinder',
              shell,
              -3.96,
              height,
              0,
              0.49,
              sectorLength / 4,
              0.49,
              Math.PI / 2,
            );
            place('collar', glow, -3.96, height, 0, 0.66, 0.66, 1);
            place(
              'panel',
              shop.steel,
              -4.13,
              height - 0.29,
              0,
              0.36,
              0.11,
              0.55,
            );
          }
        } else if (index === 5) {
          place('panel', shell, -4.1, 2.4, 0, 0.18, 4.8, 0.16);
          place('panel', glow, -4.1, 4.65, 0, 0.14, 0.09, sectorLength / 4);
          for (let star = 0; star < 5; star++)
            place(
              'oval',
              glow,
              -7 - star,
              1 + ((sector + bay + star * 3) % 7),
              star - 2,
              0.08,
              0.08,
              0.08,
            );
          place('cylinder', shell, 3.7, 2.9, 0, 0.65, 1.65, 0.65, 0, 0, 0.8);
        } else if (index === 6) {
          for (let coil = 0; coil < 4; coil++)
            place('collar', glow, -3.8, 2.4, coil * 0.58, 2.4, 2.4, 1);
          place('cylinder', shell, -3.8, 2.4, 1, 1.7, 3, 1.7, Math.PI / 2);
        } else {
          place('leaf', glow, 3.9, 2.6, 0, 0.6, 2, 0.6);
          place('panel', shell, 3.8, 4, 0, 0.42, 2.4, 0.48, 0, 0, -0.35);
        }
      }
      for (let k = 0; k < 2; k++) {
        const d = start + sectorLength * (k ? 0.68 : 0.3);
        const lane = (k ? -side : side) * 1.55;
        build.bay(d);
        if (index === 5 || (index === 7 && k)) {
          const hoop = new THREE.Mesh(shapes.collar, glow);
          hoop.position.copy(trackPosition(lane, 2, d));
          hoop.rotation.y = -d / radius;
          hoop.scale.set(4.4, 4.4, 2);
          obstacles.push({
            mesh: hoop,
            z: -d,
            x: lane,
            hatch: true,
            collides: (x, y) => Math.hypot(x - lane, y - 2) > 1.72,
          });
        } else if (index === 4 && k) {
          const jet = new THREE.Mesh(shapes.cylinder, glow);
          jet.position.copy(trackPosition(lane, 0.9, d));
          jets.push(jet);
          const lamp = new THREE.Mesh(
            shapes.collar,
            surface('#ffc479', 0.2, 0.5),
          );
          lamp.position.copy(trackPosition(lane, 0.26, d));
          lamp.rotation.x = -Math.PI / 2;
          lamp.scale.setScalar(1.45);
          pressureLamps.push(lamp);
          place('cylinder', shell, lane, 0.12, 0, 0.95, 0.24, 0.95);
          obstacles.push({
            z: -d,
            x: lane,
            collides: (x, y) =>
              Math.abs(x - lane) < 0.75 && y < jet.scale.y + 0.35,
          });
        } else {
          place('panel', shell, lane, 0.46, 0, 1.45, 0.92, 1);
          place('panel', glow, lane, 0.94, 0, 1.35, 0.08, 0.82);
          solid(d, lane, true, 1.04, 0, 0.75);
        }
      }
    }
    const group = build.finish();
    for (const o of obstacles) if (o.mesh) group.add(o.mesh);
    for (const jet of jets) group.add(jet);
    for (const lamp of pressureLamps) group.add(lamp);
    if (index === 7) {
      const core = new THREE.Mesh(shapes.oval, glow);
      core.position.set(radius, 5, 0);
      core.scale.setScalar(16);
      group.add(core);
    }
    return {
      group,
      obstacles,
      update(time) {
        jets.forEach((jet, i) => {
          const height =
            0.12 + 1.8 * Math.pow(0.5 + 0.5 * Math.sin(time * 2 + i), 2);
          jet.scale.set(0.65, height, 0.65);
          jet.position.y = height / 2;
          pressureLamps[i].material.emissiveIntensity =
            0.18 + 1.8 * Math.max(0, Math.cos(time * 2 + i));
        });
      },
    };
  }

  function solid(distance, x, low, top, bottom, halfWidth) {
    obstacles.push({
      z: -distance,
      x,
      low,
      hit: false,
      collides(playerX, playerY) {
        return (
          Math.abs(playerX - x) < halfWidth + 0.36 &&
          playerY - 0.49 < top &&
          playerY + 0.48 > bottom
        );
      },
    });
  }

  function groundUnit(distance, lane) {
    build.bay(distance, lane);
    if (hydro) {
      place('cylinder', garden.trim, 0, 0.42, 0, 1.28, 0.8, 1.1);
      place('cylinder', garden.water, 0, 0.48, 0, 1.3, 0.24, 1.12);
      place('cylinder', garden.dark, 0, 0.84, 0, 1.29, 0.07, 1.12);
      place('cylinder', garden.flower, 0, 0.9, 0, 0.47, 0.08, 0.47);
    } else {
      place('panel', shop.iron, 0, 0.28, 0, 1.32, 0.48, 1.02);
      place('panel', shop.paint, 0, 0.67, 0, 1.13, 0.39, 0.89);
      for (const side of [-1, 1])
        place(
          'panel',
          shop.amber,
          side * 0.36,
          0.68,
          0.45,
          0.14,
          0.36,
          0.025,
          0,
          0,
          -0.42,
        );
    }
    solid(distance, lane, true, hydro ? 0.94 : 0.87, 0.02, 0.66);
  }

  function pendant(distance, lane) {
    build.bay(distance, lane);
    // Cables anchor the unit to the ship; even flying above it intersects the cable.
    place(
      'cylinder',
      hydro ? garden.trim : shop.steel,
      0,
      3.7,
      0,
      0.082,
      2.32,
      0.082,
    );
    if (hydro) {
      place('oval', garden.water, 0, 2.36, 0, 1.12, 1.05, 0.9);
      place('cylinder', garden.dark, 0, 2.61, 0, 1.07, 0.14, 0.92);
      place('oval', garden.light, 0, 1.94, 0, 0.48, 0.21, 0.39);
    } else {
      place('panel', shop.paint, 0, 2.58, 0, 1.03, 0.51, 0.53);
      for (const side of [-1, 1]) {
        place(
          'panel',
          shop.steel,
          side * 0.36,
          2.14,
          0,
          0.14,
          0.62,
          0.25,
          0,
          0,
          -side * 0.28,
        );
        place(
          'panel',
          shop.amber,
          side * 0.36,
          2.57,
          0.28,
          0.16,
          0.28,
          0.03,
          0,
          0,
          -0.42,
        );
      }
    }
    obstacles.push({
      z: -distance,
      x: lane,
      low: false,
      hit: false,
      collides(playerX, playerY) {
        const delta = Math.abs(playerX - lane);
        return (
          (delta < 0.91 && playerY + 0.48 > 1.8 && playerY - 0.49 < 2.9) ||
          (delta < 0.4 && playerY - 0.49 >= 2.54)
        );
      },
    });
  }

  function bulkhead(distance, opening) {
    const door = fixtures(trackPosition, radius);
    door.bay(distance);
    const place = door.place;
    for (const [left, right] of [
      [-4, opening - 1.55],
      [opening + 1.55, 4],
    ]) {
      const edge = left === -4 ? right : left;
      const middle = (left + right) / 2;
      const width = right - left;
      place(
        'panel',
        hydro ? garden.dark : shop.iron,
        middle,
        2,
        0,
        width,
        4,
        0.42,
      );
      for (let j = 0; j < 4; j++) {
        place(
          'panel',
          hydro ? garden.stem : shop.paint,
          middle,
          0.52 + j * 0.94,
          0.24,
          width * 0.84,
          0.77,
          0.06,
        );
      }
      place(
        'panel',
        hydro ? garden.water : shop.amber,
        edge,
        2,
        0.02,
        0.13,
        4,
        0.5,
      );
    }
    for (const side of [-1, 1]) {
      place(
        'panel',
        hydro ? garden.water : shop.cold,
        opening + side * 1.45,
        0.035,
        2,
        0.11,
        0.04,
        2.85,
      );
    }
    obstacles.push({
      mesh: door.finish(),
      z: -distance,
      x: opening,
      hatch: true,
      hit: false,
      collides(playerX) {
        return Math.abs(playerX - opening) > 1.55 - 0.36;
      },
    });
  }

  for (let sector = 0; sector < 8; sector++) {
    const start = sector * sectorLength;
    const direction = sector % 2 ? -1 : 1;
    for (let bay = 0; bay < 3; bay++) {
      build.bay(start + ((bay + 0.5) * sectorLength) / 3, -4.03);
      if (hydro) hydroponicBay(place);
      else workshopBay(place, (bay + sector) % 2 === 0);
    }
    if (hydro) {
      groundUnit(start + 6, sector % 3 ? 1.65 * direction : 0);
      pendant(start + 15, -1.7 * direction);
      bulkhead(start + 26, direction * 1.35);
    } else {
      bulkhead(start + 7.4, -direction * 1.45);
      groundUnit(start + 17, -direction * 1.45);
      pendant(start + 25, direction * 1.8);
      groundUnit(start + 32, sector % 3 ? 0 : -direction * 1.9);
    }
  }
  const group = build.finish();
  for (const o of obstacles) if (o.mesh) group.add(o.mesh);
  return { group, obstacles };
}
