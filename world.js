import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { regions, rainbowBands } from './shared/catalog.js';
export { regions, rainbowBands };

const Y = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const radius = 2.02;
const bayAxis = new THREE.Vector3(.98, .07, .21).normalize();
const bayEast = Y.clone().cross(bayAxis).normalize();
const bayNorth = bayAxis.clone().cross(bayEast);
const beachWidth = .035;
const gray = {
  ocean: '#929fa1', land: '#c4c5b9', sand: '#dad5c9', river: '#8eaaad',
  mountain: '#a6a59f', snow: '#eeece3', trees: '#adb3a6', trunks: '#8c9187',
  redFlowers: '#c4bcb4', pinkFlowers: '#c5babc', purpleFlowers: '#b3acbe',
  sun: '#e7dcca', cloud: '#f0eee7', rainbow: '#dce2ed',
  schoolRoof: '#aaa49e', schoolWalls: '#dedad0', boatSail: '#e6e1d6', boatHull: '#aaa39b',
  mushroomCaps: '#aaa4a6', mushroomStems: '#dad5cb', pond: '#97adb0',
  duck: '#d4cfc1', duckBill: '#b8afa3', grove: '#a6b897', shallows: '#acc4c6',
  bird: '#b1bbc4', bear: '#b8a899', rabbit: '#dedbd2', cat: '#d9c8ba', dog: '#b8a99d',
  apple: '#b9a2a0', appleLeaf: '#a6b0a0', pumpkin: '#b6a29c', pumpkinStem: '#9ea990',
  cactus: '#a2aea2', flower: '#b7a9b5', flowerCenter: '#c6b587', pot: '#c8b4a0',
  fish: '#a3afb4', fishFin: '#c9ba9e', fishEye: '#575c5c',
};

function bayEdge(angle) {
  return 1.01 + .11 * Math.sin(2 * angle + .4) + .075 * Math.cos(3 * angle - .5)
    + .047 * Math.sin(5 * angle + .1);
}

function shoreDistance(direction) {
  const east = direction.dot(bayEast);
  const north = direction.dot(bayNorth);
  return Math.atan2(Math.hypot(east, north), direction.dot(bayAxis)) - bayEdge(Math.atan2(north, east));
}

function landHeight(direction, distance) {
  const { x, y, z } = direction;
  const relief = .031 + .017 * Math.sin(8 * x + 5 * z) * Math.cos(9 * y - 4 * x);
  return radius + .014 + relief * THREE.MathUtils.smoothstep(distance, 0, .25);
}

function bayDirection(angle, distance) {
  return bayAxis.clone().multiplyScalar(Math.cos(distance))
    .addScaledVector(bayEast, Math.cos(angle) * Math.sin(distance))
    .addScaledVector(bayNorth, Math.sin(angle) * Math.sin(distance));
}

function makePatch(normal, width, height, phase) {
  const up = normal.clone().normalize();
  const east = Y.clone().cross(up).normalize();
  const north = up.clone().cross(east);
  const edge = angle => 1 + .086 * Math.sin(3 * angle + phase)
    + .073 * Math.cos(5 * angle - phase) + .035 * Math.sin(7 * angle + phase);
  const bounds = (angle, fraction) => new THREE.Vector2(
    width * Math.cos(angle) * edge(angle) * fraction,
    height * Math.sin(angle) * edge(angle) * fraction,
  );
  function surface(x, y, lift = 0) {
    const forward = Math.sqrt(Math.max(.016, 1 - x * x - y * y));
    const point = up.clone().multiplyScalar(forward).addScaledVector(east, x).addScaledVector(north, y).normalize();
    return point.multiplyScalar(landHeight(point, shoreDistance(point)) + lift);
  }
  return { bounds, surface };
}

