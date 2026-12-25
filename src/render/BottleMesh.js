// Three.js Glass Bottle Geometry, Dual-Contrast Fresnel Rim, and Physics Material Generator

import * as THREE from 'three';

const SKIN_SPECS = {
  classic: {
    radialSegments: 48,
    baseRadius: 0.44,
    neckRadius: 0.45,
    lipRadius: 0.47,
    haloRadius: 0.68,
    stopperRadius: 0.36,
    points: [
      [0.0, 0.0],
      [0.36, 0.02],
      [0.50, 0.14],
      [0.52, 0.48],
      [0.52, 2.72],
      [0.50, 3.0],
      [0.44, 3.22],
      [0.44, 3.55],
      [0.53, 3.62],
      [0.48, 3.67],
      [0.38, 3.66]
    ]
  },
  flask: {
    radialSegments: 48,
    baseRadius: 0.62,
    neckRadius: 0.365,
    lipRadius: 0.41,
    haloRadius: 0.85,
    stopperRadius: 0.33,
    points: [
      [0.0, 0.0],
      [0.64, 0.04],
      [0.74, 0.24],
      [0.70, 0.80],
      [0.50, 2.20],
      [0.38, 2.82],
      [0.35, 3.55],
      [0.48, 3.63],
      [0.35, 3.66]
    ]
  },
  potion: {
    radialSegments: 48,
    baseRadius: 0.40,
    neckRadius: 0.365,
    lipRadius: 0.41,
    haloRadius: 0.85,
    stopperRadius: 0.32,
    points: [
      [0.0, 0.0],
      [0.42, 0.05],
      [0.72, 0.60],
      [0.75, 1.40],
      [0.62, 2.20],
      [0.36, 2.72],
      [0.36, 3.55],
      [0.48, 3.63],
      [0.34, 3.66]
    ]
  },
  decanter: {
    radialSegments: 8,
    baseRadius: 0.48,
    neckRadius: 0.40,
    lipRadius: 0.43,
    haloRadius: 0.68,
    stopperRadius: 0.34,
    points: [
      [0.0, 0.0],
      [0.52, 0.04],
      [0.58, 0.40],
      [0.54, 2.60],
      [0.42, 3.00],
      [0.38, 3.55],
      [0.50, 3.63],
      [0.36, 3.66]
    ]
  },
  chalice: {
    radialSegments: 48,
    baseRadius: 0.44,
    neckRadius: 0.52,
    lipRadius: 0.48,
    haloRadius: 0.78,
    stopperRadius: 0.38,
    points: [
      [0.0, 0.0],
      [0.46, 0.03],
      [0.42, 0.14],
      [0.20, 0.28],
      [0.19, 0.74],
      [0.48, 1.05],
      [0.64, 1.65],
      [0.60, 2.55],
      [0.52, 3.12],
      [0.46, 3.52],
      [0.53, 3.62],
      [0.44, 3.66]
    ]
  }
};

