import * as THREE from 'three';

const ballRadius = .18;
const previewScale = 1.55;
const fallTime = 440;
const reboundTime = 220;
const { clamp, lerp, randFloat, smoothstep } = THREE.MathUtils;

export function createPaintEffects(scene, reducedMotion, compact = false) {
  const paintMaterial = new THREE.MeshStandardMaterial({ color: '#e9564f', roughness: .24 });
  const colorBall = new THREE.Mesh(new THREE.SphereGeometry(ballRadius, 24, 16), paintMaterial);
  colorBall.visible = false;

  const dropCount = compact ? 12 : 18;
  const droplets = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), paintMaterial, dropCount);
  droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  droplets.frustumCulled = false;
  droplets.visible = false;
  const spray = Array.from({ length: dropCount }, () => ({
    direction: new THREE.Vector3(), radius: 0, distance: 0, height: 0, flightTime: 0,
  }));

  const splashCrown = new THREE.Mesh(
    createSplashGeometry(compact ? 32 : 48),
    new THREE.MeshStandardMaterial({
      roughness: .28,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }),
  );
  splashCrown.visible = false;
  scene.add(colorBall, droplets, splashCrown);

  const up = new THREE.Vector3(0, 1, 0);
  const dropPosition = new THREE.Vector3();
  const dropRotation = new THREE.Quaternion();
  const dropScale = new THREE.Vector3();
  const dropMatrix = new THREE.Matrix4();
  const scratch = new THREE.Vector3();
  let preview;
  let impact;
  let burst;

  function clearBurst() {
    burst = undefined;
    splashCrown.visible = false;
    droplets.visible = false;
  }

  function clear(keepPreview = false) {
    if (keepPreview && colorBall.visible && !impact) return;
    preview = undefined;
    impact = undefined;
    clearBurst();
    colorBall.visible = false;
  }

  function showPreview(word, target, now) {
    clear();
    colorBall.position.copy(target);
    colorBall.quaternion.identity();
    paintMaterial.color.set(word.color);
    colorBall.scale.setScalar(previewScale);
    colorBall.visible = true;
    if (reducedMotion.matches) return;

    preview = { target, start: now };
    updatePreview(now);
  }

  function drop(word, point, normal, onLand, now) {
    const from = colorBall.visible ? colorBall.position.clone() : point.clone().addScaledVector(up, .9);
    const fromScale = colorBall.visible ? colorBall.scale.clone() : new THREE.Vector3().setScalar(previewScale);
    const surfaceNormal = normal.clone().normalize();
    const orientation = new THREE.Quaternion().setFromUnitVectors(up, surfaceNormal);
    clear();
    paintMaterial.color.set(word.color);

    if (reducedMotion.matches) {
      startBurst(point, surfaceNormal, orientation, now, true);
      onLand();
      return;
    }

    colorBall.position.copy(from);
    colorBall.scale.copy(fromScale);
    colorBall.quaternion.identity();
    colorBall.visible = true;
    impact = { from, fromScale, point, normal: surfaceNormal, orientation, start: now, onLand, landed: false };
  }

  function startBurst(point, normal, orientation, now, still = false) {
    const duration = still ? .16 : .62;
    burst = { start: now, duration, point, normal, orientation, still };
    splashCrown.position.copy(point).addScaledVector(normal, .03);
    splashCrown.quaternion.copy(orientation);
    splashCrown.material.color.copy(paintMaterial.color);
    splashCrown.visible = true;
    if (still) return;

    for (let index = 0; index < spray.length; index++) {
      const drop = spray[index];
      const angle = index * Math.PI * 2 / spray.length + randFloat(-.15, .15);
      drop.direction.set(Math.cos(angle), 0, Math.sin(angle)).applyQuaternion(orientation);
      drop.radius = lerp(.026, .074, Math.random() ** 1.5);
      drop.distance = randFloat(.26, .78);
      drop.flightTime = randFloat(.23, .44);
      drop.height = 7.5 * drop.flightTime ** 2 / 8;
    }
  }

  function updatePreview(now) {
    if (!preview) return false;
    const progress = clamp((now - preview.start) / 420, 0, 1);
    if (progress === 1) {
      colorBall.position.copy(preview.target);
      colorBall.scale.setScalar(previewScale);
      preview = undefined;
      return false;
    }

    const spring = Math.cos(progress * 12) * Math.exp(-progress * 6);
    const stretch = Math.sin(progress * 12) * (1 - progress) ** 2 * .34;
    const size = previewScale * (1 - .32 * spring);
    colorBall.position.copy(preview.target).addScaledVector(up, .38 * spring);
    colorBall.scale.set(size * (1 - stretch * .5), size * (1 + stretch), size * (1 - stretch * .5));
    return true;
  }

  function updateImpact(now) {
    if (!impact) return false;
    const animation = impact;
    const { from, fromScale, point, normal, orientation, start, onLand } = animation;
    const elapsed = now - start;
    if (elapsed < fallTime) {
      const progress = clamp(elapsed / fallTime, 0, 1);
      const contact = smoothstep(progress, .83, 1);
      const stretch = Math.sin(progress * Math.PI) * .30;
      const width = lerp(fromScale.x, previewScale * (1 - stretch * .5), progress) * (1 + contact * .4);
      const height = lerp(fromScale.y, previewScale * (1 + stretch), progress) * (1 - contact * .55);
      colorBall.scale.set(width, height, width);
      colorBall.position.lerpVectors(from, point, progress ** 1.45);
      colorBall.position.y += Math.sin(progress * Math.PI) * .32;
      const surfaceGap = scratch.copy(colorBall.position).sub(point).dot(normal);
      colorBall.position.addScaledVector(normal, Math.max(0, height * ballRadius - surfaceGap) * contact);
      colorBall.quaternion.identity().slerp(orientation, smoothstep(progress, .58, .91));
      return true;
    }

    if (!animation.landed) {
      animation.landed = true;
      startBurst(point, normal, orientation, start + fallTime);
      onLand();
      if (impact !== animation) return false;
    }

    const progress = (elapsed - fallTime) / reboundTime;
    if (progress >= 1) {
      impact = undefined;
      colorBall.visible = false;
      return false;
    }

    const hop = Math.sin(progress * Math.PI) * (1 - progress);
    const size = previewScale * (1 - progress) ** .72;
    const width = size * lerp(1.4, .72, smoothstep(progress, 0, .45));
    const height = size * (.45 + hop * 1.65);
    colorBall.scale.set(width, height, width);
    colorBall.position.copy(point).addScaledVector(normal, height * ballRadius + hop * .43);
    colorBall.quaternion.copy(orientation);
    return true;
  }

  function updateBurst(now) {
    if (!burst) return false;
    const { start, point, normal, orientation, duration, still } = burst;
    const elapsed = Math.max(0, (now - start) / 1000);
    const progress = elapsed / duration;
    if (progress >= 1) {
      clearBurst();
      return false;
    }

    const spread = 1 - (1 - progress) ** 3;
    const crownSize = still ? .26 : .11 + spread * .47;
    splashCrown.scale.set(crownSize, still ? .02 : .03 + Math.sin(Math.PI * spread) * .18, crownSize);
    splashCrown.material.opacity = .86 * (1 - progress) ** 1.25;
    if (still) return true;

    let visibleDrops = 0;
    for (const { direction, radius, distance, flightTime, height } of spray) {
      const flight = elapsed / flightTime;
      const airborne = flight < 1;
      const settle = clamp((flight - 1) * 2.6, 0, 1);
      const size = radius * (1 - settle);
      if (size <= 0) continue;

      const travel = Math.min(flight, 1) + settle * .09;
      const lift = airborne ? 4 * height * flight * (1 - flight) : Math.sin(settle * Math.PI) * height * .24;
      dropPosition.copy(point).addScaledVector(direction, .08 + distance * travel)
        .addScaledVector(normal, lift + size * (airborne ? .9 : .32) + .012);
      if (airborne) {
        scratch.copy(direction).multiplyScalar(distance).addScaledVector(normal, 4 * height * (1 - 2 * flight)).normalize();
        dropRotation.setFromUnitVectors(up, scratch);
        dropScale.set(size * .72, size * 1.6, size * .72);
      } else {
        dropRotation.copy(orientation);
        dropScale.set(size * 1.5, size * .35, size * 1.5);
      }
      dropMatrix.compose(dropPosition, dropRotation, dropScale);
      droplets.setMatrixAt(visibleDrops++, dropMatrix);
    }
    droplets.count = visibleDrops;
    droplets.visible = visibleDrops > 0;
    if (visibleDrops) droplets.instanceMatrix.needsUpdate = true;
    return true;
  }

  function update(now) {
    const previewActive = updatePreview(now);
    const impactActive = updateImpact(now);
    const burstActive = updateBurst(now);
    return previewActive || impactActive || burstActive;
  }

  return { clear, drop, showPreview, update };
}

function createSplashGeometry(segments) {
  const vertices = [];
  const indices = [];

  for (let index = 0; index < segments; index++) {
    const angle = index / segments * Math.PI * 2;
    const crest = .5 + .5 * Math.sin(7 * angle + .45 * Math.sin(4 * angle));
    const rim = .83 + crest * .15 + .06 * Math.sin(5 * angle);
    const profile = [[.22, 0], [.59, .11], [rim, .16 + crest ** 3 * .83], [rim + .065, .03]];
    const x = Math.cos(angle);
    const z = Math.sin(angle);

    for (const [radius, height] of profile) {
      vertices.push(radius * x, height, radius * z);
    }

    const current = index * profile.length;
    const next = ((index + 1) % segments) * profile.length;
    for (let row = 0; row < profile.length - 1; row++) {
      indices.push(current + row, next + row, current + row + 1,
        next + row, next + row + 1, current + row + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
