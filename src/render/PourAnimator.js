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
    this.splashRingMesh = null;
    this.splashDroplets = [];
    this.dropletMat = null;
    this.reducedMotion = false;
    this.shelfRows = 1;
    this.maxRowY = 0;
    this.shelfFrontZ = 0;
    this.activeAnimId = null;
    this.activeDonor = null;
    this.activeReceiver = null;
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
    const indices = [];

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
    this.streamGeo.setIndex(indices);

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.96
    });
    this.streamMesh = new THREE.Mesh(this.streamGeo, mat);
    this.streamMesh.frustumCulled = false;
    this.streamMesh.visible = false;
    this.streamMesh.renderOrder = 5;
    this.scene.add(this.streamMesh);

    const ringGeo = new THREE.RingGeometry(0.06, 0.20, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.splashRingMesh = new THREE.Mesh(ringGeo, ringMat);
    this.splashRingMesh.rotation.x = -Math.PI / 2;
    this.splashRingMesh.visible = false;
    this.splashRingMesh.renderOrder = 5;
    this.scene.add(this.splashRingMesh);

    // Reusable pool of glossy splash droplets hopping on surface impact
    const dropGeo = new THREE.SphereGeometry(0.036, 8, 8);
    this.dropletMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    for (let i = 0; i < 6; i++) {
      const drop = new THREE.Mesh(dropGeo, this.dropletMat);
      drop.visible = false;
      drop.renderOrder = 6;
      drop.userData = {
        angle: (i / 6) * Math.PI * 2 + 0.35,
        phaseOffset: i * 0.167,
        speed: 2.3 + (i % 3) * 0.35
      };
      this.scene.add(drop);
      this.splashDroplets.push(drop);
    }
  }

  updateStream(streamStart, lipBend, mouthCenter, surfacePoint, colorHex, emissiveHex, radius, elapsedMs) {
    if (!this.streamMesh || !this.streamGeo) return;
    this.streamMesh.visible = true;
    this.streamMesh.material.color.set(colorHex);
    this.streamMesh.material.emissive.set(emissiveHex || colorHex);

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

    if (this.dropletMat && !this.reducedMotion) {
      this.dropletMat.color.set(colorHex).lerp(_whiteColor, 0.25);
      const sec = elapsedMs * 0.001;
      for (let i = 0; i < this.splashDroplets.length; i++) {
        const drop = this.splashDroplets[i];
        const cycle = (sec * drop.userData.speed + drop.userData.phaseOffset) % 1;
        const radialDist = Math.min(0.32, 0.05 + cycle * 0.27);
        const arcHeight = Math.sin(cycle * Math.PI) * 0.26;
        const s = Math.max(0.2, 1 - cycle * 0.72);
        drop.visible = true;
        drop.position.set(
          surfacePoint.x + Math.cos(drop.userData.angle + sec * 0.9) * radialDist,
          surfacePoint.y + 0.03 + arcHeight,
          surfacePoint.z + Math.sin(drop.userData.angle + sec * 0.9) * radialDist
        );
        drop.scale.setScalar(s);
      }
    }
  }

  hideStream() {
    if (this.streamMesh) {
      this.streamMesh.visible = false;
    }
    if (this.splashRingMesh) {
      this.splashRingMesh.visible = false;
    }
    for (let i = 0; i < this.splashDroplets.length; i++) {
      this.splashDroplets[i].visible = false;
    }
  }

  cancel() {
    if (this.activeAnimId !== null) {
      cancelAnimationFrame(this.activeAnimId);
      this.activeAnimId = null;
    }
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
    }
    if (this.activeReceiver) {
      this.activeReceiver.isReceivingPour = false;
      this.activeReceiver = null;
    }
    this.activeDonor = null;
  }

  /**
   * Performs a lip-anchored cinematic tilt-and-pour animation with synchronized liquid levels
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

    const donorGroup = donorBottle.group;
    const donorStartPos = donorGroup.position.clone();
    const donorHomePos = donorBottle.basePos.clone();
    const receiverPos = receiverBottle.basePos.clone();

    this.activeDonor = donorBottle;
    this.activeReceiver = receiverBottle;
    receiverBottle.isReceivingPour = false;

    const capacity = donorLiquid.maxCapacity || 4;

    // Smart approach side: if bottles are aligned in the same column, lean inward toward center
    const approachFromLeft = Math.abs(donorHomePos.x - receiverPos.x) < 0.25
      ? receiverPos.x > 0
      : donorHomePos.x < receiverPos.x;

    const sideSign = approachFromLeft ? 1 : -1;
    const tiltDirection = approachFromLeft ? -1 : 1;

    // Skin-accurate lip offset & dynamic Z-clearance so donor never clips adjacent bottles or upper shelves
    const lipRadius = (donorBottle.spec?.lipRadius || 0.44) * 0.94;
    const bodyClearance = Math.max(0.54, (donorBottle.spec?.haloRadius || 0.68) * 0.80);
    const hasShelfAbove = this.shelfRows > 1 && receiverPos.y < this.maxRowY - 0.1;
    const pourZOffset = hasShelfAbove
      ? (this.shelfFrontZ + bodyClearance + 0.16)
      : (bodyClearance + 0.50);
    const travelZArc = this.shelfRows > 1 ? 0.95 : 0.42;

    const lipLocal = new THREE.Vector3(sideSign * lipRadius, 3.64, 0);
    const targetLipWorld = new THREE.Vector3(
      receiverPos.x - sideSign * 0.16,
      receiverPos.y + (hasShelfAbove ? 4.10 : 4.18),
      receiverPos.z + pourZOffset
    );

    const getDonorBaseForAngle = (angle) => {
      const rotatedLip = lipLocal.clone().applyAxisAngle(Z_AXIS, angle);
      return targetLipWorld.clone().sub(rotatedLip);
    };

    // Fill-aware tilt range: fuller bottles tip less initially and steepen as they empty
    const startFill = fromSegmentsBefore.length / capacity;
    const endFill = Math.max(0, (fromSegmentsBefore.length - pourCount) / capacity);
    const startAngle = tiltDirection * THREE.MathUtils.degToRad(THREE.MathUtils.lerp(70, 52, startFill));
    const endAngle = tiltDirection * THREE.MathUtils.degToRad(THREE.MathUtils.lerp(86, 66, endFill));

    const startPourBase = getDonorBaseForAngle(startAngle);
    const endPourBase = getDonorBaseForAngle(endAngle);

    const approachDuration = this.reducedMotion ? 140 : 300;
    const pourDuration = this.reducedMotion ? 180 + pourCount * 160 : 280 + pourCount * 300;
    const recoverDuration = this.reducedMotion ? 140 : 320;

    const shadow = donorBottle.contactShadow;
    const caustic = donorBottle.causticGlow;
    const setShadowForLift = (liftRatio) => {
      const clamped = Math.max(0, Math.min(1, liftRatio));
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
    };

    let stage = 0; // 0: lift & approach, 1: lip-locked pour, 2: return home
    let startTime = performance.now();
    if (!this.reducedMotion) donorLiquid.triggerSlosh(tiltDirection * 0.22);

    const animateFrame = (now) => {
      const elapsed = now - startTime;

      if (stage === 0) {
        const t = Math.min(1, elapsed / approachDuration);
        const ease = smoothstep(t);
        const arc = Math.sin(t * Math.PI);

        donorGroup.position.lerpVectors(donorStartPos, startPourBase, ease);
        donorGroup.position.y += arc * 0.75;
        donorGroup.position.z += arc * travelZArc;
        donorGroup.rotation.z = THREE.MathUtils.lerp(0, startAngle, ease);
        setShadowForLift(ease);

        if (t >= 1) {
          stage = 1;
          startTime = performance.now();
          receiverBottle.isReceivingPour = true;
          if (!this.reducedMotion) receiverLiquid.triggerSlosh(0.18);
          if (onPourStart) onPourStart(pourDuration / 1000);
        }
        this.activeAnimId = requestAnimationFrame(animateFrame);
      } else if (stage === 1) {
        const t = Math.min(1, elapsed / pourDuration);
        const angleEase = smoothstep(t);
        const angle = THREE.MathUtils.lerp(startAngle, endAngle, angleEase);

        donorGroup.position.copy(getDonorBaseForAngle(angle));
        donorGroup.rotation.z = angle;
        setShadowForLift(1);

        const pourProgress = Math.min(1, t / 0.94);
        const donorLevel = THREE.MathUtils.lerp(
          fromSegmentsBefore.length,
          fromSegmentsBefore.length - pourCount,
          pourProgress
        );
        const receiverLevel = THREE.MathUtils.lerp(
          toSegmentsBefore.length,
          toSegmentsBefore.length + pourCount,
          pourProgress
        );

        donorLiquid.setAnimatedLevel(fromSegmentsBefore, donorLevel, null);
        receiverLiquid.setAnimatedLevel(toSegmentsBefore, receiverLevel, color);

        if (t < 0.96) {
          _rotatedLip.copy(lipLocal).applyAxisAngle(Z_AXIS, angle);
          _streamStart.copy(donorGroup.position).add(_rotatedLip);
          _lipBend.set(
            receiverPos.x - sideSign * 0.05,
            receiverPos.y + (hasShelfAbove ? 3.88 : 3.96),
            THREE.MathUtils.lerp(receiverPos.z, _streamStart.z, 0.45)
          );
          _mouthCenter.set(
            receiverPos.x,
            receiverPos.y + 3.48,
            receiverPos.z + 0.02
          );
          const surfaceY = receiverPos.y + receiverLiquid.getSurfaceY(receiverLevel);
          _surfacePoint.set(
            receiverPos.x,
            surfaceY,
            receiverPos.z
          );

          const startTaper = Math.min(1, t / 0.09);
          const endTaper = Math.min(1, (0.96 - t) / 0.11);
          const radius = THREE.MathUtils.lerp(0.015, 0.062, Math.max(0, Math.min(startTaper, endTaper)));

          this.updateStream(
            _streamStart,
            _lipBend,
            _mouthCenter,
            _surfacePoint,
            color.hex,
            color.emissive,
            radius,
            elapsed
          );
        } else {
          this.hideStream();
        }

        if (t >= 1) {
          this.hideStream();
          receiverBottle.isReceivingPour = false;
          if (!this.reducedMotion) {
            receiverLiquid.triggerSlosh(-0.14);
            donorLiquid.triggerSlosh(-tiltDirection * 0.16);
          }
          stage = 2;
          startTime = performance.now();
        }
        this.activeAnimId = requestAnimationFrame(animateFrame);
      } else {
        const t = Math.min(1, elapsed / recoverDuration);
        const ease = smoothstep(t);
        const arc = Math.sin(t * Math.PI);

        donorGroup.position.lerpVectors(endPourBase, donorHomePos, ease);
        donorGroup.position.y += arc * 0.35;
        donorGroup.position.z += arc * travelZArc;
        donorGroup.rotation.z = THREE.MathUtils.lerp(endAngle, 0, ease);
        setShadowForLift(1 - ease);

        if (t >= 1) {
          donorGroup.position.copy(donorHomePos);
          donorGroup.rotation.set(0, 0, 0);
          donorBottle.targetY = donorHomePos.y;
          if (!this.reducedMotion) donorLiquid.triggerSlosh(tiltDirection * 0.15);
          setShadowForLift(0);
          this.hideStream();
          this.activeAnimId = null;
          this.activeDonor = null;
          this.activeReceiver = null;
          if (onComplete) onComplete();
          return;
        }
        this.activeAnimId = requestAnimationFrame(animateFrame);
      }
    };

    this.activeAnimId = requestAnimationFrame(animateFrame);
  }
}
