// Three.js Photorealistic Skin-Matched Liquid Layer Mesh, Sloshing Physics, Symbols & Micro-Bubbles

import * as THREE from 'three';

export const COLORBLIND_SYMBOLS = [
  '●', '▲', '■', '◆', '★', '✚', '♥', '⬟',
  '✦', '▼', '◎', '✕', '☀', '☾', '♪', '⚡'
];

const LIQUID_PROFILES = {
  classic: {
    baseY: 0.22,
    totalHeight: 2.40,
    radialSegments: 32,
    radii: [0.455, 0.455, 0.455, 0.455, 0.455]
  },
  flask: {
    baseY: 0.16,
    totalHeight: 2.28,
    radialSegments: 32,
    radii: [0.63, 0.64, 0.56, 0.48, 0.39]
  },
  potion: {
    baseY: 0.20,
    totalHeight: 2.16,
    radialSegments: 32,
    radii: [0.42, 0.65, 0.67, 0.60, 0.45]
  },
  decanter: {
    baseY: 0.20,
    totalHeight: 2.36,
    radialSegments: 8,
    radii: [0.48, 0.50, 0.49, 0.48, 0.46]
  }
};

function sampleProfileRadius(profileRadii, normT) {
  const clamped = Math.max(0, Math.min(1, normT));
  const scaled = clamped * (profileRadii.length - 1);
  const idx = Math.min(profileRadii.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  return THREE.MathUtils.lerp(profileRadii[idx], profileRadii[idx + 1], frac);
}

// Create a glowing canvas texture for the '?' mystery layer badge
function createMysteryBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 112);
  grad.addColorStop(0, 'rgba(254, 240, 138, 0.96)');
  grad.addColorStop(0.50, 'rgba(245, 158, 11, 0.92)');
  grad.addColorStop(0.78, 'rgba(180, 83, 9, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 72, 0, Math.PI * 2);
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.stroke();

  ctx.font = '900 118px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.5)';
  ctx.shadowBlur = 4;
  ctx.fillText('?', 128, 133);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const MYSTERY_TEXTURE = createMysteryBadgeTexture();
const SYMBOL_TEXTURE_CACHE = new Map();
const SHARED_BUBBLE_GEO = new THREE.SphereGeometry(0.024, 6, 6);
const DEFAULT_CLIP_PLANE = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);

