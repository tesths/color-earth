import { words as colors, STUDENT_COUNT } from './shared/catalog.js';
import { hostClassroom } from 'classroom-transport';
import * as THREE from 'three';
import { createWorld, regions } from './world.js';

const grid = document.getElementById('student-grid');
const canvas = document.getElementById('classroom-canvas');
const connection = document.getElementById('connection');
const combinedView = document.getElementById('combined-view');
let isCombined = false;
let preview = null;
const closePreview = document.getElementById('close-preview');
let mergeStartedAt = 0;
let mergeOrigins = [];
const mergeDuration = 3300;
const revealDuration = 1700;
const effects = document.createElement('canvas');
effects.setAttribute('aria-hidden', 'true');
canvas.before(effects);
effects.className = 'orbit-effects';
const pen = effects.getContext('2d');
const spectrum = ['#ff7188','#ffac55','#ffdf65','#93fa83','#42efca','#60deff','#77aaff','#b998ff','#fc98fa','#fff2b4'];
const { smoothstep, lerp } = THREE.MathUtils;

function orbit(origin, time, width, height) {
  const unit = Math.min(width, height);
  const enter = smoothstep(time, 0, 1100);
  const collapse = smoothstep(time, 2250, mergeDuration);
  const angle = origin.angle + 2.4 * smoothstep(time, 650, 3200) + 2.7 * collapse;
  const radius = (1 - collapse) * (1 + .09 * Math.sin(Math.PI * smoothstep(time, 1750, 2450)));
  return {
    x: lerp(origin.x, width / 2 + Math.cos(angle) * Math.min(width * .36, height * .51) * radius, enter),
    y: lerp(origin.y, height * (.48 - .06 * collapse) + Math.sin(angle) * Math.min(height * .32, width * .45) * radius, enter),
    size: lerp(origin.size, unit * (.078 + .135 * radius), enter),
  };
}

function drawOrbit(time, width, height) {
  if (effects.width !== width || effects.height !== height) {
    effects.width = width;
    effects.height = height;
  }
  pen.clearRect(0, 0, width, height);
  const since = time - mergeDuration;
  if (since >= revealDuration) return;
  const unit = Math.min(width, height);
  const centerX = width / 2;
  const centerY = height * (.48 - .06 * smoothstep(time, 2250, mergeDuration));
  pen.save();
  pen.globalAlpha = smoothstep(time, 0, 650) * (1 - smoothstep(since, 40, 1050));
  const sky = pen.createRadialGradient(centerX, centerY, 0, centerX, centerY, Math.hypot(width,height) * .56);
  sky.addColorStop(0, '#3366ac');
  sky.addColorStop(.55, '#16295e');
  sky.addColorStop(1, '#090f33');
  pen.fillStyle = sky;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = '#ffffffbd';
  for (let star = 1; star <= 190; star++) {
    const size = 1.3 + Math.sin(star + time / 360);
    pen.fillRect((star * .618034 % 1) * width, (star * star * .4137 % 1) * height, size, size);
  }
  pen.restore();
  pen.save();
  pen.lineCap = 'round';
  if (since < 0) mergeOrigins.forEach((origin, index) => {
    pen.strokeStyle = spectrum[index];
    let previous = orbit(origin, time, width, height);
    for (let step = 1; step <= 28; step++) {
      const point = orbit(origin, time - step * 16, width, height);
      const strength = 1 - step / 29;
      pen.globalAlpha = strength * smoothstep(time, 0, 500);
      pen.lineWidth = unit * .014 * strength;
      pen.beginPath();
      pen.moveTo(previous.x, previous.y);
      pen.lineTo(point.x, point.y);
      pen.stroke();
      previous = point;
    }
  });
  const burst = 1 - (1 - THREE.MathUtils.clamp(since / revealDuration, 0, 1)) ** 3;
  pen.translate(centerX, centerY);
  pen.globalAlpha = smoothstep(time, 1200, 3200) * (1 - burst);
  const radius = unit * (.12 + .2 * smoothstep(time, 2450, 3300) + burst);
  const glow = pen.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(.32, '#fff2acaa');
  glow.addColorStop(1, '#63dfff00');
  pen.fillStyle = glow;
  pen.fillRect(-radius, -radius, radius * 2, radius * 2);
  if (since >= 0) {
    pen.globalAlpha = 1 - smoothstep(since, 650, revealDuration);
    pen.strokeStyle = '#ffffffbc';
    pen.lineWidth = 3;
    pen.beginPath();
    pen.arc(0, 0, unit * burst * .78, 0, Math.PI * 2);
    pen.stroke();
    for (let spark = 0; spark < 152; spark++) {
      pen.rotate(2.4);
      const distance = burst * unit * (.4 + (spark * .371 % 1) * .55);
      pen.strokeStyle = spectrum[spark % spectrum.length];
      pen.lineWidth = 2 + spark % 4;
      pen.beginPath();
      pen.moveTo(distance, 0);
      pen.lineTo(distance + unit * (.012 + .14 * (1 - burst)), 0);
      pen.stroke();
    }
  }
  pen.restore();
}
let frame;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.11;
  renderer.setScissorTest(true);
  renderer.autoClear = false;
} catch {
  canvas.hidden = true;
}

