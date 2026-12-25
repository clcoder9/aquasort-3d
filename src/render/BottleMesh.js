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
      [0.0, 0.02],
      [0.24, 0.0],
      [0.40, 0.03],
      [0.50, 0.14],
      [0.52, 0.48],
      [0.52, 2.72],
      [0.50, 3.0],
      [0.44, 3.22],
      [0.44, 3.53],
      [0.47, 3.575],
      [0.525, 3.605],
      [0.535, 3.635],
      [0.505, 3.665],
      [0.455, 3.672],
      [0.405, 3.65]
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
      [0.0, 0.02],
      [0.46, 0.0],
      [0.64, 0.04],
      [0.74, 0.24],
      [0.70, 0.80],
      [0.50, 2.20],
      [0.38, 2.82],
      [0.35, 3.53],
      [0.39, 3.575],
      [0.465, 3.605],
      [0.48, 3.635],
      [0.44, 3.665],
      [0.385, 3.67],
      [0.34, 3.645]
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
      [0.0, 0.02],
      [0.28, 0.0],
      [0.44, 0.05],
      [0.72, 0.60],
      [0.75, 1.40],
      [0.62, 2.20],
      [0.36, 2.72],
      [0.36, 3.53],
      [0.40, 3.575],
      [0.47, 3.605],
      [0.48, 3.635],
      [0.435, 3.665],
      [0.38, 3.67],
      [0.335, 3.645]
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
      [0.0, 0.02],
      [0.34, 0.0],
      [0.52, 0.04],
      [0.58, 0.40],
      [0.54, 2.60],
      [0.42, 3.00],
      [0.38, 3.53],
      [0.42, 3.575],
      [0.485, 3.605],
      [0.50, 3.635],
      [0.455, 3.665],
      [0.40, 3.67],
      [0.355, 3.645]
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
      [0.0, 0.015],
      [0.32, 0.0],
      [0.46, 0.03],
      [0.42, 0.14],
      [0.20, 0.28],
      [0.19, 0.74],
      [0.48, 1.05],
      [0.64, 1.65],
      [0.60, 2.55],
      [0.52, 3.12],
      [0.46, 3.50],
      [0.485, 3.56],
      [0.53, 3.60],
      [0.535, 3.635],
      [0.495, 3.665],
      [0.445, 3.668],
      [0.415, 3.64]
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
  uniform vec3 uKeyLightDir;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vPosY;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewDir);
    float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
    float fresnel = 1.0 - ndotv;

    // Razor-thin physical borosilicate silhouette edge only at extreme grazing angle
    float outerContour = smoothstep(0.84, 0.98, fresnel) * 0.38;

    // Crisp vertical specular catchlights aligned to the active theme's sun direction
    vec3 keyDir = normalize(vec3(uKeyLightDir.x, max(0.18, uKeyLightDir.y * 0.45), max(0.45, uKeyLightDir.z)));
    vec3 rimDir = normalize(vec3(-uKeyLightDir.x * 0.95, 0.25, -0.35));
    float catchLight = pow(max(0.0, dot(n, keyDir)), 22.0) * 0.56;
    float rimCatch = pow(max(0.0, dot(n, rimDir)), 20.0) * 0.36;

    // Delicate refractive glint along rounded lip & thick glass punt base
    float lipGlint = smoothstep(3.52, 3.66, vPosY) * pow(max(0.0, fresnel), 1.4) * 0.32;
    float baseBand = exp(-pow((vPosY - 0.10) / 0.06, 2.0)) * 0.26;
    float edgeHighlight = catchLight + rimCatch + lipGlint + baseBand * smoothstep(0.45, 0.85, fresnel);

    vec3 darkGlass = vec3(0.04, 0.09, 0.14);
    vec3 keyTint = mix(vec3(1.0), uKeyLightColor, 0.32);
    vec3 rimTint = mix(vec3(0.95, 0.98, 1.0), uRimLightColor, 0.45);
    vec3 specColor = mix(keyTint, rimTint, clamp(rimCatch / max(0.001, catchLight + rimCatch + 0.01), 0.0, 1.0));

    float totalAlpha = clamp(max(outerContour, edgeHighlight), 0.0, 0.62);
    if (totalAlpha < 0.004) discard;

    vec3 color = mix(specColor, darkGlass, outerContour / max(0.001, outerContour + edgeHighlight));
    gl_FragColor = vec4(color, totalAlpha);
  }
`;

const GROUND_HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GROUND_HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    if (uOpacity <= 0.003) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    // Crisp luminous optical projection ring + delicate inner/outer caustic bloom
    float ring = exp(-pow((r - 0.78) / 0.065, 2.0));
    float softBloom = exp(-pow((r - 0.78) / 0.19, 2.0)) * 0.38;
    float innerWash = (1.0 - smoothstep(0.0, 0.78, r)) * 0.14;
    float outerCut = 1.0 - smoothstep(0.92, 1.0, r);
    float alpha = (ring + softBloom + innerWash) * outerCut * uOpacity;
    vec3 col = mix(uColor, vec3(1.0), ring * 0.35);
    gl_FragColor = vec4(col, alpha);
  }
`;