function getSymbolTexture(colorId) {
  const idx = Math.abs(Number(colorId) || 0) % COLORBLIND_SYMBOLS.length;
  if (SYMBOL_TEXTURE_CACHE.has(idx)) {
    return SYMBOL_TEXTURE_CACHE.get(idx);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  // Subtle dark circular pill backing so symbol reads on bright pastels too
  ctx.beginPath();
  ctx.arc(80, 80, 56, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.stroke();

  ctx.font = '800 72px "Segoe UI Symbol", "Apple Symbols", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 6;
  ctx.fillText(COLORBLIND_SYMBOLS[idx], 80, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  SYMBOL_TEXTURE_CACHE.set(idx, tex);
  return tex;
}

function getSegmentVisual(seg) {
  if (seg.isMystery && !seg.isRevealed) {
    return {
      key: '__mystery__',
      colorId: -1,
      hex: '#475569',
      emissive: '#1e293b',
      emissiveIntensity: 0.16,
      isMystery: true
    };
  }
  return {
    key: String(seg.colorId ?? seg.hex),
    colorId: seg.colorId ?? 0,
    hex: seg.hex,
    emissive: seg.emissive || seg.hex,
    emissiveIntensity: 0.08,
    isMystery: false
  };
}

const _tmpNormal = new THREE.Vector3();
const _tmpPoint = new THREE.Vector3();

export class LiquidMesh {
  static colorblindMode = false;

  constructor(skin = 'classic', capacity = 4) {
    this.skin = LIQUID_PROFILES[skin] ? skin : 'classic';
    const profile = LIQUID_PROFILES[this.skin];

    this.group = new THREE.Group();
    this.maxCapacity = Math.max(4, capacity);
    this.baseY = profile.baseY;
    this.totalHeight = this.maxCapacity === 5 ? profile.totalHeight + 0.16 : profile.totalHeight;
    this.radialSegments = profile.radialSegments;
    this.radii = Array.from({ length: this.maxCapacity + 1 }, (_, idx) =>
      sampleProfileRadius(profile.radii, idx / this.maxCapacity)
    );
    this.layerHeight = this.totalHeight / this.maxCapacity;

    // Gravity-level world clipping plane shared by this bottle's layers & seams
    this.clipPlane = DEFAULT_CLIP_PLANE.clone();

    // Slosh spring physics state
    this.sloshAngle = 0;
    this.sloshVelocity = 0;
    this.currentFloatLevel = 0;
    this.topVisibleSlot = -1;
    this.colorblindEnabled = LiquidMesh.colorblindMode;

    this.layerMeshes = [];
    this.seamMeshes = [];
    this.mysteryBadges = [];
    this.symbolBadges = [];
    this.bubbles = [];
    this.bubbleMat = null;
    this.meniscusMesh = null;

    this.initMeshes();
    this.initBubbles();
  }

  getRadiusAtLevel(floatLevel) {
    const clamped = Math.max(0, Math.min(this.maxCapacity, floatLevel));
    const idx = Math.min(this.maxCapacity - 1, Math.floor(clamped));
    const frac = clamped - idx;
    return THREE.MathUtils.lerp(this.radii[idx], this.radii[idx + 1], frac);
  }

  getSurfaceY(floatLevel) {
    const clamped = Math.max(0, Math.min(this.maxCapacity, floatLevel));
    return this.baseY + clamped * this.layerHeight;
  }

  triggerSlosh(impulse = 0.22) {
    this.sloshVelocity = THREE.MathUtils.clamp(this.sloshVelocity + impulse * 5.0, -4.5, 4.5);
  }

  setColorblindMode(enabled) {
    this.colorblindEnabled = Boolean(enabled);
    for (let i = 0; i < this.maxCapacity; i++) {
      const badge = this.symbolBadges[i];
      if (!badge) continue;
      badge.visible = this.colorblindEnabled && badge.userData.hasData && this.currentFloatLevel > i + 0.35;
    }
  }

  initMeshes() {
    const capGeo = new THREE.CylinderGeometry(1, 1, 0.04, this.radialSegments);
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.12,
      emissive: 0xffffff,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.92
    });
    this.meniscusMesh = new THREE.Mesh(capGeo, capMat);
    this.meniscusMesh.visible = false;
    this.meniscusMesh.renderOrder = 2;
    this.group.add(this.meniscusMesh);

    for (let i = 0; i < this.maxCapacity; i++) {
      const rBottom = this.radii[i];
      const rTop = this.radii[i + 1];
      const geo = new THREE.CylinderGeometry(rTop, rBottom, this.layerHeight * 1.003, this.radialSegments);

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.04,
        emissive: 0x000000,
        emissiveIntensity: 0.08,
        clippingPlanes: [this.clipPlane],
        side: THREE.DoubleSide
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = this.baseY + (i + 0.5) * this.layerHeight;
      mesh.visible = false;
      mesh.renderOrder = 0;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.layerMeshes.push(mesh);

      // Mystery '?' badge (depthTest: true so back-row badges never bleed over front-row bottles)
      const spriteMat = new THREE.SpriteMaterial({
        map: MYSTERY_TEXTURE,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        opacity: 0.98
      });
      const badge = new THREE.Sprite(spriteMat);
      badge.scale.set(0.42, 0.42, 1);
      badge.position.y = mesh.position.y;
      badge.position.z = this.getRadiusAtLevel(i + 0.5) + 0.12;
      badge.visible = false;
      badge.renderOrder = 6;
      this.group.add(badge);
      this.mysteryBadges.push(badge);

      // Colorblind symbol badge
      const symMat = new THREE.SpriteMaterial({
        map: getSymbolTexture(0),
        transparent: true,
        depthTest: true,
        depthWrite: false,
        opacity: 0.95
      });
      const symBadge = new THREE.Sprite(symMat);
      const symSize = this.maxCapacity === 5 ? 0.30 : 0.34;
      symBadge.scale.set(symSize, symSize, 1);
      symBadge.position.y = mesh.position.y;
      symBadge.position.z = this.getRadiusAtLevel(i + 0.5) + 0.095;
      symBadge.visible = false;
      symBadge.renderOrder = 6;
      symBadge.userData.hasData = false;
      this.group.add(symBadge);
      this.symbolBadges.push(symBadge);
    }

    const seamMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      clippingPlanes: [this.clipPlane]
    });
    for (let i = 0; i < this.maxCapacity - 1; i++) {
      const seamRadius = this.radii[i + 1] * 0.995;
      const seamGeo = new THREE.TorusGeometry(seamRadius, 0.015, 8, this.radialSegments === 8 ? 8 : 32);
      const seam = new THREE.Mesh(seamGeo, seamMat);
      seam.rotation.x = Math.PI / 2;
      seam.position.y = this.baseY + (i + 1) * this.layerHeight;
      seam.visible = false;
      seam.renderOrder = 1;
      this.group.add(seam);
      this.seamMeshes.push(seam);
    }
  }

  initBubbles() {
    this.bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });

    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(SHARED_BUBBLE_GEO, this.bubbleMat);
      const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.6;
      const distFrac = 0.25 + Math.random() * 0.45;
      mesh.userData = {
        angle,
        distFrac,
        speed: 0.22 + Math.random() * 0.28,
        phase: Math.random()
      };
      const scale = 0.55 + Math.random() * 0.8;
      mesh.scale.setScalar(scale);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.bubbles.push(mesh);
    }
  }

  update(segments) {
    const count = segments ? segments.length : 0;
    this.setAnimatedLevel(segments || [], count, null);
  }

  setAnimatedLevel(baseSegments, floatLevel, incomingColor = null) {
    const level = Math.max(0, Math.min(this.maxCapacity, floatLevel));
    this.currentFloatLevel = level;
    const slotVisuals = [];
    let topSlot = -1;

    for (let i = 0; i < this.maxCapacity; i++) {
      const mesh = this.layerMeshes[i];
      const badge = this.mysteryBadges[i];
      const symBadge = this.symbolBadges[i];

      let visual = null;
      if (i < baseSegments.length) {
        visual = getSegmentVisual(baseSegments[i]);
      } else if (incomingColor) {
        visual = {
          key: String(incomingColor.colorId ?? incomingColor.hex),
          colorId: incomingColor.colorId ?? 0,
          hex: incomingColor.hex,
          emissive: incomingColor.emissive || incomingColor.hex,
          emissiveIntensity: 0.08,
          isMystery: false
        };
      }

      if (level > i + 0.001 && visual) {
        const frac = Math.min(1, level - i);
        mesh.visible = true;
        mesh.material.color.set(visual.hex);
        mesh.material.emissive.set(visual.emissive);
        mesh.material.emissiveIntensity = visual.emissiveIntensity;
        mesh.scale.set(1, Math.max(0.001, frac), 1);
        mesh.position.y = this.baseY + (i + frac * 0.5) * this.layerHeight;
        mesh.userData.baseFrac = frac;
        topSlot = i;

        const showMystery = visual.isMystery && frac > 0.35;
        badge.visible = showMystery;
        badge.position.y = this.baseY + (i + Math.min(0.5, frac * 0.5)) * this.layerHeight;
        badge.position.z = this.getRadiusAtLevel(i + 0.5) + 0.10;

        const hasSymbol = !visual.isMystery;
        symBadge.userData.hasData = hasSymbol;
        if (hasSymbol) {
          symBadge.material.map = getSymbolTexture(visual.colorId);
          symBadge.position.y = this.baseY + (i + Math.min(0.5, frac * 0.5)) * this.layerHeight;
          symBadge.position.z = this.getRadiusAtLevel(i + 0.5) + 0.095;
        }
        symBadge.visible = this.colorblindEnabled && hasSymbol && frac > 0.35;

        slotVisuals[i] = visual;
      } else {
        mesh.visible = false;
        mesh.userData.baseFrac = 0;
        badge.visible = false;
        symBadge.visible = false;
        symBadge.userData.hasData = false;
        slotVisuals[i] = null;
      }
    }

    this.topVisibleSlot = topSlot;

    for (let i = 0; i < this.seamMeshes.length; i++) {
      const lower = slotVisuals[i];
      const upper = slotVisuals[i + 1];
      this.seamMeshes[i].visible = Boolean(lower && upper && lower.key !== upper.key);
    }

    if (level > 0.02) {
      const topIdx = Math.min(this.maxCapacity - 1, Math.ceil(level) - 1);
      const topVisual = slotVisuals[topIdx] || (incomingColor ? {
        hex: incomingColor.hex,
        emissive: incomingColor.emissive || incomingColor.hex
      } : null);

      const radius = this.getRadiusAtLevel(level) * 0.985;
      this.meniscusMesh.visible = true;
      this.meniscusMesh.position.y = this.getSurfaceY(level);
      this.meniscusMesh.scale.set(radius, 1, radius);
      if (topVisual) {
        const capColor = new THREE.Color(topVisual.hex).lerp(new THREE.Color(0xffffff), 0.28);
        this.meniscusMesh.material.color.copy(capColor);
        this.meniscusMesh.material.emissive.set(topVisual.emissive);
        this.meniscusMesh.material.emissiveIntensity = 0.22;
      }
    } else {
      this.meniscusMesh.visible = false;
    }
  }

  /**
   * Keeps the liquid surface horizontal with gravity and animates damped slosh spring
   */
  updateSloshAndTilt(dt, bottleGroup, isReceiving = false) {
    // Receiving stream keeps subtle lively turbulence
    if (isReceiving) {
      this.sloshVelocity += Math.sin(performance.now() * 0.018) * 1.4 * dt;
    }

    // Damped harmonic oscillator for slosh
    const stiffness = 110;
    const damping = 6.5;
    const accel = -stiffness * this.sloshAngle - damping * this.sloshVelocity;
    this.sloshVelocity += accel * dt;
    this.sloshAngle += this.sloshVelocity * dt;
    if (Math.abs(this.sloshAngle) < 0.0005 && Math.abs(this.sloshVelocity) < 0.005) {
      this.sloshAngle = 0;
      this.sloshVelocity = 0;
    }

    const bottleRotZ = bottleGroup ? bottleGroup.rotation.z : 0;
    const rawAngle = -bottleRotZ + this.sloshAngle;
    const maxTilt = this.currentFloatLevel < 1.1 ? 0.62 : 0.84;
    const planeAngle = THREE.MathUtils.clamp(rawAngle, -maxTilt, maxTilt);

    if (this.currentFloatLevel > 0.02 && Math.abs(planeAngle) > 0.008 && bottleGroup) {
      const surfaceY = this.getSurfaceY(this.currentFloatLevel);
      const r = this.getRadiusAtLevel(this.currentFloatLevel);

      // Keep extended top cylinder strictly below shoulder/lip and skip overhang on nearly-empty bottles
      if (this.topVisibleSlot >= 0 && this.topVisibleSlot < this.layerMeshes.length) {
        const topMesh = this.layerMeshes[this.topVisibleSlot];
        const baseFrac = topMesh.userData.baseFrac || 1;
        const baseTopY = this.baseY + (this.topVisibleSlot + baseFrac) * this.layerHeight;
        const extra = Math.min(0.48, r * Math.tan(Math.abs(planeAngle)) + 0.05);
        const targetTopY = Math.min(3.45, baseTopY + extra);
        const baseBottomY = this.baseY + this.topVisibleSlot * this.layerHeight;
        const newHeight = Math.max(0.001, targetTopY - baseBottomY);
        topMesh.scale.y = newHeight / this.layerHeight;
        topMesh.position.y = baseBottomY + newHeight * 0.5;
      }

      // Compute world-space clipping plane keeping fluid below horizontal/sloshed surface
      bottleGroup.updateMatrixWorld(true);
      _tmpNormal.set(Math.sin(planeAngle), -Math.cos(planeAngle), 0).normalize();
      _tmpPoint.set(0, surfaceY, 0);
      this.clipPlane.setFromNormalAndCoplanarPoint(_tmpNormal, _tmpPoint);
      this.clipPlane.applyMatrix4(bottleGroup.matrixWorld);

      // Only show flat meniscus cap on gentle slosh; on steep pour tilts, the clipped liquid top
      // already forms the exact surface without poking past the rounded bottle walls!
      const lowestCapY = surfaceY - r * Math.abs(Math.sin(planeAngle));
      const capFitsInside = Math.abs(planeAngle) <= 0.34 && lowestCapY >= this.baseY + 0.06;
      this.meniscusMesh.visible = capFitsInside;
      if (capFitsInside) {
        const cosA = Math.max(0.75, Math.cos(planeAngle));
        this.meniscusMesh.position.y = surfaceY;
        this.meniscusMesh.rotation.z = planeAngle;
        this.meniscusMesh.scale.set(Math.min(r * 0.99, (r * 0.97) / cosA), 1, r * 0.97);
      }
    } else {
      // Restore clean unclipped upright state
      this.clipPlane.copy(DEFAULT_CLIP_PLANE);
      if (this.topVisibleSlot >= 0 && this.topVisibleSlot < this.layerMeshes.length) {
        const topMesh = this.layerMeshes[this.topVisibleSlot];
        const baseFrac = topMesh.userData.baseFrac || 0;
        if (baseFrac > 0) {
          topMesh.scale.y = Math.max(0.001, baseFrac);
          topMesh.position.y = this.baseY + (this.topVisibleSlot + baseFrac * 0.5) * this.layerHeight;
        }
      }
      if (this.meniscusMesh && this.currentFloatLevel > 0.02) {
        const r = this.getRadiusAtLevel(this.currentFloatLevel) * 0.985;
        this.meniscusMesh.visible = true;
        this.meniscusMesh.position.y = this.getSurfaceY(this.currentFloatLevel);
        this.meniscusMesh.rotation.z = 0;
        this.meniscusMesh.scale.set(r, 1, r);
      }
    }
  }

  updateBubbles(dt, isReceiving = false) {
    if (this.currentFloatLevel < 0.18) {
      this.bubbles.forEach((b) => { b.visible = false; });
      return;
    }

    const minY = this.baseY + 0.06;
    const maxY = Math.max(minY + 0.08, this.getSurfaceY(this.currentFloatLevel) - 0.06);
    const speedMult = isReceiving ? 2.6 : 1.0;
    this.bubbleMat.opacity = isReceiving ? 0.62 : 0.30;

    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      b.visible = true;
      b.userData.phase = (b.userData.phase + dt * b.userData.speed * speedMult) % 1;
      const y = THREE.MathUtils.lerp(minY, maxY, b.userData.phase);
      const lvl = (y - this.baseY) / this.layerHeight;
      const r = this.getRadiusAtLevel(lvl) * b.userData.distFrac;
      const wobble = Math.sin(b.userData.phase * Math.PI * 4 + i) * 0.04;
      b.position.set(
        Math.cos(b.userData.angle) * r + wobble,
        y,
        Math.sin(b.userData.angle) * r
      );
    }
  }

  setTopLayerScale(currentCount, scaleY) {
    if (currentCount <= 0) return;
    const topIdx = currentCount - 1;
    const mesh = this.layerMeshes[topIdx];
    if (mesh) {
      const clamped = Math.max(0.001, scaleY);
      mesh.userData.baseFrac = clamped;
      mesh.scale.y = clamped;
      mesh.position.y = this.baseY + (topIdx + clamped * 0.5) * this.layerHeight;
      const floatLevel = topIdx + clamped;
      this.currentFloatLevel = floatLevel;
      const r = this.getRadiusAtLevel(floatLevel) * 0.985;
      this.meniscusMesh.position.y = this.getSurfaceY(floatLevel);
      this.meniscusMesh.scale.set(r, 1, r);
    }
  }

  dispose() {
    this.layerMeshes.forEach((mesh) => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    });
    this.mysteryBadges.forEach((badge) => {
      badge.material.dispose();
    });
    this.symbolBadges.forEach((badge) => {
      badge.material.dispose();
    });
    if (this.seamMeshes.length > 0) {
      const sharedSeamMat = this.seamMeshes[0].material;
      this.seamMeshes.forEach((seam) => seam.geometry.dispose());
      sharedSeamMat.dispose();
    }
    if (this.bubbleMat) {
      this.bubbleMat.dispose();
    }
    if (this.meniscusMesh) {
      this.meniscusMesh.geometry.dispose();
      this.meniscusMesh.material.dispose();
    }
  }
}
