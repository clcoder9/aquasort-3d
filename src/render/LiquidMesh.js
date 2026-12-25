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

const LIQUID_SHARED_UNIFORMS = {
  uSunDir: { value: new THREE.Vector3(-10, 14, 9).normalize() }
};

// Create a refined frosted-glass & champagne-gold etched '?' medallion for mystery layers
function createMysteryBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Delicate translucent frosted glass disc
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 102);
  grad.addColorStop(0, 'rgba(226, 232, 240, 0.28)');
  grad.addColorStop(0.62, 'rgba(203, 213, 225, 0.16)');
  grad.addColorStop(0.82, 'rgba(226, 199, 146, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp thin champagne-gold etched outer ring
  ctx.beginPath();
  ctx.arc(128, 128, 72, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(226, 199, 146, 0.78)';
  ctx.stroke();

  // Inner hairline ring
  ctx.beginPath();
  ctx.arc(128, 128, 62, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.34)';
  ctx.stroke();

  // Etched frosted '?' glyph
  ctx.font = '700 108px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.55)';
  ctx.shadowBlur = 8;
  ctx.fillText('?', 128, 134);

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

  // Concave capillary meniscus cup normalized to radius 1.0
  const capPoints = [
    new THREE.Vector2(0.0, -0.014),
    new THREE.Vector2(0.55, -0.012),
    new THREE.Vector2(0.86, 0.002),
    new THREE.Vector2(1.0, 0.032),
    new THREE.Vector2(0.99, -0.024),
    new THREE.Vector2(0.0, -0.024)
  ];
  const capGeo = markShared(new THREE.LatheGeometry(capPoints, radialSegments));
  const layerGeos = [];
  for (let i = 0; i < capacity; i++) {
    layerGeos.push(markShared(new THREE.CylinderGeometry(radii[i + 1], radii[i], layerHeight * 1.003, radialSegments)));
  }
  const seamGeos = [];
  const seamSegs = radialSegments === 8 ? 8 : 32;
  for (let i = 0; i < capacity - 1; i++) {
    seamGeos.push(markShared(new THREE.TorusGeometry(radii[i + 1] * 0.996, 0.0045, 6, seamSegs)));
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
      hex: '#1c2432',
      emissive: '#1e1b4b',
      emissiveIntensity: 0.14,
      isMystery: true
    };
  }
  return {
    key: String(seg.colorId ?? seg.hex),
    colorId: seg.colorId ?? 0,
    hex: seg.hex,
    emissive: seg.emissive || seg.hex,
    emissiveIntensity: 0.04,
    isMystery: false
  };
}

const _tmpNormal = new THREE.Vector3();
const _tmpPoint = new THREE.Vector3();
const _tmpCapColor = new THREE.Color();
const _whiteColor = new THREE.Color(0xffffff);

