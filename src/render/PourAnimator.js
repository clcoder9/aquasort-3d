// Three.js Lip-Anchored Tilt Pouring Animation, Zero-Allocation Stream & Splash Droplets

import * as THREE from 'three';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const TUBULAR_SEGMENTS = 30;
const RADIAL_SEGMENTS = 12;

// Scratch vectors & colors reused every frame (zero GC allocations during pours)
const _cpStart = new THREE.Vector3();
const _cpEnd = new THREE.Vector3();
const _streamEnd = new THREE.Vector3();
const _rotatedLip = new THREE.Vector3();
const _streamStart = new THREE.Vector3();
const _lipBend = new THREE.Vector3();
const _mouthCenter = new THREE.Vector3();
const _surfacePoint = new THREE.Vector3();
const _p = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _binorm = new THREE.Vector3();
const _prevNorm = new THREE.Vector3();
const _upFallback = new THREE.Vector3(0, 0, 1);
const _altFallback = new THREE.Vector3(1, 0, 0);
const _whiteColor = new THREE.Color(0xffffff);
const _tmpDonorBase = new THREE.Vector3();
const _tmpRotatedLip = new THREE.Vector3();
const _dropDummy = new THREE.Object3D();
const DROPLET_COUNT = 10;

let SPLASH_RIPPLE_TEXTURE = null;

function createSplashRippleTexture() {
  if (SPLASH_RIPPLE_TEXTURE) return SPLASH_RIPPLE_TEXTURE;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Soft concentric water-ripple rings
  const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.5);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.45)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.06)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(0.58, 'rgba(255, 255, 255, 0.52)');
  grad.addColorStop(0.70, 'rgba(255, 255, 255, 0.05)');
  grad.addColorStop(0.84, 'rgba(255, 255, 255, 0.24)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  SPLASH_RIPPLE_TEXTURE = tex;
  return tex;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

// Fast cubic Catmull-Rom interpolation written into out
function evalCatmullRom(p0, p1, p2, p3, t, out) {
  const t2 = t * t;
  const t3 = t2 * t;
  out.set(
    0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3)
  );
}

