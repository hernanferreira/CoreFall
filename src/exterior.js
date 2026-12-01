import * as THREE from 'three';

const TAU = Math.PI * 2;
const box = new THREE.BoxGeometry();
const matrix = new THREE.Object3D();

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Bake the astronomical textures once. All shots share the same sky, and
// mobile GPUs only sample a texture when rendering clouds and nebulae.
const random = randomSequence(7329);
const lattice = Float32Array.from({ length: 128 * 128 }, random);
function noise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let u = x - ix,
    v = y - iy;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const row0 = (iy & 127) << 7,
    row1 = ((iy + 1) & 127) << 7;
  const col0 = ix & 127,
    col1 = (ix + 1) & 127;
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(lattice[row0 + col0], lattice[row0 + col1], u),
    THREE.MathUtils.lerp(lattice[row1 + col0], lattice[row1 + col1], u),
    v,
  );
}

function turbulence(x, y) {
  return (
    noise(x, y) * 0.52 +
    noise(x * 2, y * 2) * 0.27 +
    noise(x * 4, y * 4) * 0.14 +
    noise(x * 8, y * 8) * 0.07
  );
}

function addSpace(scene) {
  const sky = canvasTexture(1024, 512, (ctx, width, height) => {
    const pixels = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x / width,
          v = y / height;
        // Periodic noise in longitude makes the band continuous at the seam.
        const n = turbulence(u * 128, v * 16);
        const lane =
          v - 0.46 - 0.15 * Math.sin(TAU * u + 0.8) - 0.04 * (n - 0.5);
        const dust = turbulence(128 * u + 2 * n, 46 * v + n);
        const band = Math.exp(-lane * lane * 130) * (0.18 + n) * (0.45 + dust);
        const edge =
          Math.exp(-Math.abs(lane + 0.012) * 23) * Math.max(0, dust - 0.32);
        const warm = 0.5 + 0.5 * Math.sin(TAU * u + 1.7);
        const i = (y * width + x) * 4;
        pixels.data[i] = 4 + band * (19 + warm * 31) + edge * 50;
        pixels.data[i + 1] = 8 + band * (24 + (1 - warm) * 15) + edge * 31;
        pixels.data[i + 2] = 17 + band * (38 + (1 - warm) * 16) + edge * 30;
        pixels.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  });
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  // A brighter, lower-frequency environment supplies broad reflections on
  // the brushed hull. It is independent of the exposure of the distant sky.
  const lighting = canvasTexture(256, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#9bafd8');
    grad.addColorStop(0.46, '#3d526c');
    grad.addColorStop(0.55, '#101522');
    grad.addColorStop(1, '#75665d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff1c9';
    ctx.fillRect(24, 18, 39, 13);
    ctx.fillStyle = '#b4e2fa';
    ctx.fillRect(135, 45, 48, 6);
  });
  lighting.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = lighting;
  scene.environmentIntensity = 0.8;

  const points = [],
    colors = [],
    sizes = [];
  const direction = new THREE.Vector3();
  const tint = new THREE.Color();
  for (let i = 0; i < 5400; i++) {
    const lon = TAU * random(),
      y = 2 * random() - 1,
      r = Math.sqrt(1 - y * y);
    direction
      .set(Math.cos(lon) * r, y, Math.sin(lon) * r)
      .multiplyScalar(180 + random() * 45);
    points.push(...direction.toArray());
    tint.set(i % 11 === 0 ? '#ffe1ae' : i % 4 === 0 ? '#b4daff' : '#e5efff');
    tint.multiplyScalar(0.23 + random() * 0.77);
    colors.push(...tint.toArray());
    sizes.push(0.65 + Math.pow(random(), 7) * 3.3);
  }
  const field = new THREE.BufferGeometry();
  field.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  field.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  field.setAttribute('diameter', new THREE.Float32BufferAttribute(sizes, 1));
  field.computeBoundingSphere();
  scene.add(
    new THREE.Points(
      field,
      new THREE.ShaderMaterial({
        vertexColors: true,
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float diameter; varying vec3 tint;
      void main(){tint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=diameter;}`,
        fragmentShader: `varying vec3 tint; void main(){vec2 p=gl_PointCoord-.5;
      float d=dot(p,p); if(d>.25) discard; gl_FragColor=vec4(tint,exp(-10.*d));
      #include <colorspace_fragment>
    }`,
      }),
    ),
  );

  const planetMap = canvasTexture(768, 384, (ctx, w, h) => {
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / w,
          v = y / h,
          swirl = turbulence(u * 128, v * 12);
        const fog = turbulence(u * 128 + swirl * 1.7, v * 34 + swirl * 2.6);
        const band = 0.5 + 0.5 * Math.sin(v * 83 + swirl * 5 + fog * 3);
        const storm = Math.min(1, Math.max(0, (fog - 0.31) * 1.6));
        const i = 4 * (y * w + x);
        image.data[i] = 19 + 63 * band + 64 * storm;
        image.data[i + 1] = 54 + 79 * band + 61 * storm;
        image.data[i + 2] = 79 + 83 * band + 45 * storm;
        image.data[i + 3] = 255;
      }
    ctx.putImageData(image, 0, 0);
  });
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(16, 80, 48),
    new THREE.ShaderMaterial({
      uniforms: { surface: { value: planetMap } },
      vertexShader: `varying vec2 tc; varying vec3 nWorld; varying vec3 pos;
      void main(){tc=uv; nWorld=mat3(modelMatrix)*normal;pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
      fragmentShader: `uniform sampler2D surface; varying vec2 tc; varying vec3 nWorld; varying vec3 pos;
      void main(){vec3 n=normalize(nWorld);float sun=dot(n,normalize(vec3(.85,.69,-.49)));
        float mu=max(0.,dot(n,normalize(cameraPosition-pos)));
        vec3 albedo=texture2D(surface,tc).rgb;
        vec3 lit=albedo*(.028+1.36*max(sun,0.));
        lit+=vec3(.13,.48,.73)*pow(1.-mu,3.6)*smoothstep(-.32,.64,sun);
        gl_FragColor=vec4(lit,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  globe.rotation.z = -0.29;
  globe.position.set(-26, -19, -48);
  scene.add(globe);
}

function makeHullAtlas() {
  const atlas = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d8dcde';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 4; row++) {
      let x = 0;
      while (x < w) {
        const span = 45 + Math.floor(random() * 95);
        ctx.fillStyle = ['#c6cdcf', '#dbe0df', '#b4bfc7', '#e6e4db'][
          Math.floor(random() * 4)
        ];
        ctx.fillRect(x + 2, row * 64 + 2, span - 3, 60);
        ctx.fillStyle = '#8b969c';
        ctx.fillRect(x, row * 64, span, 2);
        ctx.fillRect(x, row * 64, 2, 64);
        ctx.fillStyle = '#727b83';
        ctx.fillRect(x + 6, row * 64 + 6, 3, 3);
        x += span;
      }
    }
    ctx.fillStyle = '#53616d';
    ctx.fillRect(24, 24, 123, 13);
    for (let i = 0; i < 11; i++) {
      ctx.fillStyle = '#a7b7c2';
      ctx.fillRect(28 + i * 11, 25, 3, 10);
    }
    ctx.fillStyle = '#b66536';
    ctx.fillRect(341, 185, 62, 4);
    ctx.fillStyle = '#49515a';
    ctx.font = 'bold 19px monospace';
    ctx.fillText('CF / 08', 353, 222);
  });
  atlas.anisotropy = 4;
  return atlas;
}

// Bevelled pressure-hull sections. Each plate has caps and a small physical
// seam, so the highlights travel over the edges as the camera orbits.
function armoredSection(radius, step) {
  const contour = [
    [-0.16, 0.225],
    [0.16, 0.225],
    [0.23, 0.15],
    [0.23, -0.13],
    [0.15, -0.21],
    [-0.15, -0.21],
    [-0.23, -0.14],
    [-0.23, 0.15],
  ];
  const vertices = [],
    uv = [],
    indices = [];
  const width = step * 0.955,
    divisions = 5;
  function vertex(index, angle, u, v) {
    const [radial, z] = contour[index],
      r = radius + radial;
    vertices.push(r * Math.cos(angle), r * Math.sin(angle), z);
    uv.push(u, v);
  }
  for (let j = 0; j < contour.length; j++) {
    const next = (j + 1) % contour.length,
      base = vertices.length / 3;
    for (let k = 0; k <= divisions; k++) {
      const u = k / divisions,
        a = (u - 0.5) * width;
      vertex(j, a, u, 0);
      vertex(next, a, u, 1);
      if (k === divisions) continue;
      const n = base + k * 2;
      indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  }
  for (const side of [-1, 1]) {
    const base = vertices.length / 3;
    contour.forEach((_, i) =>
      vertex(i, side * width * 0.5, 0.5 + contour[i][0], 0.5 + contour[i][1]),
    );
    for (let k = 1; k < contour.length - 1; k++) {
      if (side < 0) indices.push(base, base + k + 1, base + k);
      else indices.push(base, base + k, base + k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function instances(parent, geometry, material, parts) {
  const batch = new THREE.InstancedMesh(geometry, material, parts.length);
  parts.forEach(([a, r, z, sx, sy, sz, color], i) => {
    matrix.position.set(Math.cos(a) * r, Math.sin(a) * r, z);
    matrix.rotation.set(0, 0, a);
    matrix.scale.set(sx, sy, sz);
    matrix.updateMatrix();
    batch.setMatrixAt(i, matrix.matrix);
    if (color) batch.setColorAt(i, new THREE.Color(color));
  });
  batch.computeBoundingSphere();
  parent.add(batch);
}

function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const child = new THREE.Mesh(g, m);
  child.position.set(x, y, z);
  parent.add(child);
  return child;
}

function addSolarWings(joint, radius, frame) {
  const cells = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0a1629';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 12; row++)
      for (let col = 0; col < 5; col++) {
        ctx.fillStyle = ['#233959', '#314867', '#354461', '#273e5c'][
          (col + row) % 4
        ];
        ctx.fillRect(col * 51 + 2, row * 21 + 2, 47, 18);
        ctx.fillStyle = '#647388';
        ctx.fillRect(col * 51 + 5, row * 21 + 4, 40, 1);
      }
  });
  const array = new THREE.MeshStandardMaterial({
    map: cells,
    roughness: 0.34,
    metalness: 0.48,
  });
  for (let j = 0; j < 4; j++) {
    const rack = new THREE.Group(),
      a = Math.PI * (0.13 + j * 0.5);
    rack.rotation.z = a;
    rack.position.set(radius * Math.cos(a), radius * Math.sin(a), 0);
    joint.add(rack);
    mesh(rack, new THREE.BoxGeometry(1.38, 0.07, 0.07), frame, 0.82, 0);
    for (const side of [-1, 1]) {
      mesh(
        rack,
        new THREE.BoxGeometry(1.04, 0.69, 0.048),
        frame,
        0.98,
        side * 0.42,
      );
      mesh(
        rack,
        new THREE.BoxGeometry(0.97, 0.615, 0.053),
        array,
        0.98,
        side * 0.42,
      );
    }
  }
}

export function createExteriorScene(aspect) {
  const introScene = new THREE.Scene();
  addSpace(introScene);
  const introCamera = new THREE.PerspectiveCamera(38, aspect, 0.05, 620);
  introCamera.position.set(0, 1, 22);
  introCamera.lookAt(0, 0, 0);
  introScene.add(new THREE.HemisphereLight(0xc9e8ff, 0x413547, 0.85));
  for (const [color, power, x, y, z] of [
    [0xffe0b5, 3.3, 6, 8, 8],
    [0x65a9ff, 2.2, -8, -2, -5],
  ]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    introScene.add(light);
  }
  const gimbalRoot = new THREE.Group(),
    gimbals = [];
  introScene.add(gimbalRoot);
  const outerHull = new THREE.MeshStandardMaterial({
    color: '#c4cdd2',
    metalness: 0.72,
    roughness: 0.31,
  });
  const armor = outerHull.clone();
  armor.map = makeHullAtlas();
  armor.color.set('#ffffff');
  const graphite = new THREE.MeshStandardMaterial({
    color: '#263748',
    metalness: 0.72,
    roughness: 0.36,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: '#bb8450',
    metalness: 0.68,
    roughness: 0.32,
  });
  const ringWindow = new THREE.MeshStandardMaterial({
    color: '#a2f6ff',
    emissive: '#39bed1',
    emissiveIntensity: 1.3,
  });
  const warm = new THREE.MeshBasicMaterial({ color: '#ffd39a' });
  let parent = gimbalRoot;
  for (let i = 0; i < 8; i++) {
    const joint = new THREE.Group(),
      hubs = new THREE.Group(),
      radius = 6.1 - i * 0.62;
    parent.add(joint);
    joint.add(hubs);
    parent = joint;
    const sectors = Math.max(14, 44 - 4 * i),
      step = TAU / sectors;
    mesh(joint, new THREE.TorusGeometry(radius, 0.193, 8, 128), graphite);
    const panels = [],
      windows = [],
      rails = [],
      instruments = [];
    for (let j = 0; j < sectors; j++) {
      const a = j * step;
      panels.push([
        a,
        0,
        0,
        1,
        1,
        1,
        j % 11 === 0 ? '#d9864e' : j % 7 === 0 ? '#77858f' : '#f1f4f3',
      ]);
      rails.push([a, radius - 0.07, 0.231, 0.083, radius * step * 0.73, 0.025]);
      for (let k = -2; k <= 2; k++) {
        windows.push([
          a + k * step * 0.091,
          radius - 0.07,
          0.25,
          0.037,
          radius * step * 0.045,
          0.022,
        ]);
      }
      if (j % 4 === 0)
        instruments.push([a, radius + 0.065, 0.245, 0.128, 0.17, 0.11]);
    }
    instances(joint, armoredSection(radius, step), armor, panels);
    instances(joint, box, graphite, rails);
    instances(joint, box, i % 3 === 1 ? warm : ringWindow, windows);
    instances(joint, box, brass, instruments);
    mesh(
      joint,
      new THREE.TorusGeometry(radius + 0.14, 0.031, 8, 128),
      brass,
      0,
      0,
      -0.19,
    );
    for (const side of [-1, 1]) {
      const length = i === 0 ? 0.4 : 0.62;
      const stem = mesh(
        hubs,
        new THREE.CylinderGeometry(0.108, 0.108, length, 16),
        brass,
        side * (radius + length * 0.5),
      );
      stem.rotation.z = Math.PI / 2;
      mesh(
        hubs,
        new THREE.CylinderGeometry(0.192, 0.192, 0.5, 16),
        graphite,
        side * radius,
      ).rotation.x = Math.PI / 2;
      mesh(
        hubs,
        new THREE.TorusGeometry(0.13, 0.034, 8, 20),
        brass,
        side * radius,
        0,
        0.256,
      );
      mesh(
        hubs,
        new THREE.CircleGeometry(0.09, 16),
        ringWindow,
        side * radius,
        0,
        0.26,
      );
    }
    if (i === 0) addSolarWings(joint, radius, brass);
    gimbals.push({
      joint,
      hubs,
      radius,
      axis: new THREE.Vector3(1, 0, 0),
      angle: 0,
    });
  }

  const glow = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,249,200,.9)');
    g.addColorStop(0.24, 'rgba(255,174,84,.34)');
    g.addColorStop(0.56, 'rgba(255,135,47,.10)');
    g.addColorStop(1, 'rgba(255,110,31,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  mesh(
    parent,
    new THREE.IcosahedronGeometry(0.57, 2),
    new THREE.MeshBasicMaterial({ color: '#ffdfa0' }),
  );
  const cage = new THREE.MeshStandardMaterial({
    color: '#b5c0cc',
    metalness: 0.7,
    roughness: 0.28,
  });
  for (let j = 0; j < 3; j++) {
    const guard = mesh(
      parent,
      new THREE.TorusGeometry(0.78, 0.068, 8, 64),
      cage,
    );
    guard.rotation.set(j === 0 ? 0 : Math.PI / 2, j === 2 ? Math.PI / 2 : 0, 0);
  }
  const flare = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  flare.scale.set(2.45, 2.45, 1);
  parent.add(flare);
  return {
    introScene,
    introCamera,
    gimbalRoot,
    gimbals,
    outerHull,
    ringWindow,
  };
}
