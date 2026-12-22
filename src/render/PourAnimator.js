// Three.js Lip-Anchored Tilt Pouring Animation and Rising Liquid Stream

import * as THREE from 'three';

const Z_AXIS = new THREE.Vector3(0, 0, 1);

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

export class PourAnimator {
  constructor(scene) {
    this.scene = scene;
    this.streamMesh = null;
    this.splashRingMesh = null;
    this.activeAnimId = null;
    this.activeDonor = null;
    this.activeReceiver = null;
    this.initStreamMesh();
  }

  initStreamMesh() {
    const curve = new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1, 0));
    const geo = new THREE.TubeGeometry(curve, 16, 0.055, 12, false);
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
    this.streamMesh = new THREE.Mesh(geo, mat);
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
  }

  updateStream(streamStart, lipBend, mouthCenter, surfacePoint, colorHex, emissiveHex, radius, elapsedMs) {
    if (!this.streamMesh) return;
    this.streamMesh.visible = true;
    this.streamMesh.material.color.set(colorHex);
    this.streamMesh.material.emissive.set(emissiveHex || colorHex);

    const curve = new THREE.CatmullRomCurve3([
      streamStart,
      lipBend,
      mouthCenter,
      surfacePoint
    ]);
    this.streamMesh.geometry.dispose();
    this.streamMesh.geometry = new THREE.TubeGeometry(curve, 22, radius, 12, false);

    if (this.splashRingMesh) {
      const pulse = (Math.sin(elapsedMs * 0.025) + 1) * 0.5;
      this.splashRingMesh.visible = true;
      this.splashRingMesh.position.set(surfacePoint.x, surfacePoint.y + 0.025, surfacePoint.z);
      const scale = 0.65 + pulse * 0.95;
      this.splashRingMesh.scale.set(scale, scale, 1);
      this.splashRingMesh.material.color.set(colorHex);
      this.splashRingMesh.material.opacity = 0.55 - pulse * 0.30;
    }
  }

  hideStream() {
    if (this.streamMesh) {
      this.streamMesh.visible = false;
    }
    if (this.splashRingMesh) {
      this.splashRingMesh.visible = false;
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

    const approachDuration = 300;
    const pourDuration = 280 + pourCount * 300;
    const recoverDuration = 320;

    // Temporarily render donor glass & liquid slightly closer in draw order
    const shadow = donorBottle.contactShadow;
    const setShadowForLift = (liftRatio) => {
      if (!shadow) return;
      const clamped = Math.max(0, Math.min(1, liftRatio));
      shadow.material.opacity = THREE.MathUtils.lerp(0.44, 0.12, clamped);
      const s = THREE.MathUtils.lerp(1.0, 0.72, clamped);
      shadow.scale.set(s, s, 1);
    };

    let stage = 0; // 0: lift & approach, 1: lip-locked pour, 2: return home
    let startTime = performance.now();
    donorLiquid.triggerSlosh(tiltDirection * 0.22);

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
          receiverLiquid.triggerSlosh(0.18);
          if (onPourStart) onPourStart(pourDuration / 1000);
        }
        this.activeAnimId = requestAnimationFrame(animateFrame);
      } else if (stage === 1) {
        const t = Math.min(1, elapsed / pourDuration);
        const angleEase = smoothstep(t);
        const angle = THREE.MathUtils.lerp(startAngle, endAngle, angleEase);

        // Lock bottle pivot around its pouring lip directly above receiver's mouth
        donorGroup.position.copy(getDonorBaseForAngle(angle));
        donorGroup.rotation.z = angle;
        setShadowForLift(1);

        // Synchronized liquid level transfer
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

        // Stream geometry from exact donor lip curving cleanly into rising receiver surface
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

          // Smoothly taper stream thickness at pour start & finish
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
          receiverLiquid.triggerSlosh(-0.14);
          donorLiquid.triggerSlosh(-tiltDirection * 0.16);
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
          donorLiquid.triggerSlosh(tiltDirection * 0.15);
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