function gridGeometry(rows, columns, vertex, inverse = false) {
  const positions = [];
  const colors = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const { point, shade } = vertex(row / rows, column / columns);
      positions.push(point.x, point.y, point.z);
      colors.push(shade, shade, shade);
      if (row === rows || column === columns) continue;
      const index = row * (columns + 1) + column;
      const below = index + columns + 1;
      if (inverse) indices.push(index, index + 1, below, index + 1, below + 1, below);
      else indices.push(index, below, index + 1, index + 1, below, below + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function landGeometry(beach, compact) {
  return gridGeometry(beach ? 5 : compact ? 48 : 80, compact ? 120 : 160, (step, slice) => {
    const angle = slice * TAU;
    const edge = bayEdge(angle);
    const distance = beach ? edge + step * beachWidth : THREE.MathUtils.lerp(edge + beachWidth, Math.PI - .0001, step);
    const point = bayDirection(angle, distance);
    const { x, y, z } = point;
    const shade = beach ? .86 + .14 * step : .93 + .044 * Math.sin(x * 13 + y * 7 + z * 4) + .029 * Math.cos(y * 17 - z * 6);
    return { point: point.multiplyScalar(landHeight(point, distance - edge)), shade };
  });
}

function riverGeometry(patch) {
  const river = new THREE.SplineCurve([
    new THREE.Vector2(-.26, .41), new THREE.Vector2(-.10, .35),
    new THREE.Vector2(.04, .21), new THREE.Vector2(-.018, .045),
    new THREE.Vector2(.10, -.105), new THREE.Vector2(.33, -.13),
    new THREE.Vector2(.46, -.23), new THREE.Vector2(.55, -.33),
    new THREE.Vector2(.67, -.365), new THREE.Vector2(.76, -.405),
    new THREE.Vector2(.84, -.43),
  ]);
  const geometry = gridGeometry(105, 10, (step, across) => {
    const point = river.getPoint(step);
    const tangent = river.getTangent(step);
    const width = .027 + .029 * Math.sin(step * Math.PI * .78);
    const offset = (across * 2 - 1) * width;
    const x = point.x - tangent.y * offset;
    const y = point.y + tangent.x * offset;
    const position = patch.surface(x, y, .007);
    const beyondShore = 1 - THREE.MathUtils.smoothstep(shoreDistance(position.clone().normalize()), -.039, -.003);
    position.setLength(THREE.MathUtils.lerp(position.length(), radius - .032, beyondShore));
    return { point: position, shade: .72 + .26 * Math.sin(across * Math.PI * .83) };
  });
  return { geometry, center: patch.surface(.10, -.105), curve: river };
}

function mountainGeometry(bottom, top, size, seed, compact) {
  return gridGeometry(compact ? 12 : 18, compact ? 36 : 52, (height, slice) => {
    const t = THREE.MathUtils.lerp(bottom, top, height);
    const angle = slice * TAU;
    const base = Math.max(.001, (1 - t) ** 1.05 * (.93 + .12 * Math.sin(t * Math.PI)));
    const irregular = 1 + .18 * Math.sin(3 * angle + seed + .2 * t)
      + .12 * Math.sin(5 * angle - seed) * (1 - .6 * t);
    const rim = base * irregular;
    const x = size.x * (rim * Math.cos(angle) + .14 * t);
    const z = size.z * (rim * Math.sin(angle) - .08 * t);
    const y = size.y * (t + .035 * Math.sin(3 * angle + seed) * Math.sin(t * Math.PI));
    return { point: new THREE.Vector3(x, y, z), shade: .94 + .05 * Math.sin(4 * angle + seed) };
  });
}

function arcGeometry(band) {
  const outside = 2.75 - band * .151;
  return gridGeometry(5, 98, (across, step) => {
    const angle = THREE.MathUtils.lerp(.135, Math.PI - .135, step);
    const distance = outside - across * .136;
    return {
      point: new THREE.Vector3(Math.cos(angle) * distance, .24 + Math.sin(angle) * distance, -1.15),
      shade: .86 + .14 * Math.sin(across * Math.PI * .9),
    };
  }, true);
}

export function createWorld(scene, compact = false) {
  const planet = new THREE.Group();
  planet.position.y = -.06;
  const pickables = [];
  const anchors = new Map();
  const materials = new Map();
  const orb = new THREE.SphereGeometry(1, compact ? 18 : 24, compact ? 12 : 18);
  const petalGeometry = new THREE.SphereGeometry(1, compact ? 8 : 12, compact ? 5 : 8);
  const brush = new THREE.Color();
  const paintStates = new Map();
  const cloudGroups = [];
  scene.add(planet);

  function material(id, options = {}) {
    const initial = id.startsWith('rainbow-') ? gray.rainbow : gray[id];
    const coat = new THREE.MeshStandardMaterial({ color: initial, roughness: .77, ...options });
    coat.userData.gray = initial;
    if (!materials.has(id)) materials.set(id, []);
    materials.get(id).push(coat);
    return coat;
  }

  function mesh(parent, id, geometry, coat) {
    const object = new THREE.Mesh(geometry, coat);
    object.userData.region = id;
    if (['ocean', 'land', 'sand', 'river', 'mountain', 'snow', 'pond'].includes(id)) object.receiveShadow = true;
    if (id === 'mountain' || id === 'snow') object.castShadow = true;
    parent.add(object);
    if (id) pickables.push(object);
    return object;
  }

  function onPlanet(patch, x, y) {
    const node = new THREE.Group();
    node.position.copy(patch.surface(x, y, -.008));
    node.quaternion.setFromUnitVectors(Y, node.position.clone().normalize());
    planet.add(node);
    return node;
  }

  const oceanGeometry = new THREE.SphereGeometry(radius, compact ? 80 : 112, compact ? 48 : 72);
  const oceanPositions = oceanGeometry.getAttribute('position');
  const oceanColors = [];
  for (let index = 0; index < oceanPositions.count; index++) {
    const x = oceanPositions.getX(index);
    const y = oceanPositions.getY(index);
    const z = oceanPositions.getZ(index);
    const tone = .90 + .04 * Math.sin(4 * x + 3 * z) * Math.cos(5 * y) + .04 * (1 + y / radius) / 2;
    oceanColors.push(tone, tone, tone);
  }
  oceanGeometry.setAttribute('color', new THREE.Float32BufferAttribute(oceanColors, 3));
  mesh(planet, 'ocean', oceanGeometry, material('ocean', { vertexColors: true, roughness: .47 }));

  const front = makePatch(new THREE.Vector3(-.10, .055, 1), .82, .87, .45);
  const back = makePatch(new THREE.Vector3(.15, .025, -1), .79, .83, 1.75);
  const west = makePatch(new THREE.Vector3(-.98, -.06, -.08), .39, .48, 1.1);
  const schoolAt = new THREE.Vector2(.10, -.05);
  const mushroomsAt = new THREE.Vector2(.14, -.49);
  const purpleFlowersAt = new THREE.Vector2(-.08, .34);
  const appleAt = new THREE.Vector2(-.65, .10);
  const pumpkinAt = new THREE.Vector2(-.65, -.54);
  const cactusAt = new THREE.Vector2(-.015, -.29);
  const flowerAt = new THREE.Vector2(-.34, -.30);
  const pondAt = new THREE.Vector2(.42, -.25);
  const animals = [
    ['bird', front, .29, .44], ['cat', front, -.43, .04],
    ['bear', back, -.23, .27], ['rabbit', back, .09, -.18], ['dog', west, 0, -.22],
  ];
  const shallows = gridGeometry(8, 144, (step, slice) => {
    const angle = slice * TAU;
    return { point: bayDirection(angle, bayEdge(angle) - .16 + .16 * step).multiplyScalar(radius + .008), shade: .9 + step * .1 };
  });
  mesh(planet, 'shallows', shallows, material('shallows', { vertexColors: true }));
  anchors.set('shallows', bayDirection(3.42, bayEdge(3.42) - .08));
  mesh(planet, 'land', landGeometry(false, compact), material('land', { vertexColors: true }));
  mesh(planet, 'sand', landGeometry(true, compact), material('sand', { vertexColors: true }));
  const river = riverGeometry(front);
  mesh(planet, 'river', river.geometry, material('river', { vertexColors: true, roughness: .6 }));
  anchors.set('river', river.center);
  anchors.set('ocean', new THREE.Vector3(1, -.22, .65));
  anchors.set('land', front.surface(-.30, -.23));
  anchors.set('sand', bayDirection(3.42, bayEdge(3.42) + beachWidth / 2));

  const mountainCoat = material('mountain', { vertexColors: true, side: THREE.DoubleSide });
  const snowCoat = material('snow', { vertexColors: true, side: THREE.DoubleSide });
  function makeMountain(patch, x, y, size, seed) {
    const foot = onPlanet(patch, x, y);
    foot.position.setLength(foot.position.length() - .048);
    const snowLine = .49 + seed * .055;
    mesh(foot, 'mountain', mountainGeometry(0, snowLine, size, seed, compact), mountainCoat);
    mesh(foot, 'snow', mountainGeometry(snowLine, 1, size, seed, compact), snowCoat);
  }
  makeMountain(front, -.43, .48, new THREE.Vector3(.48, .70, .40), .64);
  makeMountain(front, -.19, .64, new THREE.Vector3(.34, .49, .30), 1.45);
  makeMountain(front, -.61, .36, new THREE.Vector3(.31, .35, .25), 2.1);
  makeMountain(back, .19, .49, new THREE.Vector3(.58, .61, .39), 1.25);
  anchors.set('mountain', front.surface(-.43, .48));
  anchors.set('snow', front.surface(-.43, .48));

  let seed = 8462;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function batch(id, geometry, coat, items) {
    const instances = new THREE.InstancedMesh(geometry, coat, items.length);
    const dummy = new THREE.Object3D();
    items.forEach(({ point, scale, normal, shade }, index) => {
      dummy.position.copy(point);
      dummy.scale.copy(scale);
      dummy.quaternion.setFromUnitVectors(Y, normal);
      dummy.updateMatrix();
      instances.setMatrixAt(index, dummy.matrix);
      const tint = brush.setRGB(shade, shade, shade);
      instances.setColorAt(index, tint);
    });
    instances.userData.region = id;
    instances.castShadow = id === 'trunks' || id === 'trees';
    planet.add(instances);
    pickables.push(instances);
  }

  const crowns = [];
  const trunks = [];
  const riverPoints = river.curve.getPoints(32);
  const reservedFlowers = [[-.34, -.15], [.51, .22]];
  function plantTree(patch, x, y, scale, reserved) {
    const shade = .76 + .23 * random();
    const height = .151 + random() * .035;
    if (reserved) return;
    const ground = patch.surface(x, y);
    const normal = ground.clone().normalize();
    trunks.push({ point: ground.clone().addScaledVector(normal, .081 * scale), normal, shade, scale: new THREE.Vector3(.030, .19, .030).multiplyScalar(scale) });
    crowns.push({ point: ground.clone().addScaledVector(normal, .22 * scale), normal, shade, scale: new THREE.Vector3(.118, height, .108).multiplyScalar(scale) });
  }
  function plantForest(patch, count) {
    const occupied = [];
    const planted = [];
    for (let attempt = 0; attempt < 240 && occupied.length < count; attempt++) {
      const angle = random() * TAU;
      const { x, y } = patch.bounds(angle, .16 + .79 * Math.sqrt(random()));
      const safeRegion = patch === front
        ? !riverPoints.some(point => Math.hypot(point.x - x, point.y - y) < .11)
          && !reservedFlowers.some(([px, py]) => Math.hypot(px - x, py - y) < .24)
          && !(x < -.14 && y > .30)
        : Math.hypot(x + .22, y + .19) > .24 && !(x > -.03 && y > .34);
      if (!safeRegion || occupied.some(([px, py]) => Math.hypot(px - x, py - y) < .116)) continue;
      occupied.push([x, y]);
      const scale = .61 + .44 * random();
      const near = (point, clearance) => Math.hypot(point.x - x, point.y - y) < clearance;
      const reservedForProp = patch === front
        ? near(schoolAt, .35) || near(mushroomsAt, .15) || near(purpleFlowersAt, .17)
          || near(appleAt, .18) || near(pumpkinAt, .18) || near(cactusAt, .19) || near(flowerAt, .14)
        : patch === back && near(pondAt, .24);
      const reserved = reservedForProp || animals.some(([, area, ax, ay]) => area === patch && Math.hypot(ax - x, ay - y) < .16)
        || shoreDistance(patch.surface(x, y).normalize()) < beachWidth + .02;
      plantTree(patch, x, y, scale, reserved);
      if (!reserved) planted.push([x, y]);
    }
    return planted;
  }
  const frontTrees = plantForest(front, 35);
  plantForest(back, 31);
  const groveStart = crowns.length;
  const [[gx, gy]] = plantForest(west, 11);
  batch('grove', orb, material('grove'), crowns.splice(groveStart));
  anchors.set('grove', west.surface(gx, gy));
  const [treeX, treeY] = frontTrees.find(([x, y]) => Math.hypot(x - .39, y - .39) < .36) ?? frontTrees[0];
  anchors.set('trees', front.surface(treeX, treeY));
  anchors.set('trunks', front.surface(treeX, treeY));
  batch('trunks', new THREE.CylinderGeometry(.72, 1, 1, 10), material('trunks'), trunks);
  batch('trees', orb, material('trees', { roughness: .82 }), crowns);

  function flowerBed(id, patch, x, y, count, centerId = id) {
    const flowers = [];
    const centers = [];
    for (let index = 0; index < count; index++) {
      const angle = index * 2.399963;
      const spacing = Math.sqrt((index + .45) / count);
      const base = patch.surface(x + Math.cos(angle) * .153 * spacing, y + Math.sin(angle) * .124 * spacing);
      const normal = base.clone().normalize();
      const size = .033 + .019 * random();
      const hub = base.clone().addScaledVector(normal, size * .75);
      const side = Y.clone().cross(normal).normalize();
      const other = normal.clone().cross(side);
      for (let petal = 0; petal < 5; petal++) {
        const theta = petal * TAU / 5 + angle;
        const point = hub.clone().addScaledVector(side, Math.cos(theta) * size * .57)
          .addScaledVector(other, Math.sin(theta) * size * .57);
        flowers.push({ point, normal, scale: new THREE.Vector3(.48, .55, .48).multiplyScalar(size), shade: .85 + .14 * random() });
      }
      centers.push({ point: hub.addScaledVector(normal, size * .15), normal, scale: new THREE.Vector3(.4, .48, .4).multiplyScalar(size), shade: 1 });
    }
    const coat = material(id);
    batch(id, petalGeometry, coat, flowers);
    batch(centerId, petalGeometry, centerId === id ? coat : material(centerId), centers);
    anchors.set(id, patch.surface(x, y));
    if (centerId !== id) anchors.set(centerId, patch.surface(x, y));
  }
  flowerBed('redFlowers', front, -.35, -.17, 41, 'flowerCenter');
  flowerBed('purpleFlowers', front, purpleFlowersAt.x, purpleFlowersAt.y, 24);
  flowerBed('pinkFlowers', back, -.22, -.19, 39, 'flowerCenter');
  const border = Array.from({ length: 28 }, (_, i) => {
    const angle = TAU * i / 28;
    const point = back.surface(-.22 + .18 * Math.cos(angle), -.19 + .15 * Math.sin(angle), .006);
    return { point, normal: point.clone().normalize(), scale: new THREE.Vector3(.042, .029, .042), shade: .94 };
  });
  batch('pinkFlowers', petalGeometry, new THREE.MeshStandardMaterial({ color: '#f7ebcd' }), border);
  flowerBed('flower', front, flowerAt.x, flowerAt.y, 9, 'flowerCenter');

  function landmark(point, ids, viewFrom = point) {
    const group = new THREE.Group();
    group.position.copy(point);
    const normal = point.clone().normalize();
    const east = Y.clone().cross(normal).normalize();
    group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, normal, east.clone().cross(normal)));
    planet.add(group);
    for (const id of ids) anchors.set(id, viewFrom);
    return group;
  }

  const detail = new THREE.MeshStandardMaterial({ color: '#68615a', roughness: .86 });
  const ivory = new THREE.MeshStandardMaterial({ color: '#ede5d7', roughness: .87 });
  function piece(parent, id, geometry, position, coat) {
    const part = mesh(parent, id, geometry, coat ?? material(id));
    part.position.set(...position);
    part.castShadow = true;
    part.receiveShadow = true;
    return part;
  }
  function oval(parent, id, position, scale, coat) {
    const part = piece(parent, id, orb, position, coat);
    part.scale.set(...scale);
    return part;
  }
  function box(parent, id, position, size, round, coat) {
    return piece(parent, id, new RoundedBoxGeometry(...size, compact ? 2 : 3, round), position, coat);
  }
  function prism(outline, depth, bevel) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, steps: 1 });
    return geometry.translate(0, 0, -depth / 2);
  }

  const school = landmark(front.surface(schoolAt.x, schoolAt.y, .01), ['schoolRoof', 'schoolWalls']);
  school.rotation.set(.29, Math.PI, 0);
  school.scale.setScalar(1.28);
  box(school, 'schoolWalls', [0, .004, -.03], [1.04, .075, .48], .02, ivory);
  for (const side of [-1, 1]) {
    box(school, 'schoolWalls', [side * .36, .13, 0], [.25, .30, .27], .018);
    box(school, 'schoolRoof', [side * .37, .28, 0], [.27, .045, .31], .012);
    for (const row of [.08, .19]) {
      for (const column of [.31, .41]) {
        box(school, 'schoolWalls', [side * column, row, -.14], [.058, .065, .014], .005, detail);
      }
    }
  }
  oval(school, 'schoolRoof', [0, .424, -.224], [.068, .068, .012], ivory);
  box(school, 'schoolRoof', [0, .444, -.237], [.012, .046, .008], .003, detail);
  box(school, 'schoolRoof', [-.016, .424, -.237], [.038, .012, .008], .003, detail);
  box(school, 'schoolWalls', [0, .171, 0], [.49, .39, .34], .035);
  const sign = document.createElement('canvas');
  sign.width = 768;
  sign.height = 144;
  const ctx = sign.getContext('2d');
  ctx.fillStyle = '#9e3031';
  ctx.fillRect(0, 0, 768, 144);
  ctx.fillStyle = '#ffedaa';
  ctx.font = 'bold 88px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('博雅培文实验学校', 384, 103);
  const map = new THREE.CanvasTexture(sign);
  map.colorSpace = THREE.SRGBColorSpace;
  const plaque = piece(school, 'schoolWalls', new THREE.PlaneGeometry(.46, .086), [0, .266, -.226], new THREE.MeshBasicMaterial({ map }));
  plaque.rotation.y = Math.PI;
  piece(school, 'schoolRoof', prism([[-.31, 0], [0, .23], [.31, 0]], .39, .025), [.008, .342, 0]);
  box(school, 'schoolWalls', [0, .118, -.172], [.32, .20, .025], .011, detail);
  for (const x of [-.192, -.07, .07, .192]) {
    box(school, 'schoolWalls', [x, .13, -.204], [.039, .21, .04], .006, ivory);
  }

  const boatPoint = new THREE.Vector3(.80, .47, .39).normalize().multiplyScalar(radius - .012);
  const boat = landmark(boatPoint, ['boatHull', 'boatSail'], new THREE.Vector3(.87, .13, .47));
  const hull = oval(boat, 'boatHull', [0, .034, 0], [.27, .11, .125]);
  hull.rotation.y = -.18;
  box(boat, 'boatHull', [-.011, .27, .005], [.026, .39, .028], .009, detail);
  const sail = piece(boat, 'boatSail', prism([[.012, .0], [.015, .33], [.21, .019]], .024, .013), [0, .13, .018]);
  sail.rotation.x = -.44;
  const jib = piece(boat, 'boatSail', prism([[-.176, .011], [-.034, .25], [-.028, .0]], .019, .011), [0, .13, .018]);
  jib.rotation.x = -.44;

  const mushrooms = landmark(front.surface(mushroomsAt.x, mushroomsAt.y, -.016), ['mushroomCaps', 'mushroomStems'], front.surface(mushroomsAt.x, mushroomsAt.y + .21));
  anchors.set('mushroomStems', front.surface(.50, .10));
  const stemsCoat = material('mushroomStems');
  const capsCoat = material('mushroomCaps');
  for (const [x, z, scale] of [[-.10, -.035, .78], [.065, .019, 1.12], [.19, -.016, .62]]) {
    oval(mushrooms, 'mushroomStems', [x, .130 * scale, z], [.047 * scale, .150 * scale, .050 * scale], stemsCoat);
    oval(mushrooms, 'mushroomCaps', [x, .268 * scale, z], [.110 * scale, .067 * scale, .092 * scale], capsCoat);
    oval(mushrooms, 'mushroomCaps', [x - .032 * scale, .325 * scale, z - .022 * scale], [.017 * scale, .011 * scale, .018 * scale], ivory);
    oval(mushrooms, 'mushroomCaps', [x + .029 * scale, .307 * scale, z - .044 * scale], [.020 * scale, .010 * scale, .016 * scale], ivory);
  }

  const pondGeometry = gridGeometry(14, 72, (step, slice) => {
    const angle = slice * TAU;
    const r = Math.max(.001, step) * (1 + .12 * Math.sin(3 * angle) + .06 * Math.cos(5 * angle));
    const point = back.surface(pondAt.x + .177 * r * Math.cos(angle), pondAt.y + .119 * r * Math.sin(angle), .008);
    return { point, shade: .91 - .11 * step ** 3 + .075 * Math.sin(2 * angle + step * 3) * step };
  });
  mesh(planet, 'pond', pondGeometry, material('pond', { vertexColors: true, roughness: .42 }));
  anchors.set('pond', back.surface(pondAt.x, pondAt.y));
  const duck = landmark(back.surface(pondAt.x + .011, pondAt.y, .004), ['duck', 'duckBill'], back.surface(pondAt.x, pondAt.y + .19));
  duck.scale.setScalar(1.52);
  const duckCoat = material('duck');
  oval(duck, 'duck', [-.015, .044, 0], [.143, .074, .091], duckCoat);
  oval(duck, 'duck', [.079, .123, -.008], [.067, .072, .065], duckCoat);
  oval(duck, 'duck', [-.118, .075, .004], [.060, .040, .052], duckCoat).rotation.z = -.48;
  oval(duck, 'duckBill', [.137, .107, -.027], [.047, .023, .044]);
  for (const z of [-.048, .043]) oval(duck, 'duck', [.101, .144, z], [.013, .014, .009], detail);


  for (const [id, patch, x, y] of animals) {
    const pet = landmark(patch.surface(x, y, .04), [id]);
    pet.rotateX(-1.15);
    pet.scale.setScalar(id === 'bird' ? .74 : .88);
    const coat = material(id);
    const part = (position, scale, finish = coat) => oval(pet, id, position, scale, finish);
    part([0, .08, 0], [.115, .135, .105]);
    part([0, .22, .025], [.146, .13, .12]);
    for (const side of [-1, 1]) {
      part([side * .057, .235, .138], [.015, .02, .012], detail);
      part([side * .075, .005, .05], [.052, .042, .057]);
      if (id === 'cat') piece(pet, id, new THREE.ConeGeometry(.065, .14, 4), [side * .092, .327, .022], coat).rotation.z = -.29 * side;
      if (id === 'bear') part([side * .108, .322, .014], [.059, .059, .04]);
      if (id === 'rabbit') part([side * .065, .397, .014], [.045, .128, .037]).rotation.z = -.18 * side;
      if (id === 'dog') part([side * .139, .215, .046], [.052, .113, .055], detail).rotation.z = .21 * side;
      if (id === 'bird') part([side * .137, .116, 0], [.1, .047, .05]).rotation.z = .55 * side;
    }
    if (id === 'bird') part([0, .19, .153], [.046, .026, .049], new THREE.MeshStandardMaterial({color: '#ef993c'}));
    else {
      part([0, .177, .133], [.061, .043, .025], ivory);
      part([0, .19, .158], [.021, .015, .011], detail);
    }
  }
  const apple = landmark(front.surface(appleAt.x, appleAt.y, -.018), ['apple', 'appleLeaf']);
  const appleCoat = material('apple', { roughness: .42 });
  const appleLeafCoat = material('appleLeaf');
  for (const [x, z, scale] of [[-.108, -.018, .82], [.025, .015, 1.04], [.159, -.012, .76]]) {
    oval(apple, 'apple', [x, .098 * scale, z], [.087 * scale, .108 * scale, .081 * scale], appleCoat);
    const leaf = oval(apple, 'appleLeaf', [x + .035, .206 * scale, z], [.044, .016, .024], appleLeafCoat);
    leaf.rotation.z = -.4;
  }
  box(apple, 'appleLeaf', [.04, .258, 0], [.022, .065, .023], .01, appleLeafCoat).rotation.z = -.13;

  const pumpkin = landmark(front.surface(pumpkinAt.x, pumpkinAt.y, -.024), ['pumpkin', 'pumpkinStem']);
  const pumpkinCoat = material('pumpkin', { roughness: .6 });
  for (let rib = 0; rib < 7; rib++) {
    const angle = rib * TAU / 7;
    oval(pumpkin, 'pumpkin', [Math.cos(angle) * .071, .09, Math.sin(angle) * .071], [.059, .102, .059], pumpkinCoat);
  }
  oval(pumpkin, 'pumpkin', [0, .082, 0], [.084, .108, .084], pumpkinCoat);
  const pumpkinStem = piece(pumpkin, 'pumpkinStem', new THREE.CylinderGeometry(.021, .036, .075, 12), [0, .19, 0], material('pumpkinStem'));
  pumpkinStem.rotation.z = -.18;

  const cactus = landmark(front.surface(cactusAt.x, cactusAt.y, -.015), ['cactus', 'pot']);
  const cactusCoat = material('cactus', { roughness: .9 });
  const potCoat = material('pot');
  piece(cactus, 'pot', new THREE.CylinderGeometry(.105, .078, .13, 18, 1, true), [0, .071, 0], potCoat);
  piece(cactus, 'pot', new THREE.CylinderGeometry(.11, .11, .022, 18), [0, .012, 0], potCoat);
  oval(cactus, 'pot', [0, .14, 0], [.114, .018, .114], material('pot'));
  piece(cactus, 'cactus', new THREE.CylinderGeometry(.047, .061, .32, 18), [0, .292, 0], cactusCoat);
  oval(cactus, 'cactus', [0, .453, 0], [.047, .05, .047], cactusCoat);
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(.05 * side, .29, 0);
    arm.rotation.z = -.45 * side;
    cactus.add(arm);
    piece(arm, 'cactus', new THREE.CylinderGeometry(.028, .036, .12, 12), [0, .018, 0], cactusCoat);
    piece(arm, 'cactus', new THREE.CylinderGeometry(.027, .034, .09, 12), [.013 * side, .085, 0], cactusCoat);
    oval(arm, 'cactus', [.013 * side, .13, 0], [.028, .028, .029], cactusCoat);
  }

  const flower = landmark(front.surface(flowerAt.x, flowerAt.y, -.012), ['flower', 'flowerCenter']);
  const flowerCoat = material('flower');
  const flowerCenterCoat = material('flowerCenter');
  const flowerStemCoat = material('appleLeaf');
  piece(flower, null, new THREE.CylinderGeometry(.012, .019, .34, 10), [0, .17, 0], flowerStemCoat);
  for (let petal = 0; petal < 8; petal++) {
    const angle = petal * TAU / 8;
    const petalShape = oval(flower, 'flower', [Math.cos(angle) * .078, .366, Math.sin(angle) * .078], [.052, .03, .038], flowerCoat);
    petalShape.rotation.y = -angle;
  }
  oval(flower, 'flowerCenter', [0, .385, 0], [.052, .039, .052], flowerCenterCoat);

  const fishDirection = bayDirection(0, .68).normalize();
  const fishPosition = fishDirection.clone().multiplyScalar(radius + .018);
  const fish = landmark(fishPosition, ['fish', 'fishFin']);
  fish.scale.setScalar(1.12);
  const fishCoat = material('fish', { roughness: .48 });
  const finCoat = material('fishFin');
  oval(fish, 'fish', [-.012, .014, 0], [.178, .083, .087], fishCoat);
  piece(fish, 'fishFin', prism([[-.142, .014], [-.242, .099], [-.232, -.068]], .034, .008), [-.01, .014, 0], finCoat);
  piece(fish, 'fishFin', prism([[-.038, .022], [.045, .095], [.066, .018]], .022, .006), [-.014, .023, .012], finCoat);
  oval(fish, null, [.101, .034, .075], [.013, .013, .01], detail);
  const fishAnchor = fishPosition.clone().addScaledVector(bayEast, .09);
  anchors.set('fish', fishAnchor);
  anchors.set('fishFin', fishAnchor);

  const cloudCoat = material('cloud', { roughness: 1, emissive: '#91baff', emissiveIntensity: .16 });
  const puffSizes = [[-.31, .02, 0, .35, .185, .21], [.02, .10, -.01, .36, .26, .25], [.33, .024, .02, .32, .164, .19], [.13, -.065, .105, .39, .16, .23]];
  const biggerScale = .82;
  for (const [x, y, z, scale] of [[-2.52, 1.50, -.37, biggerScale], [2.66, .70, -.52, .80], [-2.62, -.91, -.43, .62], [2.52, -1.41, -.73, .53]]) {
    const cluster = new THREE.Group();
    cluster.position.set(x, y, z);
    cluster.scale.setScalar(scale);
    cloudGroups.push({ cluster, x, y, phase: cloudGroups.length * 1.7, drift: .035 + (cloudGroups.length % 2) * .015 });
    scene.add(cluster);
    for (const [px, py, pz, sx, sy, sz] of puffSizes) {
      const puff = mesh(cluster, 'cloud', orb, cloudCoat);
      puff.position.set(px, py, pz);
      puff.scale.set(sx, sy, sz);
    }
  }
  const sun = mesh(scene, 'sun', orb, material('sun', { roughness: .82, emissive: '#e8a642', emissiveIntensity: .07 }));
  sun.position.set(2.42, 1.98, -.9);
  sun.scale.setScalar(.43);
  for (let i = 0; i < 12; i++) {
    const angle = i * TAU / 12;
    oval(sun, 'sun', [1.34 * Math.sin(angle), 1.34 * Math.cos(angle), 0], [.085, i % 2 ? .18 : .25, .08], sun.material).rotation.z = -angle;
  }
  anchors.set('sun', sun.position.clone());
  const sunHome = sun.position.clone();
  Object.keys(rainbowBands).forEach((word, band) => {
    const id = `rainbow-${word}`;
    mesh(scene, id, arcGeometry(band), material(id, { vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  });

  // A colour's key controls the region tint; its swatch is used for freely chosen colours.
  function paintRegions(colors, words) {
    for (const [id, coats] of materials) {
      const color = words[colors.get(id)];
      if (paintStates.get(id) === color) continue;
      paintStates.set(id, color);
      for (const coat of coats) {
        const hex = color ? (color.key === regions[id].word ? regions[id].tint : color.color) : coat.userData.gray;
        coat.color.set(hex);
      }
    }
  }

  function animate(now) {
    const time = now * .00045;
    for (const { cluster, x, y, phase, drift } of cloudGroups) {
      cluster.position.x = x + Math.sin(time + phase) * drift;
      cluster.position.y = y + Math.cos(time * .78 + phase) * drift * .45;
    }
    sun.position.y = sunHome.y + Math.sin(time * .72 + 1.4) * .035;
    sun.rotation.z = Math.sin(time * .55) * .045;
  }

  return { planet, school, pickables, anchors, paintRegions, animate };
}
