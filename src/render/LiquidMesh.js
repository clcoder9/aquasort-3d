// Three.js Photorealistic Skin-Matched Liquid Layer Mesh, Sloshing Physics & Micro-Bubbles

import * as THREE from 'three';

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
  },
  chalice: {
    baseY: 0.96,
    totalHeight: 2.00,
    radialSegments: 32,
    radii: [0.34, 0.52, 0.58, 0.55, 0.46]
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
const DEFAULT_CLIP_PLANE = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);

const LIQUID_GEO_CACHE = new Map();

function markShared(resource) {
  if (resource) {
    resource.userData = resource.userData || {};
    resource.userData.shared = true;
  }
  return resource;
}

function getSharedLiquidGeometries(skin, capacity, radialSegments, radii, layerHeight) {
  const key = `${skin}_${capacity}`;
  if (LIQUID_GEO_CACHE.has(key)) return LIQUID_GEO_CACHE.get(key);

  const capGeo = markShared(new THREE.CylinderGeometry(1, 1, 0.04, radialSegments));
  const layerGeos = [];
  for (let i = 0; i < capacity; i++) {
    layerGeos.push(markShared(new THREE.CylinderGeometry(radii[i + 1], radii[i], layerHeight * 1.003, radialSegments)));
  }
  const seamGeos = [];
  const seamSegs = radialSegments === 8 ? 8 : 32;
  for (let i = 0; i < capacity - 1; i++) {
    seamGeos.push(markShared(new THREE.TorusGeometry(radii[i + 1] * 0.995, 0.011, 8, seamSegs)));
  }

  const geos = { capGeo, layerGeos, seamGeos };
  LIQUID_GEO_CACHE.set(key, geos);
  return geos;
}