let CORK_TEXTURES = null;

function createCorkTextures() {
  if (CORK_TEXTURES) return CORK_TEXTURES;
  const size = 128;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  cCtx.fillStyle = '#b9834e';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(142, 142, 142)';
  bCtx.fillRect(0, 0, size, size);

  // Subtle deterministic-ish cork grain cells & dark lenticel pores
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = 1.5 + Math.random() * 4.5;
    const ry = 1.0 + Math.random() * 2.5;
    const isLight = Math.random() > 0.45;
    cCtx.fillStyle = isLight ? 'rgba(222, 178, 126, 0.32)' : 'rgba(130, 82, 38, 0.28)';
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();

    const bv = isLight ? 168 : 112;
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (let i = 0; i < 110; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = 1.2 + Math.random() * 3.8;
    const ry = 0.8 + Math.random() * 1.4;
    cCtx.fillStyle = 'rgba(58, 34, 16, 0.52)';
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, (Math.random() - 0.5) * 0.4, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = 'rgb(52, 52, 52)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  CORK_TEXTURES = { map, bumpMap };
  return CORK_TEXTURES;
}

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

  const corkTex = createCorkTextures();

  // Crystal-clear borosilicate glass; depthWrite MUST stay false so transparent
  // pour streams, ripples, and droplets inside the neck remain visible.
  const glassMaterial = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 1.0,
    opacity: 1.0,
    transparent: false,
    roughness: 0.018,
    metalness: 0.0,
    ior: 1.52,
    thickness: 0.38,
    envMapIntensity: 1.65,
    specularIntensity: 1.0,
    specularColor: new THREE.Color(0xffffff),
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    attenuationDistance: 4.0,
    attenuationColor: new THREE.Color(0xe6f6f3),
    side: THREE.FrontSide,
    depthWrite: false
  }));

  const rimMaterial = markShared(new THREE.ShaderMaterial({
    uniforms: {
      uKeyLightColor: { value: new THREE.Color(0xfff5e4) },
      uRimLightColor: { value: new THREE.Color(0xffdfba) },
      uKeyLightDir: { value: new THREE.Vector3(-10, 14, 9).normalize() }
    },
    vertexShader: FRESNEL_VERTEX_SHADER,
    fragmentShader: FRESNEL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide
  }));

  const basePuntMat = markShared(new THREE.MeshBasicMaterial({
    color: 0xe6f6f3,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));

  const bandMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xd4a455,
    roughness: 0.22,
    metalness: 0.85,
    envMapIntensity: 1.8
  }));

  const collarMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xd4a853,
    roughness: 0.22,
    metalness: 0.86,
    envMapIntensity: 1.8
  }));

  const lidMat = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xe2eef8,
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.16,
    transparent: true,
    opacity: 0.84
  }));

  const lockShackleMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xb8c4d0,
    roughness: 0.26,
    metalness: 0.9,
    envMapIntensity: 1.6
  }));

  const lockKeyholeMat = markShared(new THREE.MeshBasicMaterial({
    color: 0x161412
  }));

  const hitMat = markShared(new THREE.MeshBasicMaterial({ visible: false }));

  const corkMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: corkTex.map,
    bumpMap: corkTex.bumpMap,
    bumpScale: 0.03,
    roughness: 0.86,
    metalness: 0.02
  }));

  const capMat = markShared(new THREE.MeshStandardMaterial({
    color: 0xd4a455,
    roughness: 0.22,
    metalness: 0.85,
    envMapIntensity: 1.8
  }));

  const knobMat = markShared(new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.08,
    clearcoat: 1.0,
    envMapIntensity: 2.4
  }));

  BOTTLE_SHARED_MATS = {
    glassMaterial,
    rimMaterial,
    basePuntMat,
    bandMat,
    collarMat,
    lidMat,
    lockShackleMat,
    lockKeyholeMat,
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
  const haloSize = Math.max(1.56, (spec.baseRadius || 0.45) * 3.45);

  const geos = {
    latheGeo: markShared(new THREE.LatheGeometry(points, radialSegments)),
    basePuntGeo: markShared(new THREE.TorusGeometry(spec.baseRadius * 0.88, 0.026, 10, radialSegments === 8 ? 8 : 36)),
    bandGeo: capacity >= 5 ? markShared(new THREE.TorusGeometry(neckR * 1.08, 0.022, 10, segs)) : null,
    targetRingGeo: markShared(new THREE.TorusGeometry(neckR * 1.12, 0.056, 12, radialSegments === 8 ? 8 : 40)),
    collarGeo: markShared(new THREE.TorusGeometry(neckR * 1.07, 0.048, 12, segs)),
    lidGeo: markShared(new THREE.CylinderGeometry(spec.lipRadius * 0.94, spec.lipRadius * 0.90, 0.14, 24)),
    lockBodyGeo: markShared(new THREE.BoxGeometry(0.24, 0.22, 0.09)),
    lockShackleGeo: markShared(new THREE.TorusGeometry(0.085, 0.022, 8, 16, Math.PI)),
    lockKeyholeGeo: markShared(new THREE.CircleGeometry(0.03, 10)),
    haloGeo: markShared(new THREE.PlaneGeometry(haloSize, haloSize * 0.92)),
    hitGeo: markShared(new THREE.CylinderGeometry(spec.haloRadius * 0.94, spec.haloRadius * 0.94, 4.05, 16)),
    corkGeo: markShared(new THREE.CylinderGeometry(sr * 1.05, sr * 0.82, 0.34, 24)),
    capGeo: markShared(new THREE.CylinderGeometry(sr * 1.18, sr * 1.12, 0.14, 24)),
    knobGeo: markShared(new THREE.SphereGeometry(sr * 0.36, 20, 14))
  };

  BOTTLE_GEO_CACHE.set(key, geos);
  return geos;
}