const FRESNEL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vPosY;

  void main() {
    vPosY = position.y;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRESNEL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uKeyLightColor;
  uniform vec3 uRimLightColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vPosY;

  void main() {
    float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float fresnel = 1.0 - ndotv;

    // Outer dark borosilicate edge contour (pops against bright windows/marble)
    float outerContour = smoothstep(0.64, 0.94, fresnel);

    // Inner crisp crystalline highlight (pops against dark wood/foliage/slate)
    float innerHighlight = smoothstep(0.40, 0.72, fresnel) * (1.0 - smoothstep(0.76, 0.96, fresnel));

    // Vertical studio catch-light streak on the left-front edge tinted by key light
    vec3 n = normalize(vNormal);
    float catchLight = pow(max(0.0, dot(n, normalize(vec3(-0.65, 0.25, 0.72)))), 14.0) * 0.52;
    float rimCatch = pow(max(0.0, dot(n, normalize(vec3(0.72, 0.20, -0.35)))), 10.0) * 0.34;

    // Boost lip and thick glass base internal refraction band
    float lipBoost = smoothstep(3.45, 3.66, vPosY);
    float baseBoost = 1.0 - smoothstep(0.0, 0.28, vPosY);
    float baseBand = exp(-pow((vPosY - 0.11) / 0.065, 2.0)) * 0.42;
    float edgeBoost = max(lipBoost, baseBoost) * 0.45 + baseBand;

    vec3 darkEdge = vec3(0.06, 0.12, 0.22);
    vec3 keyTint = mix(vec3(0.96, 0.98, 1.0), uKeyLightColor, 0.38);
    vec3 rimTint = mix(vec3(0.90, 0.96, 1.0), uRimLightColor, 0.52);
    vec3 lightEdge = mix(keyTint, rimTint, clamp(rimCatch / max(0.001, catchLight + rimCatch + 0.01), 0.0, 1.0));

    float lightWeight = clamp(innerHighlight * 0.95 + catchLight + rimCatch + edgeBoost * 0.65, 0.0, 1.0);
    float darkWeight = clamp(outerContour * 0.88 + baseBoost * 0.22, 0.0, 1.0);

    vec3 color = mix(lightEdge, darkEdge, darkWeight / max(0.001, darkWeight + lightWeight));
    float alpha = clamp(max(darkWeight * 0.72, lightWeight * 0.64), 0.0, 0.74);

    gl_FragColor = vec4(color, alpha);
  }
`;

function createPadlockTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(80, 80, 12, 80, 80, 72);
  grad.addColorStop(0, 'rgba(248, 250, 252, 0.95)');
  grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.72)');
  grad.addColorStop(1, 'rgba(14, 165, 233, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 160);

  // Shackle
  ctx.beginPath();
  ctx.arc(80, 68, 22, Math.PI, 0, false);
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Body
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(50, 68, 60, 48, 10);
  ctx.fill();
  ctx.stroke();

  // Keyhole
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(80, 88, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(76.5, 92, 7, 13);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const PADLOCK_TEXTURE = createPadlockTexture();

// Shared geometry & material caches keyed by `${skin}_${capacity}`
const BOTTLE_GEO_CACHE = new Map();
let BOTTLE_SHARED_MATS = null;

function markShared(resource) {
  if (resource) {
    resource.userData = resource.userData || {};
    resource.userData.shared = true;
  }
  return resource;
}

function getSharedBottleMaterials() {
  if (BOTTLE_SHARED_MATS) return BOTTLE_SHARED_MATS;

  const glassMaterial = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 0.85,
    opacity: 1.0,
    transparent: true,
    roughness: 0.05,
    metalness: 0.0,
    ior: 1.52,
    thickness: 0.45,
    envMapIntensity: 1.15,
    specularIntensity: 1.0,
    specularColor: new THREE.Color(0xffffff),
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    attenuationDistance: 2.2,
    attenuationColor: new THREE.Color(0xffffff),
    side: THREE.FrontSide,
    depthWrite: false
  }));

  const rimMaterial = markShared(new THREE.ShaderMaterial({
    uniforms: {
      uKeyLightColor: { value: new THREE.Color(0xfff4e0) },
      uRimLightColor: { value: new THREE.Color(0xdbeafe) }
    },
    vertexShader: FRESNEL_VERTEX_SHADER,
    fragmentShader: FRESNEL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide
  }));

  const baseMat = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.05,
    transparent: true,
    opacity: 0.58,
    envMapIntensity: 1.4,
    depthWrite: false
  }));

  const lipMat = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.85
  }));

  const bandMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.22,
    metalness: 0.78,
    envMapIntensity: 1.6
  }));

  const collarMat = markShared(new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.42,
    roughness: 0.12,
    metalness: 0.78,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.94
  }));

  const lidMat = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.12,
    roughness: 0.25,
    metalness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.74
  }));

  const padlockMat = markShared(new THREE.SpriteMaterial({
    map: PADLOCK_TEXTURE,
    transparent: true,
    depthTest: false,
    depthWrite: false
  }));

  const hitMat = markShared(new THREE.MeshBasicMaterial({ visible: false }));

  const corkMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xb68250,
    roughness: 0.82,
    metalness: 0.02
  }));

  const capMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.72,
    envMapIntensity: 1.5
  }));

  const knobMat = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    envMapIntensity: 2.0
  }));

  BOTTLE_SHARED_MATS = {
    glassMaterial,
    rimMaterial,
    baseMat,
    lipMat,
    bandMat,
    collarMat,
    lidMat,
    padlockMat,
    hitMat,
    corkMat,
    capMat,
    knobMat
  };
  return BOTTLE_SHARED_MATS;
}

function getSharedBottleGeometries(skin, capacity, points, radialSegments, spec) {
  const key = `${skin}_${capacity}`;
  if (BOTTLE_GEO_CACHE.has(key)) return BOTTLE_GEO_CACHE.get(key);

  const segs = radialSegments === 8 ? 8 : 36;
  const neckR = spec.neckRadius || spec.lipRadius;
  const sr = spec.stopperRadius;

  const geos = {
    latheGeo: markShared(new THREE.LatheGeometry(points, radialSegments)),
    baseGeo: markShared(new THREE.CylinderGeometry(spec.baseRadius, spec.baseRadius * 0.96, 0.07, radialSegments === 8 ? 8 : 32)),
    lipGeo: markShared(new THREE.TorusGeometry(spec.lipRadius, 0.032, 14, radialSegments === 8 ? 8 : 40)),
    bandGeo: capacity >= 5 ? markShared(new THREE.TorusGeometry(neckR * 1.08, 0.022, 10, segs)) : null,
    targetRingGeo: markShared(new THREE.TorusGeometry(neckR * 1.12, 0.056, 12, radialSegments === 8 ? 8 : 40)),
    collarGeo: markShared(new THREE.TorusGeometry(neckR * 1.06, 0.048, 12, segs)),
    lidGeo: markShared(new THREE.CylinderGeometry(spec.lipRadius * 0.94, spec.lipRadius * 0.94, 0.09, 24)),
    haloGeo: markShared(new THREE.CylinderGeometry(spec.haloRadius * 1.15, spec.haloRadius * 1.15, 4.35, 36, 1, true)),
    hitGeo: markShared(new THREE.CylinderGeometry(spec.haloRadius * 0.94, spec.haloRadius * 0.94, 4.05, 16)),
    corkGeo: markShared(new THREE.CylinderGeometry(sr * 1.05, sr * 0.82, 0.34, 24)),
    capGeo: markShared(new THREE.CylinderGeometry(sr * 1.18, sr * 1.12, 0.14, 24)),
    knobGeo: markShared(new THREE.SphereGeometry(sr * 0.36, 20, 14))
  };

  BOTTLE_GEO_CACHE.set(key, geos);
  return geos;
}

export class BottleMesh {
  static setThemeColors(sunHex, rimHex) {
    const mats = getSharedBottleMaterials();
    if (mats?.rimMaterial?.uniforms) {
      if (sunHex !== undefined) mats.rimMaterial.uniforms.uKeyLightColor.value.setHex(sunHex);
      if (rimHex !== undefined) mats.rimMaterial.uniforms.uRimLightColor.value.setHex(rimHex);
    }
  }

  static getProfilePoints(skin = 'classic') {
    const spec = SKIN_SPECS[skin] || SKIN_SPECS.classic;
    return {
      points: spec.points.map(([x, y]) => new THREE.Vector2(x, y)),
      radialSegments: spec.radialSegments,
      spec
    };
  }

  static createBottle(skin = 'classic', capacity = 4) {
    const resolvedSkin = SKIN_SPECS[skin] ? skin : 'classic';
    const group = new THREE.Group();
    const { points, radialSegments, spec } = this.getProfilePoints(resolvedSkin);
    const mats = getSharedBottleMaterials();
    const geos = getSharedBottleGeometries(resolvedSkin, capacity, points, radialSegments, spec);

    const glassMesh = new THREE.Mesh(geos.latheGeo, mats.glassMaterial);
    // Clear borosilicate glass shouldn't cast solid opaque shadows across empty bottles
    glassMesh.castShadow = false;
    glassMesh.receiveShadow = false;
    glassMesh.renderOrder = 3;
    group.add(glassMesh);

    // Dual-contrast Fresnel rim shell so empty and filled flasks stand out on both bright & dark photos
    const rimMesh = new THREE.Mesh(geos.latheGeo, mats.rimMaterial);
    rimMesh.scale.set(1.012, 1.002, 1.012);
    rimMesh.renderOrder = 4;
    rimMesh.name = 'glassRim';
    group.add(rimMesh);

    // Thickened frosted glass base disc for crisp grounding on table surfaces
    const baseDisc = new THREE.Mesh(geos.baseGeo, mats.baseMat);
    baseDisc.position.y = 0.045;
    baseDisc.renderOrder = 2;
    baseDisc.name = 'glassBaseDisc';
    group.add(baseDisc);

    // Crisp glass lip ring for unmistakable mouth opening
    const lipRing = new THREE.Mesh(geos.lipGeo, mats.lipMat);
    lipRing.rotation.x = Math.PI / 2;
    lipRing.position.y = 3.63;
    lipRing.renderOrder = 4;
    lipRing.name = 'glassLipRing';
    group.add(lipRing);

    // Completed bottle stopper (cork + metallic collar)
    const stopper = this.buildStopper(geos, mats);
    stopper.position.y = 3.55;
    stopper.visible = false;
    stopper.name = 'bottleStopper';
    group.add(stopper);

    // Tall 5-layer carafe gold accent ring around shoulder (sized to actual skin neck)
    const neckR = spec.neckRadius || spec.lipRadius;
    if (capacity >= 5 && geos.bandGeo) {
      const band = new THREE.Mesh(geos.bandGeo, mats.bandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 3.05;
      band.renderOrder = 4;
      band.name = 'tallCarafeBand';
      group.add(band);
    }

    // Color-Target Bottle crystal collar ring (per-bottle material because color varies per target)
    const targetRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.35,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.96
    });
    const colorTargetRing = new THREE.Mesh(geos.targetRingGeo, targetRingMat);
    colorTargetRing.rotation.x = Math.PI / 2;
    colorTargetRing.position.y = 3.16;
    colorTargetRing.visible = false;
    colorTargetRing.renderOrder = 5;
    colorTargetRing.name = 'colorTargetRing';
    group.add(colorTargetRing);

    // Locked Bottle Collar & Padlock Badge (hidden unless locked)
    const lockOverlay = new THREE.Group();
    lockOverlay.visible = false;
    lockOverlay.name = 'lockOverlay';

    const collar = new THREE.Mesh(geos.collarGeo, mats.collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 3.22;
    collar.renderOrder = 5;
    lockOverlay.add(collar);

    const lid = new THREE.Mesh(geos.lidGeo, mats.lidMat);
    lid.position.y = 3.63;
    lid.renderOrder = 5;
    lockOverlay.add(lid);

    const padlock = new THREE.Sprite(mats.padlockMat);
    padlock.scale.set(0.72, 0.72, 1);
    padlock.position.set(0, 3.20, neckR + 0.20);
    padlock.renderOrder = 7;
    lockOverlay.add(padlock);

    group.add(lockOverlay);

    // Subtle Selection / Hint Halo with soft vertical + radial feathering (per-bottle material)
    const haloMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0x38bdf8) },
        uOpacity: { value: 0.0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float vertFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
          float facing = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.35);
          float alpha = uOpacity * vertFade * facing;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Mesh(geos.haloGeo, haloMat);
    // Provide compatible .material.color / .material.opacity accessors
    halo.material.color = haloMat.uniforms.uColor.value;
    Object.defineProperty(halo.material, 'opacity', {
      get: () => haloMat.uniforms.uOpacity.value,
      set: (v) => { haloMat.uniforms.uOpacity.value = v; }
    });
    halo.position.y = 1.85;
    halo.name = 'selectionHalo';
    group.add(halo);

    // Hidden bounding cylinder for accurate raycasting touch clicks
    const hitMesh = new THREE.Mesh(geos.hitGeo, mats.hitMat);
    hitMesh.position.y = 1.85;
    hitMesh.name = 'hitTarget';
    group.add(hitMesh);

    return {
      group,
      glassMesh,
      rimMesh,
      stopper,
      lockOverlay,
      colorTargetRing,
      halo,
      hitMesh,
      skin: resolvedSkin,
      capacity,
      spec
    };
  }

  static buildStopper(geos, mats) {
    const stopperGroup = new THREE.Group();

    const cork = new THREE.Mesh(geos.corkGeo, mats.corkMat);
    cork.position.y = 0.08;
    cork.castShadow = true;
    cork.renderOrder = 4;
    stopperGroup.add(cork);

    const cap = new THREE.Mesh(geos.capGeo, mats.capMat);
    cap.position.y = 0.28;
    cap.castShadow = true;
    cap.renderOrder = 4;
    stopperGroup.add(cap);

    const knob = new THREE.Mesh(geos.knobGeo, mats.knobMat);
    knob.position.y = 0.42;
    knob.renderOrder = 4;
    stopperGroup.add(knob);

    return stopperGroup;
  }
}