export class LiquidMesh {
  static setSunDirection(pos) {
    if (Array.isArray(pos) && pos.length === 3) {
      LIQUID_SHARED_UNIFORMS.uSunDir.value.set(pos[0], pos[1], pos[2]).normalize();
    } else if (pos && pos.isVector3) {
      LIQUID_SHARED_UNIFORMS.uSunDir.value.copy(pos).normalize();
    }
  }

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
    this.meniscusUniforms = {
      uRippleTime: { value: 0 },
      uRippleStrength: { value: 0 }
    };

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
      mesh.material.emissiveIntensity = 0.04;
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
      mesh.material.emissiveIntensity = THREE.MathUtils.lerp(0.72, 0.04, ease);
      if (t >= 1) {
        mesh.material.color.copy(anim.toColor);
        mesh.material.emissive.copy(anim.toEmissive);
        mesh.material.emissiveIntensity = 0.04;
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

    // Opaque concave capillary meniscus so it renders INSIDE the glass transmission buffer
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.03,
      metalness: 0.08,
      envMapIntensity: 2.0,
      emissive: 0xffffff,
      emissiveIntensity: 0.06,
      transparent: false,
      side: THREE.DoubleSide
    });
    const mUniforms = this.meniscusUniforms;
    capMat.customProgramCacheKey = () => 'aquasort-meniscus-v1';
    capMat.onBeforeCompile = (shader) => {
      shader.uniforms.uRippleTime = mUniforms.uRippleTime;
      shader.uniforms.uRippleStrength = mUniforms.uRippleStrength;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec2 vMeniscusXZ;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvMeniscusXZ = position.xz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uRippleTime;\nuniform float uRippleStrength;\nvarying vec2 vMeniscusXZ;`
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          {
            float mR = length(vMeniscusXZ);
            // Capillary edge specular ring where liquid curves upward against glass
            float capEdge = smoothstep(0.78, 0.99, mR) * 0.36;
            // Gentle concentric ripples during active pours
            float ripple = sin(mR * 26.0 - uRippleTime * 14.0) * (1.0 - smoothstep(0.0, 0.95, mR));
            float rippleHighlight = max(0.0, ripple) * uRippleStrength * 0.28;
            outgoingLight += mix(diffuseColor.rgb, vec3(1.0), 0.72) * (capEdge + rippleHighlight);
          }
          #include <opaque_fragment>`
        );
    };
    this.meniscusMesh = new THREE.Mesh(geos.capGeo, capMat);
    this.meniscusMesh.visible = false;
    this.meniscusMesh.renderOrder = 2;
    this.group.add(this.meniscusMesh);

    const applyLiquidShader = (material) => {
      material.customProgramCacheKey = () => 'aquasort-liquid-v2';
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uSunDir = LIQUID_SHARED_UNIFORMS.uSunDir;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>\nvarying vec2 vLiquidUv;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>\nvLiquidUv = uv;`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>\nuniform vec3 uSunDir;\nvarying vec2 vLiquidUv;`
          )
          .replace(
            '#include <opaque_fragment>',
            /* glsl */ `
            {
              vec3 aqViewDir = normalize(vViewPosition);
              vec3 aqN = normalize(normal);
              float aqNdotV = clamp(abs(dot(aqN, aqViewDir)), 0.0, 1.0);
              // TIR cylindrical volume: rich darkened refractive edge right inside the glass wall
              float tirEdge = smoothstep(0.06, 0.44, aqNdotV);
              outgoingLight *= mix(0.46, 1.06, tirEdge);
              // Beer-Lambert saturated internal transmission glow in the thicker core
              float coreGlow = pow(aqNdotV, 1.65) * 0.24;
              outgoingLight += (diffuseColor.rgb * diffuseColor.rgb) * coreGlow;
              // Thin refractive wall catchlight at extreme grazing angle
              float wallRim = pow(1.0 - aqNdotV, 4.5) * 0.24;
              outgoingLight += mix(diffuseColor.rgb, vec3(1.0), 0.35) * wallRim;
              // Subtle sun-aligned backlit subsurface warmth
              float aqBacklit = pow(max(0.0, dot(aqViewDir, normalize(vec3(-uSunDir.x * 0.5, -0.35, 0.85)))), 3.0);
              outgoingLight += (diffuseColor.rgb * diffuseColor.rgb) * aqBacklit * 0.14;
              // Subtle optical boundary shading between stacked liquid layers
              float seamShade = smoothstep(0.0, 0.08, vLiquidUv.y) * smoothstep(1.0, 0.92, vLiquidUv.y);
              outgoingLight *= mix(0.86, 1.0, seamShade);
            }
            #include <opaque_fragment>`
          );
      };
    };

    for (let i = 0; i < this.maxCapacity; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.05,
        metalness: 0.02,
        envMapIntensity: 1.35,
        emissive: 0x000000,
        emissiveIntensity: 0.04,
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

    // Opaque razor-thin dark refractive interface hairline so it sits inside glass transmission
    const seamMat = new THREE.MeshBasicMaterial({
      color: 0x0a0f1a,
      transparent: false,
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
        distFrac: 1.004 + Math.random() * 0.008,
        speed: 0.18 + Math.random() * 0.24,
        phase: Math.random(),
        scale: 0.42 + Math.random() * 0.36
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
          emissiveIntensity: 0.04,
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
        _tmpCapColor.set(topVisual.hex).lerp(_whiteColor, 0.14);
        this.meniscusMesh.material.color.copy(_tmpCapColor);
        this.meniscusMesh.material.emissive.set(topVisual.emissive);
        this.meniscusMesh.material.emissiveIntensity = 0.06;
      }
    } else {
      this.meniscusMesh.visible = false;
    }
  }

  /**
   * Keeps the liquid surface horizontal with gravity and animates damped slosh spring
   */
  updateSloshAndTilt(dt, bottleGroup, isReceiving = false) {
    // Advance meniscus ripple shader uniforms smoothly
    this.meniscusUniforms.uRippleTime.value += dt;
    const rippleTarget = isReceiving ? 1.0 : 0.0;
    this.meniscusUniforms.uRippleStrength.value = THREE.MathUtils.lerp(
      this.meniscusUniforms.uRippleStrength.value,
      rippleTarget,
      Math.min(1, dt * (isReceiving ? 8.0 : 3.5))
    );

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
        mesh.material.emissiveIntensity = 0.12 + (wave * 0.5 + 0.5) * 0.12;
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