function evalCatmullRomTangent(p0, p1, p2, p3, t, out) {
  const t2 = t * t;
  out.set(
    0.5 * ((-p0.x + p2.x) + 2 * (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t + 3 * (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t2),
    0.5 * ((-p0.y + p2.y) + 2 * (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t + 3 * (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t2),
    0.5 * ((-p0.z + p2.z) + 2 * (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t + 3 * (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t2)
  );
  if (out.lengthSq() < 1e-8) out.set(0, -1, 0);
  else out.normalize();
}

export class PourAnimator {
  constructor(scene) {
    this.scene = scene;
    this.streamMesh = null;
    this.streamGeo = null;
    this.streamUniforms = { uFlowTime: { value: 0 } };
    this.splashRingMesh = null;
    this.dropletInstanced = null;
    this.dropletMeta = [];
    this.dropletMat = null;
    this.reducedMotion = false;
    this.shelfRows = 1;
    this.maxRowY = 0;
    this.shelfFrontZ = 0;
    this.activePour = null;
    this.activeDonor = null;
    this.activeReceiver = null;
    this._donorStartPos = new THREE.Vector3();
    this._donorHomePos = new THREE.Vector3();
    this._receiverPos = new THREE.Vector3();
    this._lipLocal = new THREE.Vector3();
    this._targetLipWorld = new THREE.Vector3();
    this._startPourBase = new THREE.Vector3();
    this._endPourBase = new THREE.Vector3();
    this.initStreamMesh();
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
  }

  setShelfLayout({ rows = 1, maxRowY = 0, shelfFrontZ = 0 } = {}) {
    this.shelfRows = rows;
    this.maxRowY = maxRowY;
    this.shelfFrontZ = shelfFrontZ;
  }

  initStreamMesh() {
    const vertexCount = (TUBULAR_SEGMENTS + 1) * (RADIAL_SEGMENTS + 1);
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);
    const indices = [];

    for (let i = 0; i <= TUBULAR_SEGMENTS; i++) {
      const u = i / TUBULAR_SEGMENTS;
      for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
        const v = j / RADIAL_SEGMENTS;
        const uvIdx = (i * (RADIAL_SEGMENTS + 1) + j) * 2;
        uvs[uvIdx] = u;
        uvs[uvIdx + 1] = v;
      }
    }

    // Outward CCW winding matching right-handed (_tan, _norm, _binorm) frame:
    // (d - a) x (b - a) = +normal so front faces face camera & lights cleanly
    for (let i = 0; i < TUBULAR_SEGMENTS; i++) {
      for (let j = 0; j < RADIAL_SEGMENTS; j++) {
        const a = i * (RADIAL_SEGMENTS + 1) + j;
        const b = (i + 1) * (RADIAL_SEGMENTS + 1) + j;
        const c = (i + 1) * (RADIAL_SEGMENTS + 1) + (j + 1);
        const d = i * (RADIAL_SEGMENTS + 1) + (j + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    this.streamGeo = new THREE.BufferGeometry();
    this.streamGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.streamGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    this.streamGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.streamGeo.setIndex(indices);

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.10,
      roughness: 0.02,
      metalness: 0.02,
      envMapIntensity: 1.8,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.96
    });
    const streamUniforms = this.streamUniforms;
    mat.customProgramCacheKey = () => 'aquasort-stream-v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFlowTime = streamUniforms.uFlowTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec2 vStreamUv;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvStreamUv = uv;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uFlowTime;\nvarying vec2 vStreamUv;`
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          {
            vec3 sViewDir = normalize(vViewPosition);
            float sNdotV = clamp(abs(dot(normalize(normal), sViewDir)), 0.0, 1.0);
            // Beer-Lambert edge depth for a glossy rounded liquid ribbon
            float sEdgeDepth = smoothstep(0.08, 0.52, sNdotV);
            outgoingLight *= mix(0.56, 1.08, sEdgeDepth);
            // Scrolling glossy flow streaks & micro-foam highlights along the stream
            float streak1 = sin(vStreamUv.x * 22.0 - uFlowTime * 14.0 + vStreamUv.y * 6.28318);
            float streak2 = sin(vStreamUv.x * 38.0 - uFlowTime * 21.0 - vStreamUv.y * 12.56636);
            float highlight = smoothstep(0.58, 0.98, streak1) * 0.28 + smoothstep(0.70, 0.99, streak2) * 0.18;
            float tipFoam = smoothstep(0.78, 1.0, vStreamUv.x) * 0.24;
            float sFresnel = pow(1.0 - sNdotV, 3.2) * 0.30;
            outgoingLight += mix(diffuseColor.rgb, vec3(1.0), 0.78) * (highlight + tipFoam + sFresnel);
          }
          #include <opaque_fragment>`
        );
    };
    this.streamMesh = new THREE.Mesh(this.streamGeo, mat);
    this.streamMesh.frustumCulled = false;
    this.streamMesh.visible = false;
    this.streamMesh.renderOrder = 5;
    this.scene.add(this.streamMesh);

    const ringGeo = new THREE.PlaneGeometry(0.56, 0.56);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: createSplashRippleTexture(),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.splashRingMesh = new THREE.Mesh(ringGeo, ringMat);
    this.splashRingMesh.rotation.x = -Math.PI / 2;
    this.splashRingMesh.visible = false;
    this.splashRingMesh.renderOrder = 5;
    this.scene.add(this.splashRingMesh);

    // Single InstancedMesh pool of 10 glossy splash droplets hopping inside the receiving neck
    const dropGeo = new THREE.SphereGeometry(0.032, 8, 8);
    this.dropletMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });
    this.dropletInstanced = new THREE.InstancedMesh(dropGeo, this.dropletMat, DROPLET_COUNT);
    this.dropletInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dropletInstanced.frustumCulled = false;
    this.dropletInstanced.visible = false;
    this.dropletInstanced.renderOrder = 6;
    this.dropletInstanced.count = DROPLET_COUNT;
    this.scene.add(this.dropletInstanced);

    this.dropletMeta = [];
    for (let i = 0; i < DROPLET_COUNT; i++) {
      this.dropletMeta.push({
        angle: (i / DROPLET_COUNT) * Math.PI * 2 + (i % 2) * 0.28,
        phaseOffset: i / DROPLET_COUNT,
        speed: 2.0 + (i % 4) * 0.34,
        maxRadius: 0.20 + (i % 3) * 0.055,
        peakHeight: 0.18 + (i % 3) * 0.06
      });
    }
  }

  updateStream(streamStart, lipBend, mouthCenter, surfacePoint, colorHex, emissiveHex, radius, elapsedMs) {
    if (!this.streamMesh || !this.streamGeo) return;
    this.streamMesh.visible = true;
    this.streamMesh.material.color.set(colorHex);
    this.streamMesh.material.emissive.set(emissiveHex || colorHex);
    this.streamUniforms.uFlowTime.value = this.reducedMotion ? 0 : elapsedMs * 0.001;

    // Plunge stream slightly beneath the rising meniscus so there is never an air gap
    _streamEnd.set(surfacePoint.x, surfacePoint.y - 0.04, surfacePoint.z);

    // Phantom endpoints for smooth C1 Catmull-Rom tangents across all 3 spans:
    // span 0: streamStart -> lipBend, span 1: lipBend -> mouthCenter, span 2: mouthCenter -> _streamEnd
    _cpStart.copy(streamStart).multiplyScalar(2).sub(lipBend);
    _cpEnd.copy(_streamEnd).multiplyScalar(2).sub(mouthCenter);

    const d0 = Math.max(1e-4, streamStart.distanceTo(lipBend));
    const d1 = Math.max(1e-4, lipBend.distanceTo(mouthCenter));
    const d2 = Math.max(1e-4, mouthCenter.distanceTo(_streamEnd));
    const totalLen = d0 + d1 + d2;
    const u1 = d0 / totalLen;
    const u2 = (d0 + d1) / totalLen;

    const posAttr = this.streamGeo.attributes.position;
    const normAttr = this.streamGeo.attributes.normal;
    const posArr = posAttr.array;
    const normArr = normAttr.array;

    for (let i = 0; i <= TUBULAR_SEGMENTS; i++) {
      const u = i / TUBULAR_SEGMENTS;
      if (u <= u1) {
        const lt = u / u1;
        evalCatmullRom(_cpStart, streamStart, lipBend, mouthCenter, lt, _p);
        evalCatmullRomTangent(_cpStart, streamStart, lipBend, mouthCenter, lt, _tan);
      } else if (u <= u2) {
        const lt = (u - u1) / Math.max(1e-4, u2 - u1);
        evalCatmullRom(streamStart, lipBend, mouthCenter, _streamEnd, lt, _p);
        evalCatmullRomTangent(streamStart, lipBend, mouthCenter, _streamEnd, lt, _tan);
      } else {
        const lt = (u - u2) / Math.max(1e-4, 1 - u2);
        evalCatmullRom(lipBend, mouthCenter, _streamEnd, _cpEnd, lt, _p);
        evalCatmullRomTangent(lipBend, mouthCenter, _streamEnd, _cpEnd, lt, _tan);
      }

      if (i === 0) {
        const ref = Math.abs(_tan.dot(_upFallback)) > 0.9 ? _altFallback : _upFallback;
        _norm.crossVectors(_tan, ref).normalize();
      } else {
        // Parallel-transport frame prevents sudden twisting along vertical pours
        _norm.copy(_prevNorm).addScaledVector(_tan, -_prevNorm.dot(_tan));
        if (_norm.lengthSq() < 1e-6) {
          const ref = Math.abs(_tan.dot(_upFallback)) > 0.9 ? _altFallback : _upFallback;
          _norm.crossVectors(_tan, ref);
        }
        _norm.normalize();
      }
      _prevNorm.copy(_norm);
      _binorm.crossVectors(_tan, _norm).normalize();

      // Natural gravitational thinning + subtle living fluid ripple along the falling column
      const ripple = this.reducedMotion
        ? 1.0
        : 1.0 + Math.sin(u * 15 - elapsedMs * 0.022) * 0.065 * Math.sin(u * Math.PI);
      const ringRadius = radius * THREE.MathUtils.lerp(1.0, 0.72, u) * ripple;

      for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
        const theta = (j / RADIAL_SEGMENTS) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const nx = _norm.x * cosT + _binorm.x * sinT;
        const ny = _norm.y * cosT + _binorm.y * sinT;
        const nz = _norm.z * cosT + _binorm.z * sinT;

        const vIdx = (i * (RADIAL_SEGMENTS + 1) + j) * 3;
        posArr[vIdx] = _p.x + nx * ringRadius;
        posArr[vIdx + 1] = _p.y + ny * ringRadius;
        posArr[vIdx + 2] = _p.z + nz * ringRadius;
        normArr[vIdx] = nx;
        normArr[vIdx + 1] = ny;
        normArr[vIdx + 2] = nz;
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    if (this.splashRingMesh) {
      const pulse = (Math.sin(elapsedMs * 0.025) + 1) * 0.5;
      this.splashRingMesh.visible = true;
      this.splashRingMesh.position.set(surfacePoint.x, surfacePoint.y + 0.025, surfacePoint.z);
      const scale = 0.65 + pulse * 0.95;
      this.splashRingMesh.scale.set(scale, scale, 1);
      this.splashRingMesh.material.color.set(colorHex);
      this.splashRingMesh.material.opacity = 0.55 - pulse * 0.30;
    }

    if (this.dropletInstanced && this.dropletMat && !this.reducedMotion) {
      this.dropletMat.color.set(colorHex).lerp(_whiteColor, 0.25);
      this.dropletMat.emissive.set(emissiveHex || colorHex);
      const sec = elapsedMs * 0.001;
      this.dropletInstanced.visible = true;
      for (let i = 0; i < this.dropletMeta.length; i++) {
        const meta = this.dropletMeta[i];
        const cycle = (sec * meta.speed + meta.phaseOffset) % 1;
        const radialDist = 0.04 + cycle * meta.maxRadius;
        // Parabolic gravity hop inside receiving bottle neck
        const arcHeight = 4 * cycle * (1 - cycle) * meta.peakHeight;
        const s = Math.max(0.22, 1.0 - cycle * 0.68);
        _dropDummy.position.set(
          surfacePoint.x + Math.cos(meta.angle + sec * 0.85) * radialDist,
          surfacePoint.y + 0.025 + arcHeight,
          surfacePoint.z + Math.sin(meta.angle + sec * 0.85) * radialDist
        );
        _dropDummy.rotation.set(0, 0, 0);
        _dropDummy.scale.setScalar(s);
        _dropDummy.updateMatrix();
        this.dropletInstanced.setMatrixAt(i, _dropDummy.matrix);
      }
      this.dropletInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  hideStream() {
    if (this.streamMesh) {
      this.streamMesh.visible = false;
    }
    if (this.splashRingMesh) {
      this.splashRingMesh.visible = false;
    }
    if (this.dropletInstanced) {
      this.dropletInstanced.visible = false;
    }
  }

  _computeDonorBaseForAngle(angle, outVec) {
    _tmpRotatedLip.copy(this._lipLocal).applyAxisAngle(Z_AXIS, angle);
    return outVec.copy(this._targetLipWorld).sub(_tmpRotatedLip);
  }

  _recomputePourEndpoints() {
    const p = this.activePour;
    if (!p) return;

    this._donorHomePos.copy(p.donorBottle.basePos);
    this._receiverPos.copy(p.receiverBottle.basePos);

    const hasShelfAbove = this.shelfRows > 1 && this._receiverPos.y < this.maxRowY - 0.1;
    const pourZOffset = hasShelfAbove
      ? (this.shelfFrontZ + p.bodyClearance + 0.16)
      : (p.bodyClearance + 0.50);
    p.hasShelfAbove = hasShelfAbove;
    p.travelZArc = this.shelfRows > 1 ? 0.95 : 0.42;

    this._lipLocal.set(p.sideSign * p.lipRadius, 3.64, 0);
    this._targetLipWorld.set(
      this._receiverPos.x - p.sideSign * 0.16,
      this._receiverPos.y + (hasShelfAbove ? 4.10 : 4.18),
      this._receiverPos.z + pourZOffset
    );

    this._computeDonorBaseForAngle(p.startAngle, this._startPourBase);
    this._computeDonorBaseForAngle(p.endAngle, this._endPourBase);
  }

  syncLayoutAfterResize() {
    if (!this.activePour) return;
    this._recomputePourEndpoints();
    if (this.activePour.stage === 0) {
      this._donorStartPos.copy(this.activePour.donorBottle.basePos);
    }
  }

  cancel() {
    this.activePour = null;
    this.hideStream();
    if (this.activeDonor && this.activeDonor.basePos) {
      this.activeDonor.group.position.copy(this.activeDonor.basePos);
      this.activeDonor.group.rotation.set(0, 0, 0);
      this.activeDonor.targetY = this.activeDonor.basePos.y;
      if (this.activeDonor.contactShadow) {
        this.activeDonor.contactShadow.scale.set(1, 1, 1);
        this.activeDonor.contactShadow.material.opacity = 0.44;
      }
      if (this.activeDonor.causticGlow) {
        this.activeDonor.causticGlow.scale.set(1, 1, 1);
        this.activeDonor.causticGlow.material.opacity = this.activeDonor.causticBaseOpacity || 0;
      }
      if (this.activeDonor.tableReflection) {
        this.activeDonor.tableReflection.scale.set(1, 1, 1);
        this.activeDonor.tableReflection.material.opacity = this.activeDonor.tableReflectionBaseOpacity || 0;
      }
    }
    if (this.activeReceiver) {
      this.activeReceiver.isReceivingPour = false;
      this.activeReceiver = null;
    }
    this.activeDonor = null;
  }

  _setShadowForLift(donorBottle, liftRatio) {
    const clamped = Math.max(0, Math.min(1, liftRatio));
    const shadow = donorBottle.contactShadow;
    const caustic = donorBottle.causticGlow;
    if (shadow) {
      shadow.material.opacity = THREE.MathUtils.lerp(0.44, 0.12, clamped);
      const s = THREE.MathUtils.lerp(1.0, 0.72, clamped);
      shadow.scale.set(s, s, 1);
    }
    if (caustic) {
      caustic.material.opacity = (donorBottle.causticBaseOpacity || 0) * THREE.MathUtils.lerp(1.0, 0.1, clamped);
      const cs = THREE.MathUtils.lerp(1.0, 0.78, clamped);
      caustic.scale.set(cs, cs, 1);
    }
    const reflection = donorBottle.tableReflection;
    if (reflection) {
      reflection.material.opacity = (donorBottle.tableReflectionBaseOpacity || 0) * THREE.MathUtils.lerp(1.0, 0.05, clamped);
      const rs = THREE.MathUtils.lerp(1.0, 0.75, clamped);
      reflection.scale.set(rs, rs, 1);
    }
  }

  /**
   * Advances the active pour animation strictly inside SceneManager's single rAF loop
   */
  update(dt) {
    const p = this.activePour;
    if (!p) return false;

    const dtMs = dt * 1000;
    p.stageElapsed += dtMs;

    const donorGroup = p.donorBottle.group;

    // Carry sub-frame overflow cleanly across stage transitions so motion never stutters
    let transitioned = true;
    while (transitioned && this.activePour === p) {
      transitioned = false;

      if (p.stage === 0) {
        const t = Math.min(1, p.stageElapsed / p.approachDuration);
        const ease = smoothstep(t);
        const arc = Math.sin(t * Math.PI);

        donorGroup.position.lerpVectors(this._donorStartPos, this._startPourBase, ease);
        donorGroup.position.y += arc * 0.75;
        donorGroup.position.z += arc * p.travelZArc;
        donorGroup.rotation.z = THREE.MathUtils.lerp(0, p.startAngle, ease);
        this._setShadowForLift(p.donorBottle, ease);

        if (p.stageElapsed >= p.approachDuration) {
          const overflow = p.stageElapsed - p.approachDuration;
          p.stage = 1;
          p.stageElapsed = Math.max(0, overflow);
          p.receiverBottle.isReceivingPour = true;
          if (!this.reducedMotion) p.receiverLiquid.triggerSlosh(0.18);
          if (p.onPourStart) p.onPourStart(p.pourDuration / 1000);
          transitioned = true;
        }
      } else if (p.stage === 1) {
        const t = Math.min(1, p.stageElapsed / p.pourDuration);
        const angleEase = smoothstep(t);
        const angle = THREE.MathUtils.lerp(p.startAngle, p.endAngle, angleEase);

        this._computeDonorBaseForAngle(angle, _tmpDonorBase);
        donorGroup.position.copy(_tmpDonorBase);
        donorGroup.rotation.z = angle;
        this._setShadowForLift(p.donorBottle, 1);

        const pourProgress = Math.min(1, t / 0.94);
        const donorLevel = THREE.MathUtils.lerp(
          p.fromSegmentsBefore.length,
          p.fromSegmentsBefore.length - p.pourCount,
          pourProgress
        );
        const receiverLevel = THREE.MathUtils.lerp(
          p.toSegmentsBefore.length,
          p.toSegmentsBefore.length + p.pourCount,
          pourProgress
        );

        p.donorLiquid.setAnimatedLevel(p.fromSegmentsBefore, donorLevel, null);
        p.receiverLiquid.setAnimatedLevel(p.toSegmentsBefore, receiverLevel, p.color);

        if (t < 0.96) {
          _rotatedLip.copy(this._lipLocal).applyAxisAngle(Z_AXIS, angle);
          _streamStart.copy(donorGroup.position).add(_rotatedLip);
          _lipBend.set(
            this._receiverPos.x - p.sideSign * 0.05,
            this._receiverPos.y + (p.hasShelfAbove ? 3.88 : 3.96),
            THREE.MathUtils.lerp(this._receiverPos.z, _streamStart.z, 0.45)
          );
          _mouthCenter.set(
            this._receiverPos.x,
            this._receiverPos.y + 3.48,
            this._receiverPos.z + 0.02
          );
          const surfaceY = this._receiverPos.y + p.receiverLiquid.getSurfaceY(receiverLevel);
          _surfacePoint.set(
            this._receiverPos.x,
            surfaceY,
            this._receiverPos.z
          );

          const startTaper = Math.min(1, t / 0.09);
          const endTaper = Math.min(1, (0.96 - t) / 0.11);
          const radius = THREE.MathUtils.lerp(0.015, 0.062, Math.max(0, Math.min(startTaper, endTaper)));

          this.updateStream(
            _streamStart,
            _lipBend,
            _mouthCenter,
            _surfacePoint,
            p.color.hex,
            p.color.emissive,
            radius,
            p.stageElapsed
          );
        } else {
          this.hideStream();
        }

        if (p.stageElapsed >= p.pourDuration) {
          const overflow = p.stageElapsed - p.pourDuration;
          this.hideStream();
          p.receiverBottle.isReceivingPour = false;
          if (!this.reducedMotion) {
            p.receiverLiquid.triggerSlosh(-0.14);
            p.donorLiquid.triggerSlosh(-p.tiltDirection * 0.16);
          }
          p.stage = 2;
          p.stageElapsed = Math.max(0, overflow);
          transitioned = true;
        }
      } else {
        const t = Math.min(1, p.stageElapsed / p.recoverDuration);
        const ease = smoothstep(t);
        const arc = Math.sin(t * Math.PI);

        donorGroup.position.lerpVectors(this._endPourBase, this._donorHomePos, ease);
        donorGroup.position.y += arc * 0.35;
        donorGroup.position.z += arc * p.travelZArc;
        donorGroup.rotation.z = THREE.MathUtils.lerp(p.endAngle, 0, ease);
        this._setShadowForLift(p.donorBottle, 1 - ease);

        if (p.stageElapsed >= p.recoverDuration) {
          donorGroup.position.copy(this._donorHomePos);
          donorGroup.rotation.set(0, 0, 0);
          p.donorBottle.targetY = this._donorHomePos.y;
          if (!this.reducedMotion) p.donorLiquid.triggerSlosh(p.tiltDirection * 0.15);
          this._setShadowForLift(p.donorBottle, 0);
          this.hideStream();
          const onComplete = p.onComplete;
          // Clear active pour BEFORE callback so queued clicks / auto-solve can start a new pour cleanly
          this.activePour = null;
          this.activeDonor = null;
          this.activeReceiver = null;
          if (onComplete) onComplete();
          return true;
        }
      }
    }

    return true;
  }

  /**
   * Starts a lip-anchored cinematic tilt-and-pour animation driven by SceneManager's rAF loop
   */
  animatePour({
    donorBottle,
    donorLiquid,
    receiverBottle,
    receiverLiquid,
    pourCount,
    color,
    fromSegmentsBefore,
    toSegmentsBefore,
    onPourStart,
    onComplete
  }) {
    this.cancel();

    this.activeDonor = donorBottle;
    this.activeReceiver = receiverBottle;
    receiverBottle.isReceivingPour = false;

    const capacity = donorLiquid.maxCapacity || 4;
    const donorHomePos = donorBottle.basePos;
    const receiverPos = receiverBottle.basePos;

    // Smart approach side: if bottles are aligned in the same column, lean inward toward center
    const approachFromLeft = Math.abs(donorHomePos.x - receiverPos.x) < 0.25
      ? receiverPos.x > 0
      : donorHomePos.x < receiverPos.x;

    const sideSign = approachFromLeft ? 1 : -1;
    const tiltDirection = approachFromLeft ? -1 : 1;

    // Skin-accurate lip offset & dynamic Z-clearance so donor never clips adjacent bottles or upper shelves
    const lipRadius = (donorBottle.spec?.lipRadius || 0.44) * 0.94;
    const bodyClearance = Math.max(0.54, (donorBottle.spec?.haloRadius || 0.68) * 0.80);

    // Fill-aware tilt range: fuller bottles tip less initially and steepen as they empty
    const startFill = fromSegmentsBefore.length / capacity;
    const endFill = Math.max(0, (fromSegmentsBefore.length - pourCount) / capacity);
    const startAngle = tiltDirection * THREE.MathUtils.degToRad(THREE.MathUtils.lerp(70, 52, startFill));
    const endAngle = tiltDirection * THREE.MathUtils.degToRad(THREE.MathUtils.lerp(86, 66, endFill));

    const approachDuration = this.reducedMotion ? 140 : 300;
    const pourDuration = this.reducedMotion ? 180 + pourCount * 160 : 280 + pourCount * 300;
    const recoverDuration = this.reducedMotion ? 140 : 320;

    this._donorStartPos.copy(donorBottle.group.position);

    this.activePour = {
      donorBottle,
      donorLiquid,
      receiverBottle,
      receiverLiquid,
      pourCount,
      color,
      fromSegmentsBefore,
      toSegmentsBefore,
      onPourStart,
      onComplete,
      sideSign,
      tiltDirection,
      lipRadius,
      bodyClearance,
      hasShelfAbove: false,
      travelZArc: 0.42,
      startAngle,
      endAngle,
      approachDuration,
      pourDuration,
      recoverDuration,
      stage: 0, // 0: lift & approach, 1: lip-locked pour, 2: return home
      stageElapsed: 0
    };

    this._recomputePourEndpoints();
    if (!this.reducedMotion) donorLiquid.triggerSlosh(tiltDirection * 0.22);
  }
}