const entries = Array.from({ length: STUDENT_COUNT }, (_, index) => {
  const id = index + 1;
  const card = document.createElement('button');
  card.type = 'button';
  card.disabled = !renderer;
  card.title = `放大第 ${id} 组作品`;
  card.addEventListener('click', () => showPreview(entries[id - 1]));
  card.className = 'student-card';
  card.innerHTML = `<div class="student-card-heading"><strong>第 ${id} 组</strong><span>等待作品</span></div><div class="student-window">${renderer ? '' : '<div class="earth-fallback" aria-hidden="true"></div>'}</div><div class="student-card-footer"><span>已涂区域</span><strong>0 / ${Object.keys(regions).length}</strong></div>`;
  grid.append(card);
  if (!renderer) return { id, card, world: null, colors: {} };
  const scene = new THREE.Scene();
  const hemisphere = new THREE.HemisphereLight('#fffbf5', '#8fafc0', 2.0);
  const key = new THREE.DirectionalLight('#fff1cf', 3.5);
  key.position.set(-3.3, 5.4, 6.3);
  const rim = new THREE.DirectionalLight('#bfe9ff', 1.2);
  rim.position.set(4, 1.8, -4);
  scene.add(hemisphere, key, rim);
  const world = createWorld(scene);
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, .1, 30);
  camera.position.set(0, .31, 9);
  camera.lookAt(0, .31, 0);
  return { id, card, scene, world, camera, colors: {} };
});

function showPreview(entry) {
  if (preview || isCombined) return;
  preview = entry;
  entry.card.classList.add('enlarged');
  document.body.classList.add('previewing');
  closePreview.hidden = false;
  closePreview.focus({ preventScroll: true });
  render();
}

function hidePreview() {
  if (!preview) return;
  const { card, world } = preview;
  preview = null;
  world.planet.rotation.set(0, 0, 0);
  card.classList.remove('enlarged');
  document.body.classList.remove('previewing');
  closePreview.hidden = true;
  card.focus({ preventScroll: true });
  render();
}

closePreview.addEventListener('click', hidePreview);
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') hidePreview();
});
let drag;
grid.addEventListener('pointerdown', event => {
  if (!preview || !event.isPrimary || event.button !== 0) return;
  const { x, y } = preview.world.planet.rotation;
  drag = { x, y, left: event.clientX, top: event.clientY };
  preview.card.setPointerCapture(event.pointerId);
});
grid.addEventListener('pointermove', event => {
  if (!preview || !drag || !preview.card.hasPointerCapture(event.pointerId)) return;
  const scale = Math.PI / Math.min(innerWidth, innerHeight);
  const pitch = THREE.MathUtils.clamp(drag.x + (event.clientY - drag.top) * scale, -1.5, 1.5);
  preview.world.planet.rotation.set(pitch, drag.y + (event.clientX - drag.left) * scale, 0);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(render);
});
grid.addEventListener('lostpointercapture', () => { drag = null; });

const finale = renderer ? entries[0].scene.clone(false) : null;
if (finale) for (const light of entries[0].scene.children.filter(child => child.isLight)) finale.add(light.clone());
const finalWorld = finale && createWorld(finale);
if (finalWorld) {
  const school = finalWorld.school;
  school.rotation.set(.24, Math.PI, 0);
  school.position.set(0, -.32, school.position.length() + .06);
  school.scale.setScalar(1.36);
}