export class BottleMesh {
  static setThemeColors(sunHex, rimHex, sunPos) {
    const mats = getSharedBottleMaterials();
    if (mats?.rimMaterial?.uniforms) {
      if (sunHex !== undefined) mats.rimMaterial.uniforms.uKeyLightColor.value.setHex(sunHex);
      if (rimHex !== undefined) mats.rimMaterial.uniforms.uRimLightColor.value.setHex(rimHex);
      if (Array.isArray(sunPos) && sunPos.length === 3) {
        mats.rimMaterial.uniforms.uKeyLightDir.value.set(sunPos[0], sunPos[1], sunPos[2]).normalize();
      }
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

    // Razor-thin physical Fresnel edge + sun-aligned specular catchlight
    const rimMesh = new THREE.Mesh(geos.latheGeo, mats.rimMaterial);
    rimMesh.scale.set(1.008, 1.001, 1.008);
    rimMesh.renderOrder = 4;
    rimMesh.name = 'glassRim';
    group.add(rimMesh);

    // Subtle crystalline thick-glass punt highlight ring at the base
    const basePunt = new THREE.Mesh(geos.basePuntGeo, mats.basePuntMat);
    basePunt.rotation.x = Math.PI / 2;
    basePunt.position.y = 0.075;
    basePunt.renderOrder = 4;
    basePunt.name = 'glassBasePunt';
    group.add(basePunt);

    // Completed bottle stopper (textured cork + brushed brass cap + crystal knob)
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

    // Physical 3D brass locking clasp & frosted crystal plug (hidden unless locked)
    const lockOverlay = new THREE.Group();
    lockOverlay.visible = false;
    lockOverlay.name = 'lockOverlay';

    const collar = new THREE.Mesh(geos.collarGeo, mats.collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 3.22;
    collar.castShadow = true;
    collar.renderOrder = 5;
    lockOverlay.add(collar);

    const lid = new THREE.Mesh(geos.lidGeo, mats.lidMat);
    lid.position.y = 3.60;
    lid.renderOrder = 5;
    lockOverlay.add(lid);

    const padlockGroup = new THREE.Group();
    padlockGroup.position.set(0, 3.06, neckR + 0.07);
    const lockBody = new THREE.Mesh(geos.lockBodyGeo, mats.collarMat);
    lockBody.castShadow = true;
    lockBody.renderOrder = 5;
    padlockGroup.add(lockBody);

    const lockShackle = new THREE.Mesh(geos.lockShackleGeo, mats.lockShackleMat);
    lockShackle.position.y = 0.105;
    lockShackle.renderOrder = 5;
    padlockGroup.add(lockShackle);

    const lockKeyhole = new THREE.Mesh(geos.lockKeyholeGeo, mats.lockKeyholeMat);
    lockKeyhole.position.set(0, -0.015, 0.047);
    lockKeyhole.renderOrder = 6;
    padlockGroup.add(lockKeyhole);

    lockOverlay.add(padlockGroup);
    group.add(lockOverlay);

    // Grounded optical projection ring (mounted on table/shelf by SceneManager, not inside group)
    const haloMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0x38bdf8) },
        uOpacity: { value: 0.0 }
      },
      vertexShader: GROUND_HALO_VERTEX_SHADER,
      fragmentShader: GROUND_HALO_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Mesh(geos.haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.renderOrder = 2;
    // Provide compatible .material.color / .material.opacity accessors
    halo.material.color = haloMat.uniforms.uColor.value;
    Object.defineProperty(halo.material, 'opacity', {
      get: () => haloMat.uniforms.uOpacity.value,
      set: (v) => { haloMat.uniforms.uOpacity.value = v; }
    });
    halo.name = 'selectionHalo';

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
