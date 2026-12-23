// Three.js Lip-Anchored Tilt Pouring Animation, Zero-Allocation Stream & Splash Droplets

import * as THREE from 'three';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const TUBULAR_SEGMENTS = 24;
const RADIAL_SEGMENTS = 10;

// Scratch vectors reused every frame (zero GC allocations during pours)
const _cp0 = new THREE.Vector3();
const _cp1 = new THREE.Vector3();
const _cp2 = new THREE.Vector3();
const _cp3 = new THREE.Vector3();
const _p = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _binorm = new THREE.Vector3();
const _prevNorm = new THREE.Vector3();
const _upFallback = new THREE.Vector3(0, 0, 1);
const _altFallback = new THREE.Vector3(1, 0, 0);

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
    this.activeAnimId = null;
    this.activeDonor = null;
    this.activeReceiver = null;
    this.initStreamMesh();
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
  }

  initStreamMesh() {
    const vertexCount = (TUBULAR_SEGMENTS + 1) * (RADIAL_SEGMENTS + 1);
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const indices = [];

    for (let i = 0; i < TUBULAR_SEGMENTS; i++) {
      for (let j = 0; j < RADIAL_SEGMENTS; j++) {
        const a = i * (RADIAL_SEGMENTS + 1) + j;
        const b = (i + 1) * (RADIAL_SEGMENTS + 1) + j;
        const c = (i + 1) * (RADIAL_SEGMENTS + 1) + (j + 1);
        const d = i * (RADIAL_SEGMENTS + 1) + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    this.streamGeo = new THREE.BufferGeometry();
    this.streamGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.streamGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    this.streamGeo.setIndex(indices);

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.25,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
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

    // Virtual phantom endpoint for smooth Catmull-Rom tangent (2 * streamStart - lipBend)
    _cp0.copy(streamStart).multiplyScalar(2).sub(lipBend);
    _cp1.copy(streamStart);
    _cp2.copy(lipBend);
    _cp3.copy(surfacePoint);

    // Split into 2-span interpolation via lipBend & mouthCenter blended smoothly
    const posAttr = this.streamGeo.attributes.position;
    const normAttr = this.streamGeo.attributes.normal;
    const posArr = posAttr.array;
    const normArr = normAttr.array;

    for (let i = 0; i <= TUBULAR_SEGMENTS; i++) {
      const u = i / TUBULAR_SEGMENTS;
      if (u <= 0.5) {
        const lt = u * 2;
        evalCatmullRom(_cp0, streamStart, lipBend, mouthCenter, lt, _p);
        evalCatmullRomTangent(_cp0, streamStart, lipBend, mouthCenter, lt, _tan);
      } else {
        const lt = (u - 0.5) * 2;
        evalCatmullRom(streamStart, lipBend, mouthCenter, surfacePoint, lt, _p);
        evalCatmullRomTangent(streamStart, lipBend, mouthCenter, surfacePoint, lt, _tan);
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

      // Subtle natural thinning toward bottom of falling stream
      const ringRadius = radius * THREE.MathUtils.lerp(1.0, 0.72, u);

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
      this.dropletMat.color.set(colorHex).lerp(new THREE.Color(0xffffff), 0.25);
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

    // Exact lip offset on the donor bottle and target hover point above & slightly in front of receiver mouth
    const lipLocal = new THREE.Vector3(sideSign * 0.40, 3.64, 0);
    const targetLipWorld = new THREE.Vector3(
      receiverPos.x - sideSign * 0.16,
      receiverPos.y + 4.18,
      receiverPos.z + 0.52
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
        donorGroup.position.z += arc * 0.35;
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
          const rotatedLip = lipLocal.clone().applyAxisAngle(Z_AXIS, angle);
          const streamStart = donorGroup.position.clone().add(rotatedLip);
          const lipBend = new THREE.Vector3(
            receiverPos.x - sideSign * 0.05,
            receiverPos.y + 3.98,
            receiverPos.z + 0.28
          );
          const mouthCenter = new THREE.Vector3(
            receiverPos.x,
            receiverPos.y + 3.55,
            receiverPos.z + 0.02
          );
          const surfaceY = receiverPos.y + receiverLiquid.getSurfaceY(receiverLevel);
          const surfacePoint = new THREE.Vector3(
            receiverPos.x,
            surfaceY,
            receiverPos.z
          );

          const startTaper = Math.min(1, t / 0.09);
          const endTaper = Math.min(1, (0.96 - t) / 0.11);
          const radius = THREE.MathUtils.lerp(0.015, 0.062, Math.max(0, Math.min(startTaper, endTaper)));

          this.updateStream(
            streamStart,
            lipBend,
            mouthCenter,
            surfacePoint,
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
        donorGroup.position.z += arc * 0.20;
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