const openGate = document.querySelector('#open-gate');
const gate = document.querySelector('#gate');
const photo = gate.querySelector('img');
const file = gate.querySelector('input');
openGate.onclick = () => {
  let saved;
  try { saved = localStorage.getItem('campusPhoto'); } catch {}
  if (!saved) {
    render();
    const crop = document.createElement('canvas');
    crop.width = 1080;
    crop.height = 720;
    const size = Math.min(innerHeight * .81, innerWidth * .84) * canvas.width / innerWidth;
    crop.getContext('2d').drawImage(canvas, canvas.width / 2 - size * .15, canvas.height * .42 - size * .1,
      size * .3, size * .2, 0, 0, 1080, 720);
    saved = crop.toDataURL();
  }
  photo.src = saved;
  gate.showModal();
};
gate.querySelector('button').onclick = () => file.click();
file.onchange = async () => {
  if (!file.files.length) return;
  try {
    const bitmap = await createImageBitmap(file.files[0]);
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const image = document.createElement('canvas');
    image.width = bitmap.width * scale;
    image.height = bitmap.height * scale;
    image.getContext('2d').drawImage(bitmap, 0, 0, image.width, image.height);
    bitmap.close();
    photo.src = image.toDataURL('image/jpeg', .9);
    localStorage.setItem('campusPhoto', photo.src);
  } catch { alert('照片无法保存，请选择较小的 JPG 或 PNG 图片。'); }
  file.value = '';
};

function render() {
  cancelAnimationFrame(frame);
  if (!renderer) return;
  if (isCombined) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (renderer.getSize(new THREE.Vector2()).equals(new THREE.Vector2(width, height)) === false) renderer.setSize(width, height, false);
    renderer.setScissor(0, 0, width, height);
    renderer.clear();
    const elapsed = performance.now() - mergeStartedAt;
    const centerY = height * .42;
    const targetSize = Math.min(width, height) * .078;
    drawOrbit(elapsed, width, height);
    if (elapsed < mergeDuration) {
      entries.forEach((entry, index) => {
        const { x, y, size } = orbit(mergeOrigins[index], elapsed, width, height);
        const left = x - size / 2;
        const bottom = height - y - size / 2;
        const halfHeight = 2.8;
        entry.camera.left = -halfHeight;
        entry.camera.right = halfHeight;
        entry.camera.top = halfHeight;
        entry.camera.bottom = -halfHeight;
        entry.camera.updateProjectionMatrix();
        renderer.setViewport(left, bottom, size, size);
        renderer.setScissor(left, bottom, size, size);
        renderer.clearDepth();
        renderer.render(entry.scene, entry.camera);
      });
      frame = requestAnimationFrame(render);
      return;
    }
    const entry = entries[0];
    const revealProgress = THREE.MathUtils.clamp((elapsed - mergeDuration) / revealDuration, 0, 1);
    const easedReveal = 1 - (1 - revealProgress) ** 5 + .08 * Math.sin(Math.PI * revealProgress) ** 2;
    finalWorld.planet.rotation.y = -1.4 * (1 - revealProgress) ** 4;
    const size = THREE.MathUtils.lerp(targetSize, Math.min(height * .81, width * .84), easedReveal);
    const halfHeight = 2.8 * height / size;
    entry.camera.left = -halfHeight * width / height;
    entry.camera.right = halfHeight * width / height;
    entry.camera.top = 2 * halfHeight * centerY / height;
    entry.camera.bottom = entry.camera.top - 2 * halfHeight;
    entry.camera.updateProjectionMatrix();
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
    renderer.render(finale, entry.camera);
    openGate.hidden = revealProgress < 1;
    openGate.style.width = `${size * .26}px`;
    openGate.style.height = `${size * .16}px`;
    if (revealProgress < 1) frame = requestAnimationFrame(render);
    return;
  }
  const bounds = canvas.getBoundingClientRect();
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== bounds.width || size.y !== bounds.height) renderer.setSize(bounds.width, bounds.height, false);
  renderer.setScissor(0, 0, bounds.width, bounds.height);
  renderer.clear();
  (preview ? [preview] : entries).forEach(entry => {
    const tile = entry.card.querySelector('.student-window').getBoundingClientRect();
    // Three.js converts CSS pixels to drawing-buffer pixels for both calls.
    const left = tile.left - bounds.left;
    const bottom = bounds.bottom - tile.bottom;
    const { width, height } = tile;
    if (!width || !height) return;
    const aspect = width / height;
    const halfHeight = Math.max(2.8, 3.3 / aspect);
    const halfWidth = halfHeight * aspect;
    entry.camera.left = -halfWidth;
    entry.camera.right = halfWidth;
    entry.camera.top = halfHeight;
    entry.camera.bottom = -halfHeight;
    entry.camera.updateProjectionMatrix();
    renderer.setViewport(left, bottom, width, height);
    renderer.setScissor(left, bottom, width, height);
    renderer.render(entry.scene, entry.camera);
  });
}