function getSegmentVisual(seg) {
  if (seg.isMystery && !seg.isRevealed) {
    return {
      key: '__mystery__',
      colorId: -1,
      hex: '#334155',
      emissive: '#312e81',
      emissiveIntensity: 0.26,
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
const _tmpCapColor = new THREE.Color();
const _whiteColor = new THREE.Color(0xffffff);

export class LiquidMesh {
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

    this.layerMeshes = [];
    this.seamMeshes = [];
    this.mysteryBadges = [];
    this.bubbleParticles = [];
    this.revealAnims = [];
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

  triggerRevealAnimation(layerIdx, colorHex, emissiveHex, reducedMotion = false) {
    const mesh = this.layerMeshes[layerIdx];
    if (!mesh) return;
    if (reducedMotion) {
      mesh.material.color.set(colorHex);
      mesh.material.emissive.set(emissiveHex || colorHex);
      mesh.material.emissiveIntensity = 0.08;
      return;
    }
    mesh.material.color.set('#475569');
    mesh.material.emissive.set(colorHex);
    mesh.material.emissiveIntensity = 0.72;
    this.revealAnims = this.revealAnims.filter((a) => a.layerIdx !== layerIdx);
    this.revealAnims.push({
      layerIdx,
      fromColor: new THREE.Color('#475569'),
      toColor: new THREE.Color(colorHex),
      toEmissive: new THREE.Color(emissiveHex || colorHex),
      elapsed: 0,
      duration: 0.38
    });
  }

  updateRevealAnimations(dt) {
    for (let i = this.revealAnims.length - 1; i >= 0; i--) {
      const anim = this.revealAnims[i];
      const mesh = this.layerMeshes[anim.layerIdx];
      if (!mesh) {
        this.revealAnims.splice(i, 1);
        continue;
      }
      anim.elapsed += dt;
      const t = Math.min(1, anim.elapsed / anim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      mesh.material.color.lerpColors(anim.fromColor, anim.toColor, ease);
      mesh.material.emissive.lerpColors(anim.toColor, anim.toEmissive, ease);
      mesh.material.emissiveIntensity = THREE.MathUtils.lerp(0.72, 0.08, ease);
      if (t >= 1) {
        mesh.material.color.copy(anim.toColor);
        mesh.material.emissive.copy(anim.toEmissive);
        mesh.material.emissiveIntensity = 0.08;
        this.revealAnims.splice(i, 1);
      }
    }
  }

  initMeshes() {
    const geos = getSharedLiquidGeometries(
      this.skin,
      this.maxCapacity,
      this.radialSegments,
      this.radii,
      this.layerHeight
    );

    const capMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.14,
      emissive: 0xffffff,
      emissiveIntensity: 0.26,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide
    });
    this.meniscusMesh = new THREE.Mesh(geos.capGeo, capMat);
    this.meniscusMesh.visible = false;
    this.meniscusMesh.renderOrder = 2;
    this.group.add(this.meniscusMesh);

    const applyLiquidShader = (material) => {
      material.customProgramCacheKey = () => 'aquasort-liquid-v1';
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          {
            vec3 aqViewDir = normalize(vViewPosition);
            float aqNdotV = clamp(abs(dot(normalize(normal), aqViewDir)), 0.0, 1.0);
            float aqFresnel = pow(1.0 - aqNdotV, 2.2);
            // Deeper richer core, bright translucent glass-edge glow
            outgoingLight *= mix(0.92, 1.24, aqFresnel);
            outgoingLight += diffuseColor.rgb * aqFresnel * 0.26;
            // Subtle backlit sun-aligned subsurface warmth
            float aqBacklit = pow(max(0.0, dot(aqViewDir, normalize(vec3(-0.35, -0.45, 0.82)))), 3.0);
            outgoingLight += diffuseColor.rgb * aqBacklit * 0.16;
          }
          #include <opaque_fragment>`
        );
      };
    };

    for (let i = 0; i < this.maxCapacity; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.16,
        metalness: 0.05,
        emissive: 0x000000,
        emissiveIntensity: 0.10,
        clippingPlanes: [this.clipPlane],
        side: THREE.DoubleSide
      });
      applyLiquidShader(mat);

      const mesh = new THREE.Mesh(geos.layerGeos[i], mat);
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
    }

    const seamMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      clippingPlanes: [this.clipPlane]
    });
    for (let i = 0; i < this.maxCapacity - 1; i++) {
      const seam = new THREE.Mesh(geos.seamGeos[i], seamMat);
      seam.rotation.x = Math.PI / 2;
      seam.position.y = this.baseY + (i + 1) * this.layerHeight;
      seam.visible = false;
      seam.renderOrder = 1;
      this.group.add(seam);
      this.seamMeshes.push(seam);
    }
  }

  initBubbles() {
    this.bubbleParticles = [];
    for (let i = 0; i < 6; i++) {
      this.bubbleParticles.push({
        angle: (i / 6) * Math.PI * 2 + Math.random() * 0.6,
        distFrac: 0.25 + Math.random() * 0.45,
        speed: 0.22 + Math.random() * 0.28,
        phase: Math.random(),
        scale: 0.55 + Math.random() * 0.8
      });
    }
  }

  update(segments) {
    this.revealAnims = [];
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

        slotVisuals[i] = visual;
      } else {
        mesh.visible = false;
        mesh.userData.baseFrac = 0;
        badge.visible = false;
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
        _tmpCapColor.set(topVisual.hex).lerp(_whiteColor, 0.28);
        this.meniscusMesh.material.color.copy(_tmpCapColor);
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

      // Keep extended top cylinder strictly below shoulder/lip and clamp radial overhang on tapered skins
      if (this.topVisibleSlot >= 0 && this.topVisibleSlot < this.layerMeshes.length) {
        const topMesh = this.layerMeshes[this.topVisibleSlot];
        const baseFrac = topMesh.userData.baseFrac || 1;
        const baseTopY = this.baseY + (this.topVisibleSlot + baseFrac) * this.layerHeight;
        const extra = Math.min(0.48, r * Math.tan(Math.abs(planeAngle)) + 0.05);
        const targetTopY = Math.min(3.38, baseTopY + extra);
        const baseBottomY = this.baseY + this.topVisibleSlot * this.layerHeight;
        const newHeight = Math.max(0.001, targetTopY - baseBottomY);
        topMesh.scale.y = newHeight / this.layerHeight;
        topMesh.position.y = baseBottomY + newHeight * 0.5;

        const baseRadiusAtTop = this.getRadiusAtLevel(this.topVisibleSlot + baseFrac);
        const targetRadiusAtTop = this.getRadiusAtLevel((targetTopY - this.baseY) / this.layerHeight);
        const radialScale = baseRadiusAtTop > 0.05
          ? THREE.MathUtils.clamp(targetRadiusAtTop / baseRadiusAtTop, 0.86, 1.0)
          : 1.0;
        topMesh.scale.x = radialScale;
        topMesh.scale.z = radialScale;
      }

      // Fast local matrix update (bottles are direct children of scene)
      bottleGroup.updateMatrix();
      bottleGroup.matrixWorld.copy(bottleGroup.matrix);
      _tmpNormal.set(Math.sin(planeAngle), -Math.cos(planeAngle), 0).normalize();
      _tmpPoint.set(0, surfaceY, 0);
      this.clipPlane.setFromNormalAndCoplanarPoint(_tmpNormal, _tmpPoint);
      this.clipPlane.applyMatrix4(bottleGroup.matrixWorld);

      // Keep a glossy elliptical surface cap visible across gentle slosh & steep pour angles
      // without poking past the inner bottle wall or base
      const cosA = Math.max(0.52, Math.cos(planeAngle));
      const sinAbs = Math.abs(Math.sin(planeAngle));
      const safeRadius = this.getRadiusAtLevel(
        Math.max(0, (surfaceY - this.baseY) / this.layerHeight)
      );
      const maxInnerR = Math.max(0.18, safeRadius * 0.96);
      const ellipseX = THREE.MathUtils.clamp(maxInnerR / cosA, maxInnerR, maxInnerR * 1.18);
      const lowestEdgeY = surfaceY - ellipseX * sinAbs;
      const capYOffset = lowestEdgeY < this.baseY + 0.04 ? (this.baseY + 0.04 - lowestEdgeY) * 0.45 : 0;
      const clampedScaleX = Math.min(ellipseX, Math.max(0.12, (surfaceY + capYOffset - (this.baseY + 0.02)) / Math.max(0.25, sinAbs)));

      this.meniscusMesh.visible = this.currentFloatLevel > 0.06;
      if (this.meniscusMesh.visible) {
        this.meniscusMesh.position.y = surfaceY + capYOffset - 0.01;
        this.meniscusMesh.rotation.z = planeAngle;
        this.meniscusMesh.scale.set(
          THREE.MathUtils.clamp(clampedScaleX, maxInnerR * 0.55, maxInnerR * 1.04),
          1,
          maxInnerR * 0.97
        );
      }
    } else {
      // Restore clean unclipped upright state
      this.clipPlane.copy(DEFAULT_CLIP_PLANE);
      if (this.topVisibleSlot >= 0 && this.topVisibleSlot < this.layerMeshes.length) {
        const topMesh = this.layerMeshes[this.topVisibleSlot];
        const baseFrac = topMesh.userData.baseFrac || 0;
        if (baseFrac > 0) {
          topMesh.scale.set(1, Math.max(0.001, baseFrac), 1);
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

  /**
   * Subtle iridescent shimmer & breathing '?' pulse for unrevealed mystery layers
   */
  updateMysteryShimmer(elapsed, bottleIdx = 0, reducedMotion = false) {
    if (reducedMotion) return;
    for (let i = 0; i < this.mysteryBadges.length; i++) {
      const badge = this.mysteryBadges[i];
      if (!badge.visible) continue;
      const wave = Math.sin(elapsed * 2.6 + bottleIdx * 0.9 + i * 1.3);
      const s = 0.41 + wave * 0.028;
      badge.scale.set(s, s, 1);
      badge.material.opacity = 0.88 + wave * 0.10;
      const mesh = this.layerMeshes[i];
      if (mesh && mesh.visible) {
        mesh.material.emissiveIntensity = 0.24 + (wave * 0.5 + 0.5) * 0.18;
      }
    }
  }

  /**
   * Advances bubble particle simulation; rendered by SceneManager's single InstancedMesh
   */
  updateBubbles(dt, isReceiving = false) {
    if (this.currentFloatLevel < 0.18) return false;
    const speedMult = isReceiving ? 2.6 : 1.0;
    for (let i = 0; i < this.bubbleParticles.length; i++) {
      const p = this.bubbleParticles[i];
      p.phase = (p.phase + dt * p.speed * speedMult) % 1;
    }
    return true;
  }

  dispose() {
    this.layerMeshes.forEach((mesh) => {
      if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
      if (mesh.material && !mesh.material.userData?.shared) mesh.material.dispose();
    });
    this.mysteryBadges.forEach((badge) => {
      if (badge.material && !badge.material.userData?.shared) badge.material.dispose();
    });
    if (this.seamMeshes.length > 0) {
      const sharedSeamMat = this.seamMeshes[0].material;
      this.seamMeshes.forEach((seam) => {
        if (seam.geometry && !seam.geometry.userData?.shared) seam.geometry.dispose();
      });
      if (sharedSeamMat && !sharedSeamMat.userData?.shared) sharedSeamMat.dispose();
    }
    if (this.meniscusMesh) {
      if (this.meniscusMesh.geometry && !this.meniscusMesh.geometry.userData?.shared) {
        this.meniscusMesh.geometry.dispose();
      }
      if (this.meniscusMesh.material && !this.meniscusMesh.material.userData?.shared) {
        this.meniscusMesh.material.dispose();
      }
    }
  }
}
