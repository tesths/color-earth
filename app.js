import * as THREE from 'three';
import { createWorld, rainbowBands, regions } from './world.js';
import { createPaintEffects } from './paint-effects.js';

import { words, STUDENT_COUNT } from './shared/catalog.js';
import { connectStudent } from './client/student-sync.js';

const byId = id => document.getElementById(id);
const viewport = byId('viewport');
const wordLabel = byId('word');
const status = byId('status');
const palette = byId('colors');
const rainbowButton = byId('rainbow');
const exampleButton = byId('example');
const regionSelect = byId('find-region');
const paintFound = byId('paint-found');
const wordCard = byId('word-card');
const painted = new Map();
const history = [];
const groups = new URLSearchParams(location.search).getAll('student');
const studentId = groups.length === 1 && /^[1-9]\d*$/.test(groups[0]) && Number(groups[0]) <= STUDENT_COUNT ? Number(groups[0]) : null;
if (studentId) byId('student-id').textContent = `第 ${studentId} 组`;
const saveState = byId('save-state');
let refreshWorldColors = () => {};
const saveSnapshot = connectStudent(studentId, painted, saveState, () => {
  history.length = 0;
  refreshWorldColors();
});
const exampleColors = new Map(Object.entries(regions).map(([id, region]) => [id, region.word]));
let selected;
let mode = 'free';
let example = false;
let focusedRegion = '';
let savedView;
const defaultTitle = 'Pick a colour';
const idleStatus = '选一张色卡，再点地球上的物体上色';

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
} catch {
  byId('renderer-error').hidden = false;
}

if (renderer) start(renderer);