function applyState(state) {
  for (const entry of entries) {
    const student = state.students.find(row => row.id === entry.id);
    if (!student) continue;
    entry.colors = student.colors;
    entry.world?.paintRegions(new Map(Object.entries(student.colors)), colors);
    const count = Object.keys(student.colors).length;
    entry.card.querySelector('.student-card-heading span').textContent = count ? '作品已更新' : '等待作品';
    entry.card.querySelector('.student-card-footer strong').textContent = `${count} / ${Object.keys(regions).length}`;
    entry.card.classList.toggle('has-work', count > 0);
  }
  if (isCombined) paintCombinedWorld();
  connection.classList.remove('is-offline');
  connection.innerHTML = '<i></i>实时同步中';
  render();
}

const scenery = new Set(['ocean', 'land', 'sand', 'river', 'pond', 'mountain', 'snow', 'trees', 'trunks', 'cloud', 'sun', 'schoolRoof', 'schoolWalls']);

function paintCombinedWorld() {
  const combined = {};
  for (const region of Object.keys(regions)) {
    const votes = entries.map(entry => entry.colors[region]).filter(Boolean);
    if (!votes.length || scenery.has(region) || region.startsWith('rainbow-')) {
      combined[region] = regions[region].word;
      continue;
    }
    const counts = new Map();
    for (const color of votes) counts.set(color, (counts.get(color) ?? 0) + 1);
    combined[region] = [...counts].sort((a, b) => b[1] - a[1])[0][0];
  }
  finalWorld?.paintRegions(new Map(Object.entries(combined)), colors);
}

new ResizeObserver(render).observe(grid);
window.addEventListener('resize', render);
const clearClassroom = hostClassroom(applyState, reason => {
  connection.classList.add('is-offline');
  connection.innerHTML = reason === 'unavailable-id'
    ? '<i></i>已有教师大屏在线，请关闭其他教师端后重试'
    : '<i></i>连接中断，正在重试';
});
document.getElementById('clear-class').addEventListener('click', async () => {
  if (!window.confirm(`确定清空全班 ${STUDENT_COUNT} 个小组的作品吗？`)) return;
  const button = document.getElementById('clear-class');
  button.disabled = true;
  try {
    await clearClassroom();
  } catch {
    connection.classList.add('is-offline');
    connection.innerHTML = '<i></i>清空失败，请重试';
  } finally {
    button.disabled = false;
  }
});

document.getElementById('combine-class').addEventListener('click', () => {
  mergeOrigins = entries.map(entry => {
    const bounds = entry.card.querySelector('.student-window').getBoundingClientRect();
    return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2, size: Math.min(bounds.width * 2.8 / 3.3, bounds.height) };
  });
  isCombined = true;
  openGate.hidden = true;
  const bearing = point => Math.atan2(point.y - innerHeight / 2, point.x - innerWidth / 2);
  [...mergeOrigins].sort((first, second) => bearing(first) - bearing(second)).forEach((origin, index) => {
    origin.angle = Math.PI * ((index + .5) / 5 - 1);
  });
  mergeStartedAt = performance.now();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) mergeStartedAt -= mergeDuration + revealDuration;
  paintCombinedWorld();
  document.body.classList.add('is-combined');
  combinedView.setAttribute('aria-hidden', 'false');
  render();
});

document.getElementById('return-class').addEventListener('click', () => {
  isCombined = false;
  document.body.classList.remove('is-combined');
  combinedView.setAttribute('aria-hidden', 'true');
  render();
});