function start(renderer) {
  renderer.setClearColor('#d1e7e9', 0);
  const compact = matchMedia('(pointer: coarse), (any-pointer: coarse)').matches;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.11;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '拖动旋转的 3D 地球。也可用方向键转动，选定物体后按 Enter 上色。');
  canvas.setAttribute('tabindex', '0');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, .1, 30);
  camera.position.set(0, .31, 9);
  camera.lookAt(0, .31, 0);
  camera.updateMatrixWorld();

  const fill = new THREE.HemisphereLight('#fffbf5', '#8fafc0', 2.0);
  const key = new THREE.DirectionalLight('#fff1cf', 3.5);
  key.position.set(-3.3, 5.4, 6.3);
  key.castShadow = true;
  key.shadow.intensity = .72;
  const shadowSize = compact ? 512 : 1024;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, { left: -3.25, right: 3.25, top: 3.25, bottom: -3.25, near: 4, far: 14 });
  key.shadow.normalBias = .018;
  key.shadow.bias = -.00008;
  const rim = new THREE.DirectionalLight('#bfe9ff', 1.2);
  rim.position.set(4, 1.8, -4);
  scene.add(fill, key, rim);
  const { planet, pickables, anchors, paintRegions, animate: animateWorld } = createWorld(scene, compact);
  const cameraHome = camera.position.clone();
  const cameraGoal = cameraHome.clone();
  canvas.dataset.ready = 'true';

  // The sky is an overlay sibling. Canvas must render above it but below scene controls.
  viewport.querySelector('.sky').after(canvas);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const hits = [];
  const instanceMatrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const view = { yaw: 0, pitch: 0 };
  const target = { yaw: 0, pitch: 0 };
  const turn = { fromYaw: 0, fromPitch: 0, start: 0, duration: 0 };
  let frameId = 0;
  let sceneVisible = true;
  let gesture;
  let sceneWidth = 0;
  let sceneHeight = 0;
  let lastHover = -Infinity;
  let transitionTimer;
  let pendingPaint;
  const cameraMotion = {
    start: 0,
    duration: 0,
    fromPosition: cameraHome.clone(),
    fromZoom: 1,
    toZoom: 1,
  };
  const paintEffects = createPaintEffects(scene, reducedMotion, compact);

  function invalidate() {
    if (!frameId && sceneVisible && !document.hidden) frameId = requestAnimationFrame(render);
  }
  function render(now) {
    frameId = 0;
    if (document.hidden || !sceneVisible) return;
    const turnProgress = turn.duration && !reducedMotion.matches
      ? THREE.MathUtils.clamp((now - turn.start) / turn.duration, 0, 1) : 1;
    const remaining = 1 - turnProgress;
    // A brief recoil follows the turn. Dragging follows the finger directly.
    const turnEase = 1 - remaining ** 3 * Math.cos(turnProgress * Math.PI * 1.12);
    const yaw = turnProgress === 1 ? target.yaw : THREE.MathUtils.lerp(turn.fromYaw, target.yaw, turnEase);
    const pitch = turnProgress === 1 ? target.pitch : THREE.MathUtils.lerp(turn.fromPitch, target.pitch, 1 - remaining ** 3);
    if (view.yaw !== yaw || view.pitch !== pitch) {
      view.yaw = yaw;
      view.pitch = pitch;
      planet.rotation.set(pitch, yaw, 0, 'XYZ');
      renderer.shadowMap.needsUpdate = true;
    }
    if (turnProgress === 1) turn.duration = 0;

    if (cameraMotion.duration) {
      const progress = reducedMotion.matches ? 1
        : THREE.MathUtils.clamp((now - cameraMotion.start) / cameraMotion.duration, 0, 1);
      const ease = 1 - (1 - progress) ** 3;
      camera.position.lerpVectors(cameraMotion.fromPosition, cameraGoal, ease);
      camera.zoom = THREE.MathUtils.lerp(cameraMotion.fromZoom, cameraMotion.toZoom, ease);
      camera.updateProjectionMatrix();
      if (progress === 1) cameraMotion.duration = 0;
    }

    if (!reducedMotion.matches) animateWorld(now);
    const effectActive = paintEffects.update(now);
    renderer.render(scene, camera);
    if (turn.duration || cameraMotion.duration || effectActive || !reducedMotion.matches) invalidate();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) finishPaint();
    else invalidate();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      sceneVisible = entry.isIntersecting;
      if (sceneVisible) invalidate();
      else finishPaint();
    }).observe(viewport);
  }

  function resize() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!height || !width || (width === sceneWidth && height === sceneHeight)) return;
    sceneWidth = width;
    sceneHeight = height;
    const ratio = width / height;
    const halfHeight = Math.max(2.77, 3.08 / ratio);
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.right = halfHeight * ratio;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.35 : 1.65,
      compact ? Math.sqrt(1080000 / (width * height)) : Infinity);
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    invalidate();
  }
  new ResizeObserver(resize).observe(viewport);
  resize();

  function refresh() {
    paintRegions(example ? exampleColors : painted, words);
    paintFound.hidden = !focusedRegion || example;
    exampleButton.setAttribute('aria-pressed', String(example));
    byId('example-label').textContent = example ? '返回涂色' : '看彩色示例';
    byId('undo').disabled = !history.length;
    byId('reset').disabled = !painted.size && !example;
    invalidate();
  }
  refreshWorldColors = () => {
    pendingPaint = undefined;
    cancelTransition();
    stopExample();
    refresh();
  };
  function stopExample(restore = true) {
    example = false;
    if (restore && savedView) face(savedView.yaw, savedView.pitch);
    savedView = undefined;
  }
  function show(message) {
    wordLabel.textContent = selected?.key ?? defaultTitle;
    status.textContent = message ?? (mode === 'rainbow'
      ? selected ? `${selected.label} · 点击彩虹色带上色` : '选一张色卡，再点一道彩虹'
      : selected ? `${selected.label} · 点击地球上的物体上色` : idleStatus);
    wordCard.style.setProperty('--word-color', selected?.color ?? '#c9dcb6');
  }
  function apply(ids, word) {
    const changes = new Map();
    for (const id of ids) {
      if (painted.get(id) === word.key) continue;
      changes.set(id, painted.get(id));
      painted.set(id, word.key);
    }
    if (changes.size) history.push(changes);
    refresh();
    if (changes.size) saveSnapshot();
  }
  function showColorPreview(word) {
    paintEffects.showPreview(word, new THREE.Vector3(.12, planet.position.y + 2.54, 1.45), performance.now());
    invalidate();
  }
  function finishPaint() {
    const paint = pendingPaint;
    pendingPaint = undefined;
    paint?.();
  }
  function moveCamera(position, zoom, duration) {
    cameraMotion.fromPosition.copy(camera.position);
    cameraMotion.fromZoom = camera.zoom;
    cameraMotion.toZoom = zoom;
    cameraMotion.start = performance.now();
    cameraMotion.duration = duration;
    cameraGoal.copy(position);
    invalidate();
  }
  function cancelTransition(keepPreview = false) {
    finishPaint();
    clearTimeout(transitionTimer);
    paintEffects.clear(keepPreview);
    if (cameraMotion.toZoom !== 1) moveCamera(cameraHome, 1, 235);
  }
  function cameraShot(point) {
    clearTimeout(transitionTimer);
    if (reducedMotion.matches) {
      if (cameraMotion.toZoom !== 1) moveCamera(cameraHome, 1, 1);
      return;
    }
    const position = new THREE.Vector3(point.x * .6, THREE.MathUtils.lerp(cameraHome.y, point.y, .6), cameraHome.z);
    moveCamera(position, 1.14, 345);
    transitionTimer = setTimeout(() => moveCamera(cameraHome, 1, 380), 825);
  }
  function updatePalette() {
    for (const button of palette.children) {
      button.hidden = mode === 'rainbow' && !Object.hasOwn(rainbowBands, button.dataset.word);
      button.setAttribute('aria-pressed', String(button.dataset.word === selected?.key));
    }
  }
  function setMode(next) {
    if (mode === next && !example) return;
    cancelTransition();
    mode = next;
    stopExample();
    const rainbowMode = mode === 'rainbow';
    byId('free').setAttribute('aria-pressed', String(mode === 'free'));
    byId('guided').setAttribute('aria-pressed', String(mode === 'guided'));
    rainbowButton.setAttribute('aria-pressed', String(rainbowMode));
    byId('palette-title').textContent = rainbowMode ? 'Rainbow' : 'Paint box';
    byId('instructions').textContent = {
      free: '先选颜色，再点地球上的物体上色。',
      guided: '选好颜色后，点一个物体开始涂色。',
      rainbow: '先选颜色，再点彩虹色带上色。',
    }[mode];
    if (rainbowMode) {
      clearFocus();
      if (!Object.hasOwn(rainbowBands, selected?.key)) selected = undefined;
    }
    updatePalette();
    show();
    refresh();
  }
  function pickColor(word) {
    cancelTransition();
    const wasExample = example;
    stopExample();
    selected = word;
    updatePalette();
    if (wasExample) refresh();
    showColorPreview(word);
    show();
  }
  for (const word of Object.values(words)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'color-button';
    button.dataset.word = word.key;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = `<span class="swatch" aria-hidden="true"></span><strong lang="en">${word.key}</strong><small>${word.label}</small>`;
    button.style.setProperty('--swatch', word.color);
    const swatch = button.firstElementChild;
    let bounce;
    button.addEventListener('click', () => {
      pickColor(word);
      if (reducedMotion.matches || !swatch.animate) return;
      bounce?.cancel();
      bounce = swatch.animate([
        { transform: 'scale(.84, .72)' },
        { transform: 'translateY(-5px) scale(1.14, 1.2)', offset: .45 },
        { transform: 'scale(1.06, .93)', offset: .73 },
        { transform: 'none' },
      ], { duration: 360, easing: 'ease-out' });
    });
    palette.append(button);
  }
  for (const [id] of anchors) {
    regionSelect.add(new Option(regions[id].label, id));
  }

  function turnTo(yaw, pitch, duration) {
    turn.fromYaw = view.yaw;
    turn.fromPitch = view.pitch;
    turn.start = performance.now();
    turn.duration = duration;
    target.yaw = yaw;
    target.pitch = pitch;
    invalidate();
  }
  function face(yaw, pitch = 0) {
    const offset = Math.atan2(Math.sin(yaw - view.yaw), Math.cos(yaw - view.yaw));
    turnTo(view.yaw + offset, pitch, 380 + 55 * Math.abs(offset));
  }
  function clearFocus() {
    regionSelect.value = focusedRegion = '';
    paintFound.hidden = true;
  }
  function focus(id) {
    const point = anchors.get(id);
    if (!point || id === 'sun') return;
    const yaw = -Math.atan2(point.x, point.z);
    const pitch = Math.atan2(point.y, Math.hypot(point.x, point.z));
    face(yaw, THREE.MathUtils.clamp(pitch, -.58, .58));
  }
  function paintTarget(hit) {
    const id = typeof hit === 'string' ? hit : hit?.object.userData.region;
    if (example || !id) return;
    const band = id.startsWith('rainbow-') ? regions[id].word : undefined;
    if (!selected) {
      show(`找到${band ? rainbowBands[band].label : regions[id].label}了，先选个颜色`);
      return;
    }
    if (mode === 'rainbow' && !band) return;
    finishPaint();
    const paintedWord = selected;
    const anchored = typeof hit === 'string';
    const point = anchored ? anchors.get(id).clone() : hit.point.clone();
    if (anchored && id !== 'sun') planet.localToWorld(point);
    const normal = point.clone().sub(planet.position).normalize();
    if (hit?.normal) {
      let matrix = hit.object.matrixWorld;
      if (hit.instanceId !== undefined) {
        hit.object.getMatrixAt(hit.instanceId, instanceMatrix);
        matrix = instanceMatrix.premultiply(matrix);
      }
      normal.copy(hit.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(matrix));
    }
    // Preserve the landing spot while the paint is in flight.
    turn.duration = 0;
    Object.assign(target, view);
    const label = band ? rainbowBands[band].label : regions[id].label;
    show(`${label} · ${paintedWord.label}`);
    pendingPaint = () => {
      apply([id], paintedWord);
      show(`${label}涂好啦！`);
    };
    cameraShot(point);
    paintEffects.drop(paintedWord, point, normal, finishPaint, performance.now());
    if (!sceneVisible || document.hidden) finishPaint();
    invalidate();
  }
  function pick(x, y) {
    const box = canvas.getBoundingClientRect();
    pointer.set((x - box.left) / box.width * 2 - 1, 1 - (y - box.top) / box.height * 2);
    raycaster.setFromCamera(pointer, camera);
    hits.length = 0;
    return raycaster.intersectObjects(pickables, false, hits).find(hit => hit.object.visible);
  }

  byId('free').addEventListener('click', () => setMode('free'));
  byId('guided').addEventListener('click', () => setMode('guided'));
  rainbowButton.addEventListener('click', () => setMode(mode === 'rainbow' ? 'free' : 'rainbow'));
  byId('flip').addEventListener('click', () => {
    cancelTransition(true);
    clearFocus();
    turnTo(view.yaw + Math.PI, target.pitch, 560);
  });
  byId('home').addEventListener('click', () => {
    cancelTransition(true);
    clearFocus();
    face(0);
  });
  regionSelect.addEventListener('change', () => {
    const id = regionSelect.value;
    if (id && mode === 'rainbow') setMode('free');
    cancelTransition(true);
    regionSelect.value = focusedRegion = id;
    paintFound.hidden = !focusedRegion || example;
    if (!focusedRegion) return;
    focus(focusedRegion);
    show(`找到${regions[focusedRegion].label} · ${example ? '返回涂色后可上色' : '点「涂这里」上色'}`);
    canvas.focus({ preventScroll: true });
  });
  paintFound.addEventListener('click', () => paintTarget(focusedRegion));
  exampleButton.addEventListener('click', () => {
    cancelTransition();
    if (example) {
      stopExample();
      show();
    } else {
      savedView = { ...target };
      example = true;
      face(0);
      show('彩色示例 · 可以拖动查看背面');
    }
    refresh();
  });
  byId('undo').addEventListener('click', () => {
    cancelTransition();
    stopExample();
    const previous = history.pop();
    if (!previous) return;
    for (const [id, word] of previous) {
      if (word) painted.set(id, word);
      else painted.delete(id);
    }
    show('已撤销上一次涂色');
    refresh();
    saveSnapshot();
  });
  byId('reset').addEventListener('click', () => {
    cancelTransition();
    stopExample();
    if (painted.size) history.push(new Map(painted));
    painted.clear();
    show('已清空地球的颜色');
    refresh();
    saveSnapshot();
  });

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const { pointerId, clientX, clientY, timeStamp } = event;
    gesture = {
      pointerId, clientX, clientY, yaw: view.yaw, pitch: view.pitch, moved: false,
      sensitivity: 5.5 / Math.max(1, Math.min(sceneWidth, sceneHeight)),
      lastX: clientX, lastTime: timeStamp, speed: 0,
    };
    turn.duration = 0;
    Object.assign(target, view);
    canvas.setPointerCapture(pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== gesture?.pointerId) {
      if (event.pointerType === 'mouse' && !example && event.timeStamp - lastHover >= 45) {
        lastHover = event.timeStamp;
        const hit = pick(event.clientX, event.clientY);
        const id = hit?.object.userData.region;
        canvas.toggleAttribute('data-target', Boolean(id && (mode !== 'rainbow' || id.startsWith('rainbow-'))));
      }
      return;
    }
    const dx = event.clientX - gesture.clientX;
    const dy = event.clientY - gesture.clientY;
    if (!gesture.moved) {
      if (Math.hypot(dx, dy) < (event.pointerType === 'touch' ? 10 : 5)) return;
      gesture.moved = true;
      cancelTransition(true);
      canvas.classList.add('is-dragging');
      clearFocus();
    }
    const { sensitivity } = gesture;
    if (event.timeStamp > gesture.lastTime) {
      gesture.speed = (event.clientX - gesture.lastX) / (event.timeStamp - gesture.lastTime);
      gesture.lastTime = event.timeStamp;
      gesture.lastX = event.clientX;
    }
    target.yaw = gesture.yaw + dx * sensitivity;
    target.pitch = THREE.MathUtils.clamp(gesture.pitch + dy * sensitivity, -.70, .70);
    invalidate();
  });
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== gesture?.pointerId) return;
    if (!gesture.moved) {
      paintTarget(pick(event.clientX, event.clientY));
    } else if (!reducedMotion.matches && event.timeStamp - gesture.lastTime < 80) {
      const glide = THREE.MathUtils.clamp(gesture.speed * gesture.sensitivity * 52, -.33, .33);
      if (Math.abs(glide) > .025) turnTo(target.yaw + glide, target.pitch, 285);
    }
    gesture = undefined;
    canvas.classList.remove('is-dragging');
  });
  canvas.addEventListener('lostpointercapture', () => {
    gesture = undefined;
    canvas.classList.remove('is-dragging');
  });
  canvas.addEventListener('pointerleave', () => canvas.removeAttribute('data-target'));
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Enter' && focusedRegion) {
      event.preventDefault();
      paintTarget(focusedRegion);
      return;
    }
    const increments = { ArrowLeft: [-.28, 0], ArrowRight: [.28, 0], ArrowUp: [0, -.2], ArrowDown: [0, .2] };
    const offset = increments[event.key];
    if (!offset) return;
    event.preventDefault();
    cancelTransition(true);
    clearFocus();
    turnTo(target.yaw + offset[0], THREE.MathUtils.clamp(target.pitch + offset[1], -.7, .7), 295);
  });
  refresh();
}
