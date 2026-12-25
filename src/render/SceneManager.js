// Three.js Core Scene, Matched PMREM Glass Reflections, Sparkles, Cork Bounce & Drag-to-Pour

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BottleMesh } from './BottleMesh.js';
import { LiquidMesh } from './LiquidMesh.js';
import { PourAnimator } from './PourAnimator.js';
import { BackgroundManager, ENV_THEMES } from './BackgroundManager.js';

const GROUND_DECAL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GROUND_DECAL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uShadowColor;
  uniform float uShadowOpacity;
  uniform float uShadowScale;
  uniform vec3 uCausticColor;
  uniform float uCausticOpacity;
  uniform vec2 uCausticOffset;
  uniform float uCausticAngle;
  uniform float uCausticScale;
  uniform vec3 uHaloColor;
  uniform float uHaloOpacity;
  uniform float uSlosh;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;

    // Hard-free smooth fade before decal quad boundary so no rectangular edge can ever appear
    float edgeX = 1.0 - smoothstep(0.76, 0.98, abs(p.x));
    float edgeY = 1.0 - smoothstep(0.76, 0.98, abs(p.y));
    float quadFade = edgeX * edgeY;

    // 1. Soft ambient contact shadow directly beneath the bottle base
    vec2 sp = p / max(0.35, uShadowScale);
    sp.y *= 1.12;
    float sr = length(sp);
    float shadowFalloff = (1.0 - smoothstep(0.06, 0.56, sr));
    float sCore = (1.0 - smoothstep(0.0, 0.32, sr)) * 0.50;
    float sA = clamp((shadowFalloff * 0.64 + sCore) * uShadowOpacity * quadFade, 0.0, 0.78);

    // 2. Sun-rotated dual-effect stained-glass caustic (darkened perimeter + crisp luminous crescent)
    float cDarkA = 0.0;
    vec3 cBrightRGB = vec3(0.0);
    if (uCausticOpacity > 0.004) {
      vec2 cp = (p - uCausticOffset) / max(0.35, uCausticScale);
      float ca = cos(-uCausticAngle);
      float sa = sin(-uCausticAngle);
      vec2 rc = mat2(ca, -sa, sa, ca) * cp;
      // Elongate softly along sun ray direction
      rc.x *= 0.92;
      rc.y *= 1.28;
      // Gentle living shimmer from slosh / pouring
      rc.x += sin(uTime * 6.5 + rc.y * 5.0) * (uSlosh * 0.08);
      float cr = length(rc);

      // Subtle refracted shadow rim so caustics read crisply on bright marble
      float perimRing = exp(-pow((cr - 0.44) / 0.11, 2.0)) * smoothstep(-0.30, 0.20, -rc.x);
      cDarkA = perimRing * uCausticOpacity * 0.18 * quadFade;

      // Focused luminous caustic lens core & sharp crescent filaments (no muddy puddle fill)
      float focal = exp(-pow(length(rc - vec2(0.14, 0.0)) / 0.16, 2.0));
      float crescent = exp(-pow((cr - 0.32) / 0.068, 2.0)) * smoothstep(-0.14, 0.34, rc.x);
      float filament = exp(-pow((cr - 0.45) / 0.038, 2.0)) * smoothstep(0.04, 0.44, rc.x) * 0.48;
      float outerFade = 1.0 - smoothstep(0.50, 0.72, cr);
      float cMask = (focal * 0.52 + crescent * 0.62 + filament) * outerFade * uCausticOpacity * quadFade;
      vec3 cTint = mix(uCausticColor, vec3(1.0, 0.98, 0.92), clamp(focal * 0.55 + filament * 0.40, 0.0, 0.85));
      cBrightRGB = cTint * cMask * 1.15;
    }

    // 3. Grounded optical selection / hint halo ring
    vec3 hBrightRGB = vec3(0.0);
    if (uHaloOpacity > 0.004) {
      vec2 hp = p;
      hp.y *= 1.06;
      float hr = length(hp);
      float ring = exp(-pow((hr - 0.49) / 0.044, 2.0));
      float softBloom = exp(-pow((hr - 0.49) / 0.12, 2.0)) * 0.36;
      float innerWash = (1.0 - smoothstep(0.0, 0.49, hr)) * 0.12;
      float outerCut = 1.0 - smoothstep(0.62, 0.76, hr);
      float hAlpha = (ring + softBloom + innerWash) * outerCut * uHaloOpacity * quadFade;
      hBrightRGB = mix(uHaloColor, vec3(1.0), ring * 0.35) * hAlpha;
    }

    // Premultiplied custom blend: final = outRGB + dst * (1 - outAlpha)
    float darkAlpha = clamp(sA + cDarkA * (1.0 - sA), 0.0, 0.85);
    vec3 darkRGB = uShadowColor * sA + (uShadowColor * 0.55) * cDarkA * (1.0 - sA);
    vec3 outRGB = darkRGB + cBrightRGB + hBrightRGB;

    if (darkAlpha < 0.003 && dot(outRGB, vec3(1.0)) < 0.003) discard;
    gl_FragColor = vec4(outRGB, darkAlpha);
  }
`;

const ENV_DOME_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ENV_DOME_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uPhoto;
  uniform vec3 uTopColor;
  uniform vec3 uFloorColor;
  varying vec2 vUv;

  void main() {
    // Seamless horizontal mirror wrap across the dome seam
    float u = vUv.x < 0.5 ? vUv.x * 2.0 : (1.0 - vUv.x) * 2.0;
    float v = vUv.y;
    vec3 photo = texture2D(uPhoto, vec2(clamp(u, 0.002, 0.998), clamp(v, 0.002, 0.998))).rgb;

    // Decode sRGB to linear for true HDR luminance lift
    vec3 lin = pow(max(photo, vec3(0.0)), vec3(2.2));
    float luma = dot(lin, vec3(0.2126, 0.7152, 0.0722));
    float hdrLift = pow(max(0.0, luma - 0.62) / 0.38, 2.2) * 5.0;
    lin *= (0.85 + hdrLift);

    // Smooth zenith / nadir pole blending into harmonized theme colors
    float topBlend = smoothstep(0.76, 0.98, v);
    float floorBlend = 1.0 - smoothstep(0.02, 0.24, v);
    lin = mix(lin, uTopColor, topBlend * 0.72);
    lin = mix(lin, uFloorColor, floorBlend * 0.80);

    gl_FragColor = vec4(lin, 1.0);
  }
`;

const REFLECTION_VERTEX_SHADER = /* glsl */ `
  uniform mat4 uReflMatrix;
  varying vec4 vReflCoord;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vReflCoord = uReflMatrix * wp;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const REFLECTION_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uReflTex;
  uniform sampler2D uDistortionMap;
  uniform float uReflectivity;
  uniform float uRoughness;
  varying vec4 vReflCoord;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    if (uReflectivity <= 0.004 || vReflCoord.w <= 0.001) discard;
    vec2 projUv = (vReflCoord.xy / vReflCoord.w) * 0.5 + 0.5;
    vec2 dist = (texture2D(uDistortionMap, vWorldPos.xz * 0.42).rg - 0.5) * 2.0;
    float distStrength = 0.004 + uRoughness * 0.022;
    vec2 sampleUv = clamp(projUv + dist * distStrength, vec2(0.002), vec2(0.998));

    // Tiny 3-tap horizontal blur scaled by tabletop roughness
    float tap = (0.0015 + uRoughness * 0.006);
    vec4 c0 = texture2D(uReflTex, sampleUv);
    vec4 c1 = texture2D(uReflTex, clamp(sampleUv + vec2(tap, 0.0), vec2(0.002), vec2(0.998)));
    vec4 c2 = texture2D(uReflTex, clamp(sampleUv - vec2(tap, 0.0), vec2(0.002), vec2(0.998)));
    vec4 refl = c0 * 0.5 + (c1 + c2) * 0.25;

    // Fade softly with distance from the bottle line (z = 0)
    float zFade = 1.0 - smoothstep(0.15, 3.8, abs(vWorldPos.z - 0.1));
    float xFade = 1.0 - smoothstep(11.0, 17.5, abs(vWorldPos.x));
    float alpha = refl.a * zFade * xFade * uReflectivity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(refl.rgb, alpha);
  }
`;

let SOFT_AO_TEXTURE = null;
function createSoftAoTexture() {
  if (SOFT_AO_TEXTURE) return SOFT_AO_TEXTURE;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.04, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0.0, 'rgba(6, 9, 16, 0.42)');
  grad.addColorStop(0.48, 'rgba(6, 9, 16, 0.18)');
  grad.addColorStop(1.0, 'rgba(6, 9, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  SOFT_AO_TEXTURE = tex;
  return tex;
}

const TABLE_DISTORTION_CACHE = new Map();
function getTableDistortionTexture(themeId = 'kitchen') {
  if (TABLE_DISTORTION_CACHE.has(themeId)) return TABLE_DISTORTION_CACHE.get(themeId);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * tau;
      let dx = 0;
      let dy = 0;
      if (themeId === 'zen') {
        dx = Math.sin(nx * 5.0 + Math.cos(ny * 4.0) * 1.1) * 0.65 + Math.cos(ny * 8.0) * 0.25;
        dy = Math.cos(ny * 6.0 + Math.sin(nx * 3.0) * 0.8) * 0.65;
      } else if (themeId === 'greenhouse') {
        dx = Math.sin(ny * 12.0 + Math.sin(nx * 2.0) * 0.5) * 0.35;
        dy = Math.cos(ny * 6.0) * 0.55;
      } else {
        dx = Math.sin(nx * 2.0 + ny * 3.0) * 0.28;
        dy = Math.cos(ny * 2.0 - nx * 2.0) * 0.28;
      }
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(128 + dx * 60);
      img.data[idx + 1] = Math.round(128 + dy * 60);
      img.data[idx + 2] = 255;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  TABLE_DISTORTION_CACHE.set(themeId, tex);
  return tex;
}

function isBottleDataComplete(segments, capacity = 4) {
  if (!segments || segments.length !== capacity) return false;
  const firstColor = segments[0].colorId;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].isMystery && !segments[i].isRevealed) return false;
    if (segments[i].colorId !== firstColor) return false;
  }
  return true;
}

const SHELF_TEXTURE_CACHE = new Map();

function getShelfTextures(themeId, baseColorHex) {
  if (SHELF_TEXTURE_CACHE.has(themeId)) return SHELF_TEXTURE_CACHE.get(themeId);

  const width = 512;
  const height = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d');

  const base = new THREE.Color(baseColorHex);
  const rBase = Math.round(base.r * 255);
  const gBase = Math.round(base.g * 255);
  const bBase = Math.round(base.b * 255);

  cCtx.fillStyle = `rgb(${rBase}, ${gBase}, ${bBase})`;
  cCtx.fillRect(0, 0, width, height);
  bCtx.fillStyle = 'rgb(128, 128, 128)';
  bCtx.fillRect(0, 0, width, height);
  rCtx.fillStyle = 'rgb(118, 118, 118)';
  rCtx.fillRect(0, 0, width, height);

  if (themeId === 'zen') {
    // Rich honed dark slate strata & subtle quartz flecks
    for (let y = 0; y < height; y += 2) {
      const wave = Math.sin(y * 0.09) * 14 + Math.cos(y * 0.27) * 7 + (Math.random() - 0.5) * 12;
      const shade = Math.max(-28, Math.min(28, Math.round(wave)));
      cCtx.fillStyle = `rgba(${shade > 0 ? 195 : 8}, ${shade > 0 ? 220 : 12}, ${shade > 0 ? 228 : 16}, ${Math.abs(shade) / 86})`;
      cCtx.fillRect(0, y, width, 2);
      const bv = Math.max(70, Math.min(190, 128 + shade * 2.4));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, width, 2);
      const rv = Math.max(72, Math.min(196, 128 - shade * 2.2));
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, width, 2);
    }
    for (let i = 0; i < 620; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const w = 18 + Math.random() * 58;
      const bright = Math.random() > 0.46;
      cCtx.fillStyle = bright ? 'rgba(210,235,240,0.09)' : 'rgba(0,0,0,0.16)';
      cCtx.fillRect(x, y, w, 1.8);
      rCtx.fillStyle = bright ? 'rgba(72,72,72,0.5)' : 'rgba(192,192,192,0.52)';
      rCtx.fillRect(x, y, w, 1.8);
    }
  } else {
    // Warm natural wood grain (oak/walnut) with satin varnish vs matte pore roughness
    for (let y = 0; y < height; y++) {
      const primary = Math.sin(y * 0.14) * 12;
      const secondary = Math.sin(y * 0.43 + 1.1) * 5;
      const grain = primary + secondary;
      const alpha = Math.min(0.22, Math.abs(grain) / 90);
      cCtx.fillStyle = grain > 0 ? `rgba(255, 224, 178, ${alpha})` : `rgba(24, 12, 4, ${alpha * 1.1})`;
      cCtx.fillRect(0, y, width, 1);

      const bv = Math.max(70, Math.min(190, Math.round(128 + grain * 2.2)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, width, 1);

      const rv = Math.max(78, Math.min(182, Math.round(108 - grain * 2.4)));
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, width, 1);
    }
    // Long flowing wood fibers
    cCtx.lineWidth = 1.4;
    bCtx.lineWidth = 1.2;
    rCtx.lineWidth = 1.3;
    for (let i = 0; i < 65; i++) {
      const y0 = Math.random() * height;
      const amp = 2 + Math.random() * 5;
      const freq = 0.008 + Math.random() * 0.014;
      const dark = Math.random() > 0.35;
      cCtx.strokeStyle = dark ? 'rgba(28,14,6,0.16)' : 'rgba(255,228,196,0.09)';
      bCtx.strokeStyle = dark ? 'rgba(90,90,90,0.35)' : 'rgba(170,170,170,0.3)';
      rCtx.strokeStyle = dark ? 'rgba(176,176,176,0.48)' : 'rgba(80,80,80,0.38)';
      cCtx.beginPath();
      bCtx.beginPath();
      rCtx.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const y = y0 + Math.sin(x * freq + i) * amp;
        if (x === 0) {
          cCtx.moveTo(x, y);
          bCtx.moveTo(x, y);
          rCtx.moveTo(x, y);
        } else {
          cCtx.lineTo(x, y);
          bCtx.lineTo(x, y);
          rCtx.lineTo(x, y);
        }
      }
      cCtx.stroke();
      bCtx.stroke();
      rCtx.stroke();
    }
  }

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.repeat.set(2, 1);
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(2, 1);
  bumpTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(2, 1);
  roughTex.needsUpdate = true;

  const bundle = { map: colorTex, bumpMap: bumpTex, roughnessMap: roughTex };
  SHELF_TEXTURE_CACHE.set(themeId, bundle);
  return bundle;
}

function createMoteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.48)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const THEME_MOTE_COLORS = {
  kitchen: 0xffe4a3,
  zen: 0x99f6e4,
  greenhouse: 0xfef08a
};

const MOTE_COUNT = 36;
const SPARKLE_GEO = new THREE.OctahedronGeometry(0.065, 0);
const BUBBLE_GEO = new THREE.SphereGeometry(0.015, 6, 6);
const MAX_SPARKLES = 128;
const MAX_BUBBLES = 96; // 16 bottles * 6 bubbles

const _instDummy = new THREE.Object3D();
const _instColor = new THREE.Color();
const _localPos = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);

export class SceneManager {
  constructor(canvasContainer) {
    this.container = canvasContainer;
    this.scene = new THREE.Scene();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    this.renderer = null;

    this.bottles = [];
    this.sparkles = [];
    this.sparkleMesh = null;
    this.bubbleMesh = null;
    this.ambientMotes = null;
    this.moteSeeds = [];
    this.shadowsDirty = true;
    this.reflectionDirty = true;
    this.corkBounces = [];
    this.shimmerFlashes = [];
    this.shakes = [];
    this.lights = {};
    this.tableMesh = null;
    this.reflectionMesh = null;
    this.reflectionRT = null;
    this.reflectionCamera = new THREE.PerspectiveCamera();
    this.reflMatrix = new THREE.Matrix4();
    this.lastLookY = 2.35;
    this.composer = null;
    this.bloomPass = null;
    this.isMobile = w < 768;
    this.shelfGroup = null;
    this.shelfMaterials = null;
    this.currentEnvTheme = ENV_THEMES[0];
    this.currentRows = 1;
    this.maxRowY = 0;
    this.shelfHalfWidth = 6.5;
    this.lastShelfLayoutKey = '';
    this.canvasRect = null;
    this.pageHidden = typeof document !== 'undefined' ? document.hidden : false;
    this.animClock = new THREE.Clock();
    this.envCache = new Map();
    this.pmrem = null;
    this.causticOffset = new THREE.Vector2(0.32, -0.18);
    this.causticAngle = Math.atan2(-0.18, 0.32);
    this.pourAnimator = null;
    this.backgroundManager = new BackgroundManager();

    this.reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    this.reducedMotion = Boolean(this.reducedMotionQuery && this.reducedMotionQuery.matches);
    if (this.reducedMotionQuery && this.reducedMotionQuery.addEventListener) {
      this.reducedMotionQuery.addEventListener('change', (e) => {
        this.reducedMotion = e.matches;
        if (this.pourAnimator) this.pourAnimator.setReducedMotion(this.reducedMotion);
        if (this.ambientMotes) this.ambientMotes.visible = !this.reducedMotion;
        this.configurePostProcessing();
      });
    }

    this.selectedBottleIndex = null;
    this.draggingBottle = null;
    this.hoveredTargetIndex = null;
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.dragIntersect = new THREE.Vector3();
    this.dragPrevX = 0;
    this.bottleCapacity = 4;
    this.hintTimer = null;
    this.hintIndices = new Set();

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    this.initRenderer();
    this.initLights();
    this.initTable();
    this.initPlanarReflection();
    this.initInstancedPools();
    this.initAmbientMotes();
    this.configurePostProcessing();

    this.pourAnimator = new PourAnimator(this.scene);
    this.pourAnimator.setReducedMotion(this.reducedMotion);
    this.backgroundManager.updateCoverAspect(this.scene, w, h);
    const initialTheme = this.backgroundManager.applyTheme(0, this.scene, this.lights, (t, tex) => {
      this.applyStudioEnvironment(t, tex?.userData?.sourceImage || null);
    });
    this.applyStudioEnvironment(initialTheme);

    window.addEventListener('resize', () => this.onWindowResize());
    document.addEventListener('visibilitychange', () => {
      this.pageHidden = document.hidden;
      if (!this.pageHidden) {
        // Reset clock delta on resume so animations never jump after tab switch
        this.animClock.getDelta();
      }
    });
    this.updateCanvasRect();
    this.startAnimationLoop();
  }

  initRenderer() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.isMobile = w < 768;
    BottleMesh.setQualityTier(this.isMobile);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.transmissionResolutionScale = this.isMobile ? 0.5 : 0.85;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.localClippingEnabled = true;

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();

    this.container.appendChild(this.renderer.domElement);
  }

  configurePostProcessing() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const wantBloom = !this.isMobile && this.renderer.capabilities.isWebGL2 && !this.reducedMotion;

    if (!wantBloom) {
      if (this.composer) {
        this.composer.renderTarget1?.dispose();
        this.composer.renderTarget2?.dispose();
        this.composer = null;
        this.bloomPass = null;
      }
      return;
    }

    if (this.composer) {
      this.composer.setSize(w, h);
      if (this.bloomPass) {
        this.bloomPass.setSize(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
      }
      return;
    }

    try {
      const dpr = Math.min(window.devicePixelRatio, 2);
      const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)), {
        type: THREE.HalfFloatType,
        samples: 4
      });
      const composer = new EffectComposer(this.renderer, rt);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5))),
        0.16,
        0.35,
        1.22
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
    } catch (err) {
      console.warn('Selective bloom disabled:', err);
      this.composer = null;
      this.bloomPass = null;
    }
  }

  initPlanarReflection() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const rw = Math.max(128, Math.round(w * 0.35));
    const rh = Math.max(128, Math.round(h * 0.35));

    this.reflectionRT = new THREE.WebGLRenderTarget(rw, rh, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true
    });

    const reflGeo = new THREE.PlaneGeometry(36, 18);
    const reflMat = new THREE.ShaderMaterial({
      uniforms: {
        uReflTex: { value: this.reflectionRT.texture },
        uReflMatrix: { value: this.reflMatrix },
        uDistortionMap: { value: getTableDistortionTexture('kitchen') },
        uReflectivity: { value: 0.30 },
        uRoughness: { value: 0.14 }
      },
      vertexShader: REFLECTION_VERTEX_SHADER,
      fragmentShader: REFLECTION_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false
    });

    this.reflectionMesh = new THREE.Mesh(reflGeo, reflMat);
    this.reflectionMesh.rotation.x = -Math.PI / 2;
    this.reflectionMesh.position.y = 0.006;
    this.reflectionMesh.renderOrder = 0;
    this.scene.add(this.reflectionMesh);
    this.reflectionDirty = true;
  }

  renderPlanarReflection() {
    if (!this.reflectionRT || !this.reflectionMesh || this.currentRows > 1 || this.bottles.length === 0) return;

    this.reflectionCamera.fov = this.camera.fov;
    this.reflectionCamera.aspect = this.camera.aspect;
    this.reflectionCamera.near = this.camera.near;
    this.reflectionCamera.far = this.camera.far;
    this.reflectionCamera.position.set(this.camera.position.x, -this.camera.position.y, this.camera.position.z);
    this.reflectionCamera.up.set(0, 1, 0);
    this.reflectionCamera.lookAt(0, -this.lastLookY, 0);
    this.reflectionCamera.updateMatrixWorld();
    this.reflectionCamera.updateProjectionMatrix();
    this.reflMatrix.multiplyMatrices(this.reflectionCamera.projectionMatrix, this.reflectionCamera.matrixWorldInverse);

    const prevBg = this.scene.background;
    const prevTarget = this.renderer.getRenderTarget();
    const prevClearAlpha = this.renderer.getClearAlpha();
    const prevShadowNeeds = this.renderer.shadowMap.needsUpdate;
    const hidden = [];
    const hideTemp = (obj) => {
      if (obj && obj.visible) {
        obj.visible = false;
        hidden.push(obj);
      }
    };

    this.scene.background = null;
    hideTemp(this.tableMesh);
    hideTemp(this.reflectionMesh);
    hideTemp(this.ambientMotes);
    for (let i = 0; i < this.bottles.length; i++) {
      const b = this.bottles[i];
      hideTemp(b.groundDecal);
      // Skip glassMesh transmission pass so planar reflection stays ultra-fast
      hideTemp(b.glassMesh);
    }

    this.renderer.shadowMap.needsUpdate = false;
    this.renderer.setRenderTarget(this.reflectionRT);
    this.renderer.setClearAlpha(0);
    this.renderer.clear();
    this.renderer.render(this.scene, this.reflectionCamera);
    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearAlpha(prevClearAlpha);
    this.renderer.shadowMap.needsUpdate = prevShadowNeeds;

    this.scene.background = prevBg;
    for (let i = 0; i < hidden.length; i++) {
      hidden[i].visible = true;
    }
    this.reflectionDirty = false;
  }

  markShadowsDirty() {
    this.shadowsDirty = true;
    this.reflectionDirty = true;
  }

  initInstancedPools() {
    // Refractive dark-cored micro-bubbles with crisp overhead Fresnel glint
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.04,
      metalness: 0.10
    });
    bubbleMat.customProgramCacheKey = () => 'aquasort-bubble-v2';
    bubbleMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          vec3 bV = normalize(vViewPosition);
          vec3 bN = normalize(normal);
          float bNdotV = clamp(abs(dot(bN, bV)), 0.0, 1.0);
          float bFresnel = pow(1.0 - bNdotV, 2.6);
          float bGlint = pow(max(0.0, dot(bN, normalize(vec3(-0.35, 0.72, 0.60)))), 18.0);
          vec3 bTint = diffuseColor.rgb * 0.42;
          outgoingLight = mix(bTint, vec3(0.95, 0.98, 1.0), clamp(bFresnel * 0.82 + bGlint * 1.1, 0.0, 1.0));
        }
        #include <opaque_fragment>`
      );
    };
    this.bubbleMesh = new THREE.InstancedMesh(BUBBLE_GEO, bubbleMat, MAX_BUBBLES);
    this.bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bubbleMesh.frustumCulled = false;
    this.bubbleMesh.renderOrder = 2;
    this.bubbleMesh.count = 0;
    this.scene.add(this.bubbleMesh);

    const sparkleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sparkleMesh = new THREE.InstancedMesh(SPARKLE_GEO, sparkleMat, MAX_SPARKLES);
    this.sparkleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkleMesh.frustumCulled = false;
    this.sparkleMesh.renderOrder = 8;
    this.sparkleMesh.count = 0;
    this.scene.add(this.sparkleMesh);
  }

  initAmbientMotes() {
    const positions = new Float32Array(MOTE_COUNT * 3);
    this.moteSeeds = [];
    for (let i = 0; i < MOTE_COUNT; i++) {
      const bx = (Math.random() - 0.5) * 20;
      const by = Math.random() * 12 - 0.5;
      const bz = -3.5 - Math.random() * 5.5;
      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;
      this.moteSeeds.push({
        bx,
        by,
        bz,
        speedX: 0.18 + Math.random() * 0.25,
        speedY: 0.22 + Math.random() * 0.30,
        phase: Math.random() * Math.PI * 2,
        ampX: 0.55 + Math.random() * 0.65,
        ampY: 0.45 + Math.random() * 0.6
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: THEME_MOTE_COLORS.kitchen,
      map: createMoteTexture(),
      size: 0.28,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.ambientMotes = new THREE.Points(geo, mat);
    this.ambientMotes.frustumCulled = false;
    this.ambientMotes.renderOrder = -1;
    this.ambientMotes.visible = !this.reducedMotion;
    this.scene.add(this.ambientMotes);
  }

  cycleBackground() {
    const theme = this.backgroundManager.nextTheme(this.scene, this.lights, (t, tex) => {
      this.applyStudioEnvironment(t, tex?.userData?.sourceImage || null);
    });
    this.applyStudioEnvironment(theme);
    return theme;
  }

  setRandomBackground() {
    const theme = this.backgroundManager.randomize(this.scene, this.lights, (t, tex) => {
      this.applyStudioEnvironment(t, tex?.userData?.sourceImage || null);
    });
    this.applyStudioEnvironment(theme);
    return theme;
  }

  /**
   * Builds & caches a photo-derived PMREM environment harmonized with the active background
   */
  applyStudioEnvironment(theme = ENV_THEMES[0], sourceImage = null) {
    if (!this.pmrem) return;
    this.currentEnvTheme = theme || ENV_THEMES[0];
    const t = this.currentEnvTheme;
    const sunPos = Array.isArray(t.sunPosition) && t.sunPosition.length === 3 ? t.sunPosition : [-12, 13, 3.5];
    const rimPos = Array.isArray(t.rimPosition) && t.rimPosition.length === 3 ? t.rimPosition : [9, 8, -5];

    BottleMesh.setThemeColors(t.sunColor, t.rimColor, sunPos, rimPos);
    LiquidMesh.setSunDirection(sunPos);

    if (this.tableMesh?.material) {
      this.tableMesh.material.color.setHex(t.shadowColor ?? 0x080d18);
      this.tableMesh.material.opacity = t.shadowOpacity ?? 0.26;
    }

    // Project caustics away from the active theme's real sun/window vector (in normalized decal space)
    const dirLen = Math.hypot(sunPos[0], sunPos[2]) || 1;
    this.causticOffset.set((-sunPos[0] / dirLen) * 0.24, (-sunPos[2] / dirLen) * 0.14);
    this.causticAngle = Math.atan2(this.causticOffset.y, this.causticOffset.x);

    const id = t.id || 'kitchen';
    const reflectivity = t.tableReflectivity ?? 0.28;
    if (this.reflectionMesh?.material?.uniforms) {
      this.reflectionMesh.material.uniforms.uReflectivity.value = reflectivity;
      this.reflectionMesh.material.uniforms.uRoughness.value = t.tableRoughness ?? 0.18;
      this.reflectionMesh.material.uniforms.uDistortionMap.value = getTableDistortionTexture(id);
      this.reflectionMesh.visible = this.currentRows <= 1;
    }

    const sColor = new THREE.Color(t.shadowColor ?? 0x080d18);
    this.bottles.forEach((b) => {
      if (b.groundDecal?.material?.uniforms) {
        const u = b.groundDecal.material.uniforms;
        u.uShadowColor.value.copy(sColor);
        u.uCausticOffset.value.copy(this.causticOffset);
        u.uCausticAngle.value = this.causticAngle;
      }
    });

    if (this.ambientMotes) {
      const moteHex = THEME_MOTE_COLORS[id] ?? THEME_MOTE_COLORS.kitchen;
      this.ambientMotes.material.color.setHex(moteHex);
    }
    this.updateShelfTheme(t);
    this.reflectionDirty = true;

    const cacheKey = sourceImage ? `${id}_photo_hdr` : `${id}_fallback`;
    if (this.envCache.has(cacheKey)) {
      this.scene.environment = this.envCache.get(cacheKey).texture;
      return;
    }

    const c = t.envColors || {
      shell: 0x162033,
      left: 0xffffff,
      right: 0xfff1d6,
      top: 0xffffff,
      rear: 0xbae6fd,
      floor: 0x334155
    };

    const envScene = new THREE.Scene();
    const tempTextures = [];

    if (sourceImage) {
      // HDR-lifted panoramic dome derived directly from the active photograph (0 ms/frame after bake)
      const envCanvas = document.createElement('canvas');
      envCanvas.width = 512;
      envCanvas.height = 256;
      const eCtx = envCanvas.getContext('2d');
      eCtx.drawImage(sourceImage, 0, 0, 512, 256);

      const envPhotoTex = new THREE.CanvasTexture(envCanvas);
      envPhotoTex.minFilter = THREE.LinearFilter;
      envPhotoTex.magFilter = THREE.LinearFilter;
      envPhotoTex.needsUpdate = true;
      tempTextures.push(envPhotoTex);

      const domeGeo = new THREE.SphereGeometry(20, 32, 16);
      const domeMat = new THREE.ShaderMaterial({
        uniforms: {
          uPhoto: { value: envPhotoTex },
          uTopColor: { value: new THREE.Color(c.top).convertSRGBToLinear() },
          uFloorColor: { value: new THREE.Color(c.floor).convertSRGBToLinear() }
        },
        vertexShader: ENV_DOME_VERTEX_SHADER,
        fragmentShader: ENV_DOME_FRAGMENT_SHADER,
        side: THREE.BackSide
      });
      envScene.add(new THREE.Mesh(domeGeo, domeMat));
    } else {
      const roomGeo = new THREE.BoxGeometry(24, 18, 24);
      const roomMat = new THREE.MeshBasicMaterial({ color: c.shell, side: THREE.BackSide });
      envScene.add(new THREE.Mesh(roomGeo, roomMat));
    }

    const addSoftbox = (color, intensity, pos, rot, size) => {
      const geo = new THREE.PlaneGeometry(size[0], size[1]);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(mesh);
    };

    if (Array.isArray(t.pmremHotspots) && t.pmremHotspots.length > 0) {
      t.pmremHotspots.forEach((h) => addSoftbox(h.color, h.intensity, h.pos, h.rot, h.size));
    } else {
      addSoftbox(c.left, 2.8, [-9.5, 2.5, 3.5], [0, Math.PI / 2.2, 0], [2.4, 12]);
      addSoftbox(c.right, 2.25, [9.5, 2.0, 2.8], [0, -Math.PI / 2.2, 0], [2.0, 11]);
      addSoftbox(c.top, 1.9, [0, 8.6, 2.0], [Math.PI / 2, 0, 0], [10, 4.5]);
      addSoftbox(c.rear, 2.15, [-2.5, 4.0, -10.5], [0, 0, 0], [12, 3.0]);
      addSoftbox(c.floor, 0.55, [0, -8.5, 0], [-Math.PI / 2, 0, 0], [18, 18]);
    }

    const rt = this.pmrem.fromScene(envScene, 0.015);
    this.envCache.set(cacheKey, rt);
    this.scene.environment = rt.texture;

    envScene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    tempTextures.forEach((tex) => tex.dispose());
  }

  initLights() {
    const ambient = new THREE.AmbientLight(0xfff1e0, 0.16);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xfff8ee, 0x7a6a58, 0.70);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5e4, 2.35);
    sun.position.set(-12, 13, 3.5);
    sun.castShadow = true;
    const shadowSize = this.isMobile ? 1024 : 2048;
    sun.shadow.mapSize.width = shadowSize;
    sun.shadow.mapSize.height = shadowSize;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 45;
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -12;
    sun.shadow.radius = 2.8;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xffdfba, 0.85);
    rim.position.set(9, 9, -6);
    this.scene.add(rim);

    this.lights = { ambient, hemi, sun, rim };
  }

  initTable() {
    const tableGeo = new THREE.PlaneGeometry(40, 30);
    const tableMat = new THREE.ShadowMaterial({
      color: 0x080d18,
      opacity: 0.26
    });
    this.tableMesh = new THREE.Mesh(tableGeo, tableMat);
    this.tableMesh.rotation.x = -Math.PI / 2;
    this.tableMesh.position.y = 0.0;
    this.tableMesh.receiveShadow = true;
    this.scene.add(this.tableMesh);
  }

  clearHint() {
    if (this.hintTimer) {
      clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
    this.hintIndices.forEach((idx) => {
      const b = this.bottles[idx];
      if (!b) return;
      b.halo.material.color.setHex(0x38bdf8);
      b.halo.material.opacity = b.index === this.selectedBottleIndex ? 0.52 : 0.0;
    });
    this.hintIndices.clear();
  }

  clearSparkles() {
    this.sparkles = [];
    if (this.sparkleMesh) {
      this.sparkleMesh.count = 0;
    }
  }

  spawnSparkles(origin, colors = [0xfbbf24, 0xffffff], count = 24) {
    if (!this.sparkleMesh) return;
    for (let i = 0; i < count; i++) {
      if (this.sparkles.length >= MAX_SPARKLES) {
        this.sparkles.shift();
      }
      const colorHex = colors[i % colors.length];
      const theta = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 2.4;
      const vy = 2.0 + Math.random() * 2.8;
      const baseScale = 0.65 + Math.random() * 0.9;

      this.sparkles.push({
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx: Math.cos(theta) * speed,
        vy,
        vz: Math.sin(theta) * speed * 0.6 + 0.35,
        rx: 0,
        ry: 0,
        rotSpeed: (Math.random() - 0.5) * 9,
        baseScale,
        colorHex,
        age: 0,
        life: 0.72 + Math.random() * 0.32
      });
    }
  }

  celebrateBottleComplete(index, colorHex = '#fbbf24') {
    const bottle = this.bottles[index];
    if (!bottle) return;

    if (bottle.colorTargetRing) {
      bottle.colorTargetRing.visible = false;
    }

    if (bottle.stopper) {
      bottle.stopper.visible = true;
      if (this.reducedMotion) {
        bottle.stopper.position.y = 3.55;
      } else {
        bottle.stopper.position.y = 4.45;
        this.corkBounces = this.corkBounces.filter((c) => c.bottle !== bottle);
        this.corkBounces.push({ bottle, elapsed: 0, duration: 0.44 });
      }
    }

    if (!this.reducedMotion) {
      bottle.liquid.triggerSlosh(0.24);
      const burstOrigin = new THREE.Vector3(bottle.basePos.x, bottle.basePos.y + 3.85, bottle.basePos.z + 0.15);
      this.spawnSparkles(burstOrigin, [0xfbbf24, 0xfef08a, new THREE.Color(colorHex).getHex(), 0xffffff], 26);
    }

    // Golden halo flash
    bottle.halo.material.color.setHex(0xfbbf24);
    bottle.halo.material.opacity = 0.85;
    this.shimmerFlashes = this.shimmerFlashes.filter((f) => f.bottle !== bottle);
    this.shimmerFlashes.push({ bottle, elapsed: 0, duration: 0.65 });
  }

  celebrateMysteryReveal(bottleIdx, layerIdx, colorHex, emissiveHex) {
    const bottle = this.bottles[bottleIdx];
    if (!bottle) return;
    bottle.liquid.triggerRevealAnimation(layerIdx, colorHex, emissiveHex, this.reducedMotion);
    if (!this.reducedMotion) {
      bottle.liquid.triggerSlosh(0.16);
      const layerY = bottle.basePos.y + bottle.liquid.baseY + (layerIdx + 0.5) * bottle.liquid.layerHeight;
      const origin = new THREE.Vector3(bottle.basePos.x, layerY, bottle.basePos.z + 0.45);
      this.spawnSparkles(origin, [0xfbbf24, 0xfef08a, new THREE.Color(colorHex).getHex(), 0xffffff], 16);
    }
  }

  unlockBottleVisual(index) {
    const bottle = this.bottles[index];
    if (!bottle) return;
    if (bottle.lockOverlay) {
      bottle.lockOverlay.visible = false;
    }
    if (!this.reducedMotion) {
      bottle.liquid.triggerSlosh(0.28);
      const origin = new THREE.Vector3(bottle.basePos.x, bottle.basePos.y + 3.22, bottle.basePos.z + 0.2);
      this.spawnSparkles(origin, [0x38bdf8, 0xfbbf24, 0xe0f2fe, 0xffffff], 22);
    }
    bottle.halo.material.color.setHex(0x38bdf8);
    bottle.halo.material.opacity = 0.82;
    this.shimmerFlashes = this.shimmerFlashes.filter((f) => f.bottle !== bottle);
    this.shimmerFlashes.push({ bottle, elapsed: 0, duration: 0.65 });
  }

  setBottleLocked(index, isLocked) {
    const bottle = this.bottles[index];
    if (bottle && bottle.lockOverlay) {
      bottle.lockOverlay.visible = Boolean(isLocked);
    }
  }

  setBottleColorTarget(index, targetColor) {
    const bottle = this.bottles[index];
    if (!bottle || !bottle.colorTargetRing) return;
    if (targetColor) {
      bottle.colorTargetRing.visible = true;
      bottle.colorTargetRing.material.color.set(targetColor.hex);
      bottle.colorTargetRing.material.emissive.set(targetColor.hex);
    } else {
      bottle.colorTargetRing.visible = false;
    }
  }

  updateColorTargets(colorTargetsMap) {
    this.bottles.forEach((b, idx) => {
      const target = colorTargetsMap instanceof Map ? colorTargetsMap.get(idx) : null;
      const isComplete = b.stopper && b.stopper.visible;
      this.setBottleColorTarget(idx, target && !isComplete ? target : null);
    });
  }

  updateBottleCaustic(bottle, segments) {
    if (!bottle || !bottle.groundDecal?.material?.uniforms) return;
    const u = bottle.groundDecal.material.uniforms;

    if (!segments || segments.length === 0) {
      u.uCausticColor.value.setHex(0xf8fafc);
      bottle.causticBaseOpacity = 0.20;
      u.uCausticOpacity.value = 0.20;
      return;
    }

    const bottom = segments[0];
    const isHidden = bottom.isMystery && !bottom.isRevealed;
    const isComplete = isBottleDataComplete(segments, this.bottleCapacity);

    if (isHidden) {
      u.uCausticColor.value.setHex(0x3b4252);
      bottle.causticBaseOpacity = 0.18;
    } else {
      const baseCol = new THREE.Color(bottom.hex);
      // Blend bottom 2 layers so multi-colored bottles cast richer refracted caustics
      if (segments.length > 1 && !(segments[1].isMystery && !segments[1].isRevealed)) {
        baseCol.lerp(new THREE.Color(segments[1].hex), 0.30);
      }
      u.uCausticColor.value.copy(baseCol);
      bottle.causticBaseOpacity = isComplete ? 0.62 : 0.44;
    }
    u.uCausticOpacity.value = bottle.causticBaseOpacity;
  }

  disposeBottle(bottle) {
    this.scene.remove(bottle.group);
    if (bottle.liquid) {
      if (bottle.liquid.group) {
        bottle.group.remove(bottle.liquid.group);
      }
      if (bottle.liquid.dispose) {
        bottle.liquid.dispose();
      }
    }
    const disposedGeos = new Set();
    const disposedMats = new Set();
    bottle.group.traverse((obj) => {
      if (obj.geometry && !obj.geometry.userData?.shared && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (!mat.userData?.shared && !disposedMats.has(mat)) {
            mat.dispose();
            disposedMats.add(mat);
          }
        });
      }
    });
    if (bottle.groundDecal) {
      this.scene.remove(bottle.groundDecal);
      bottle.groundDecal.geometry.dispose();
      bottle.groundDecal.material.dispose();
    }
  }

  updateCanvasRect() {
    if (this.renderer && this.renderer.domElement) {
      this.canvasRect = this.renderer.domElement.getBoundingClientRect();
    }
    return this.canvasRect;
  }

  getCanvasRect() {
    if (!this.canvasRect || this.canvasRect.width === 0 || this.canvasRect.height === 0) {
      return this.updateCanvasRect();
    }
    return this.canvasRect;
  }

  disposeShelfRack() {
    if (!this.shelfGroup) return;
    this.lastShelfLayoutKey = '';
    this.scene.remove(this.shelfGroup);
    const disposedGeos = new Set();
    const disposedMats = new Set();
    this.shelfGroup.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
      if (obj.material && !disposedMats.has(obj.material)) {
        obj.material.dispose();
        disposedMats.add(obj.material);
      }
    });
    this.shelfGroup = null;
    this.shelfMaterials = null;
  }

  updateShelfTheme(theme) {
    if (!this.shelfMaterials || !theme?.shelfColors) return;
    const sc = theme.shelfColors;
    const themeId = theme.id || 'kitchen';
    if (this.shelfMaterials.wood) {
      const tex = getShelfTextures(themeId, sc.wood);
      this.shelfMaterials.wood.map = tex.map;
      this.shelfMaterials.wood.bumpMap = tex.bumpMap;
      this.shelfMaterials.wood.roughnessMap = tex.roughnessMap;
      this.shelfMaterials.wood.color.setHex(0xffffff);
      this.shelfMaterials.wood.needsUpdate = true;
    }
    if (this.shelfMaterials.trim) this.shelfMaterials.trim.color.setHex(sc.trim);
    if (this.shelfMaterials.post) this.shelfMaterials.post.color.setHex(sc.post);
  }

  createBeveledPlankGeometry(width, thickness, depth, uvOffsetU = 0, flipU = false) {
    const hw = depth * 0.5;
    const hh = thickness * 0.5;
    const b = Math.min(0.032, hh * 0.35);
    const shape = new THREE.Shape();
    shape.moveTo(-hw + b, -hh);
    shape.lineTo(hw - b, -hh);
    shape.lineTo(hw, -hh + b);
    shape.lineTo(hw, hh - b);
    shape.lineTo(hw - b, hh);
    shape.lineTo(-hw + b, hh);
    shape.lineTo(-hw, hh - b);
    shape.lineTo(-hw, -hh + b);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 1
    });
    // Extruded along +Z; rotate so length runs along X, thickness along Y, depth along Z
    geo.rotateY(Math.PI / 2);
    geo.center();

    // Normalize UVs with per-tier offset/flip so stacked shelves never repeat identical grain
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const ny = Math.abs(norm.getY(i));
      const baseU = (px + width * 0.5) / Math.max(0.001, width);
      const u = (flipU ? 1.0 - baseU : baseU) + uvOffsetU;
      const v = ny > 0.5
        ? (pz + depth * 0.5) / Math.max(0.001, depth)
        : (py + thickness * 0.5) / Math.max(0.001, thickness);
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
    return geo;
  }

  createBeveledTrimGeometry(width, height, depth) {
    const hw = depth * 0.5;
    const hh = height * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
    shape.lineTo(hw, hh);
    shape.lineTo(-hw, hh);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 1
    });
    geo.rotateY(Math.PI / 2);
    geo.center();
    return geo;
  }

  buildShelfRack(layout) {
    if (layout.rows <= 1) {
      this.disposeShelfRack();
      if (this.tableMesh) this.tableMesh.visible = true;
      if (this.reflectionMesh) this.reflectionMesh.visible = true;
      if (this.pourAnimator) {
        this.pourAnimator.setShelfLayout({ rows: 1, maxRowY: 0, shelfFrontZ: 0 });
      }
      return;
    }

    const shelfDepth = 1.62;
    const shelfThickness = 0.22;
    const shelfWidth = layout.maxCol * layout.spacingX + 1.45;
    this.shelfHalfWidth = shelfWidth * 0.5;
    if (this.tableMesh) this.tableMesh.visible = false;
    if (this.reflectionMesh) this.reflectionMesh.visible = false;
    if (this.pourAnimator) {
      this.pourAnimator.setShelfLayout({
        rows: layout.rows,
        maxRowY: (layout.rows - 1) * layout.rowSpacingY,
        shelfFrontZ: shelfDepth * 0.5 + 0.04
      });
    }

    const layoutKey = `${layout.rows}_${layout.maxCol}_${layout.spacingX.toFixed(2)}`;
    if (this.shelfGroup && this.lastShelfLayoutKey === layoutKey) {
      return;
    }

    this.disposeShelfRack();
    this.lastShelfLayoutKey = layoutKey;

    const sc = this.currentEnvTheme?.shelfColors || {
      wood: 0x5c3d28,
      trim: 0xc99c62,
      post: 0x3b2618
    };
    const shelfTex = getShelfTextures(this.currentEnvTheme?.id || 'kitchen', sc.wood);

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: shelfTex.map,
      bumpMap: shelfTex.bumpMap,
      bumpScale: 0.032,
      roughness: 1.0,
      roughnessMap: shelfTex.roughnessMap,
      metalness: 0.04,
      envMapIntensity: 0.55
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: sc.trim,
      roughness: 0.22,
      metalness: 0.84,
      envMapIntensity: 1.6
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: sc.post,
      roughness: 0.46,
      metalness: 0.30,
      envMapIntensity: 0.85
    });
    const aoMat = new THREE.MeshBasicMaterial({
      map: createSoftAoTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });

    this.shelfMaterials = { wood: woodMat, trim: trimMat, post: postMat };
    this.shelfGroup = new THREE.Group();
    this.shelfGroup.name = 'apothecaryShelfRack';

    const trimGeo = this.createBeveledTrimGeometry(shelfWidth + 0.05, 0.052, 0.056);
    const trimLipGeo = this.createBeveledTrimGeometry(shelfWidth + 0.07, 0.020, 0.072);
    const railGeo = new THREE.BoxGeometry(shelfWidth - 0.3, 0.08, 0.18);
    const bracketGeo = this.createBeveledTrimGeometry(0.11, 0.26, shelfDepth * 0.62);
    const aoStripGeo = new THREE.PlaneGeometry(0.46, shelfDepth * 0.82);
    const postAoGeo = new THREE.PlaneGeometry(0.54, 0.38);
    const postOffsetX = shelfWidth * 0.5 - 0.34;

    for (let r = 0; r < layout.rows; r++) {
      const rowY = (layout.rows - 1 - r) * layout.rowSpacingY;
      const plankGeo = this.createBeveledPlankGeometry(shelfWidth, shelfThickness, shelfDepth, r * 0.37, r % 2 === 1);

      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.set(0, rowY - shelfThickness * 0.5, 0);
      plank.receiveShadow = true;
      plank.castShadow = true;
      this.shelfGroup.add(plank);

      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.position.set(0, rowY - 0.045, shelfDepth * 0.5 + 0.012);
      this.shelfGroup.add(trim);

      const trimLip = new THREE.Mesh(trimLipGeo, trimMat);
      trimLip.position.set(0, rowY - 0.01, shelfDepth * 0.5 + 0.015);
      this.shelfGroup.add(trimLip);

      const rail = new THREE.Mesh(railGeo, postMat);
      rail.position.set(0, rowY - shelfThickness - 0.04, -0.55);
      this.shelfGroup.add(rail);

      [-postOffsetX, postOffsetX].forEach((bx) => {
        const bracket = new THREE.Mesh(bracketGeo, trimMat);
        bracket.position.set(bx, rowY - shelfThickness - 0.11, -0.18);
        bracket.castShadow = true;
        this.shelfGroup.add(bracket);

        // Feathered contact-AO gradient at bracket/plank intersection
        const aoStrip = new THREE.Mesh(aoStripGeo, aoMat);
        aoStrip.rotation.x = Math.PI / 2;
        aoStrip.position.set(bx, rowY - shelfThickness - 0.022, -0.18);
        this.shelfGroup.add(aoStrip);

        // Feathered contact-AO gradient at post/plank rear intersection
        const postAo = new THREE.Mesh(postAoGeo, aoMat);
        postAo.rotation.x = -Math.PI / 2;
        postAo.position.set(bx, rowY + 0.022, -shelfDepth * 0.42);
        this.shelfGroup.add(postAo);
      });
    }

    // Two rear vertical support posts extending down past viewport bottom (y = -3.0) so racks feel grounded
    const topShelfY = (layout.rows - 1) * layout.rowSpacingY;
    const postTopY = topShelfY + 0.18;
    const postBottomY = -3.0;
    const totalRackHeight = postTopY - postBottomY;
    const postGeo = new THREE.BoxGeometry(0.16, totalRackHeight, 0.18);
    const postCenterY = (postTopY + postBottomY) * 0.5;
    const postZ = -shelfDepth * 0.44;

    [-postOffsetX, postOffsetX].forEach((px) => {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, postCenterY, postZ);
      post.castShadow = true;
      post.receiveShadow = true;
      this.shelfGroup.add(post);
    });

    this.scene.add(this.shelfGroup);
  }

  computeBottleLayout(total, isMobile) {
    // 1 row on tabletop, 2 or 3 grounded shelf tiers for larger levels
    const rows = isMobile
      ? (total <= 4 ? 1 : total <= 10 ? 2 : 3)
      : (total <= 7 ? 1 : total <= 12 ? 2 : 3);

    const basePerRow = Math.floor(total / rows);
    const extra = total % rows;
    const rowCounts = Array.from({ length: rows }, (_, r) => basePerRow + (r < extra ? 1 : 0));
    const maxCol = Math.max(...rowCounts);

    const rowSpacingY = 4.45;
    const spacingX = isMobile
      ? 1.50
      : (rows === 1 && total >= 6 ? 1.58 : (rows >= 2 ? 1.72 : 1.78));

    const positions = [];
    for (let r = 0; r < rows; r++) {
      const countInRow = rowCounts[r];
      const y = (rows - 1 - r) * rowSpacingY;
      for (let c = 0; c < countInRow; c++) {
        const x = (c - (countInRow - 1) * 0.5) * spacingX;
        positions.push(new THREE.Vector3(x, y, 0));
      }
    }

    return { rows, maxCol, rowCounts, rowSpacingY, spacingX, positions };
  }

  createBottleInstance(index, pos, segments, skin, capacity, lockedSet, colorTargetsMap, introOpts = {}) {
    const bottleObj = BottleMesh.createBottle(skin, capacity);
    const liquid = new LiquidMesh(skin, capacity);
    bottleObj.group.add(liquid.group);

    bottleObj.group.position.copy(pos);
    bottleObj.basePos = pos.clone();
    bottleObj.targetY = pos.y;
    bottleObj.yVel = 0;
    bottleObj.liquid = liquid;
    bottleObj.index = index;
    bottleObj.isReceivingPour = false;
    bottleObj.introDelay = introOpts.delay ?? 0;
    bottleObj.introActive = Boolean(introOpts.dropIn && !this.reducedMotion);
    bottleObj.popInTimer = introOpts.popIn && !this.reducedMotion ? 0 : -1;

    if (bottleObj.introActive) {
      bottleObj.group.position.y = pos.y + 1.35;
      bottleObj.group.scale.setScalar(0.92);
    } else if (bottleObj.popInTimer >= 0) {
      bottleObj.group.scale.setScalar(0.05);
    }

    // Merged optical ground decal (1 draw call: contact shadow + dual caustic + selection/hint halo)
    const decalSize = Math.max(2.35, (bottleObj.spec?.baseRadius || 0.45) * 4.85);
    const decalGeo = new THREE.PlaneGeometry(decalSize, decalSize * 0.94);
    const decalMat = new THREE.ShaderMaterial({
      uniforms: {
        uShadowColor: { value: new THREE.Color(this.currentEnvTheme?.shadowColor ?? 0x080d18) },
        uShadowOpacity: { value: 0.44 },
        uShadowScale: { value: 1.0 },
        uCausticColor: { value: new THREE.Color(0xffffff) },
        uCausticOpacity: { value: 0.0 },
        uCausticOffset: { value: this.causticOffset.clone() },
        uCausticAngle: { value: this.causticAngle },
        uCausticScale: { value: 1.0 },
        uHaloColor: { value: new THREE.Color(0x38bdf8) },
        uHaloOpacity: { value: 0.0 },
        uSlosh: { value: 0.0 },
        uTime: { value: 0.0 }
      },
      vertexShader: GROUND_DECAL_VERTEX_SHADER,
      fragmentShader: GROUND_DECAL_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false
    });
    const groundDecal = new THREE.Mesh(decalGeo, decalMat);
    groundDecal.rotation.x = -Math.PI / 2;
    groundDecal.position.set(pos.x, pos.y + 0.015, pos.z);
    groundDecal.renderOrder = 1;
    groundDecal.name = 'groundDecal';
    this.scene.add(groundDecal);
    bottleObj.groundDecal = groundDecal;
    bottleObj.causticBaseOpacity = 0;

    // Compatible .halo proxy so selection/hint/shimmer/drag code works unchanged
    bottleObj.halo = {
      position: groundDecal.position,
      material: {
        color: decalMat.uniforms.uHaloColor.value,
        get opacity() { return decalMat.uniforms.uHaloOpacity.value; },
        set opacity(v) { decalMat.uniforms.uHaloOpacity.value = v; }
      }
    };

    bottleObj.setGroundLift = (liftRatio) => {
      const clamped = Math.max(0, Math.min(1, liftRatio));
      const u = decalMat.uniforms;
      u.uShadowOpacity.value = THREE.MathUtils.lerp(0.44, 0.12, clamped);
      u.uShadowScale.value = THREE.MathUtils.lerp(1.0, 0.72, clamped);
      u.uCausticOpacity.value = (bottleObj.causticBaseOpacity || 0) * THREE.MathUtils.lerp(1.0, 0.10, clamped);
      u.uCausticScale.value = THREE.MathUtils.lerp(1.0, 0.78, clamped);
    };

    liquid.update(segments);
    const isComplete = isBottleDataComplete(segments, capacity);
    if (bottleObj.stopper) {
      bottleObj.stopper.visible = isComplete;
    }
    if (bottleObj.lockOverlay) {
      bottleObj.lockOverlay.visible = lockedSet.has(index);
    }
    const targetColor = colorTargetsMap instanceof Map ? colorTargetsMap.get(index) : null;
    if (bottleObj.colorTargetRing && targetColor && !isComplete) {
      bottleObj.colorTargetRing.visible = true;
      bottleObj.colorTargetRing.material.color.set(targetColor.hex);
      bottleObj.colorTargetRing.material.emissive.set(targetColor.hex);
    }
    this.updateBottleCaustic(bottleObj, segments);

    this.scene.add(bottleObj.group);
    return bottleObj;
  }

  setupBoard(bottlesData, skin = 'classic', options = {}) {
    const capacity = options.capacity || 4;
    const lockedSet = options.lockedIndices instanceof Set
      ? options.lockedIndices
      : new Set(options.lockedIndices || []);
    const colorTargetsMap = options.colorTargets instanceof Map ? options.colorTargets : new Map();
    const skipIntro = Boolean(options.skipIntro);

    this.bottleCapacity = capacity;
    this.draggingBottle = null;
    this.hoveredTargetIndex = null;
    this.corkBounces = [];
    this.shimmerFlashes = [];
    this.shakes = [];

    if (this.pourAnimator) {
      this.pourAnimator.cancel();
    }
    this.clearHint();
    this.clearSparkles();
    this.selectedBottleIndex = null;

    this.bottles.forEach((b) => this.disposeBottle(b));
    this.bottles = [];

    const total = bottlesData.length;
    const isMobile = this.container.clientWidth < 768;
    const layout = this.computeBottleLayout(total, isMobile);
    this.currentRows = layout.rows;
    this.maxRowY = (layout.rows - 1) * layout.rowSpacingY;
    this.shelfHalfWidth = (layout.maxCol * layout.spacingX + 1.45) * 0.5;
    this.buildShelfRack(layout);

    for (let i = 0; i < total; i++) {
      const bottleObj = this.createBottleInstance(
        i,
        layout.positions[i],
        bottlesData[i],
        skin,
        capacity,
        lockedSet,
        colorTargetsMap,
        { dropIn: !skipIntro, delay: i * 0.032 }
      );
      this.bottles.push(bottleObj);
    }

    this.adjustCamera(layout, isMobile);
    this.markShadowsDirty();
  }

  addExtraBottleVisual(bottlesData, skin = 'classic', options = {}) {
    const capacity = options.capacity || this.bottleCapacity || 4;
    const lockedSet = options.lockedIndices instanceof Set
      ? options.lockedIndices
      : new Set(options.lockedIndices || []);
    const colorTargetsMap = options.colorTargets instanceof Map ? options.colorTargets : new Map();

    const total = bottlesData.length;
    const isMobile = this.container.clientWidth < 768;
    const layout = this.computeBottleLayout(total, isMobile);
    this.currentRows = layout.rows;
    this.maxRowY = (layout.rows - 1) * layout.rowSpacingY;
    this.shelfHalfWidth = (layout.maxCol * layout.spacingX + 1.45) * 0.5;
    this.buildShelfRack(layout);

    // Smoothly slide existing bottles into their updated coordinates
    this.bottles.forEach((b, idx) => {
      if (layout.positions[idx]) {
        const p = layout.positions[idx];
        b.basePos.copy(p);
        b.targetY = b.index === this.selectedBottleIndex
          ? b.basePos.y + (layout.rows >= 2 ? 0.46 : 0.65)
          : b.basePos.y;
        if (b.groundDecal) {
          b.groundDecal.position.set(p.x, p.y + 0.015, p.z);
        }
      }
    });

    const newIdx = total - 1;
    const newBottle = this.createBottleInstance(
      newIdx,
      layout.positions[newIdx],
      bottlesData[newIdx] || [],
      skin,
      capacity,
      lockedSet,
      colorTargetsMap,
      { popIn: true }
    );
    this.bottles.push(newBottle);
    this.adjustCamera(layout, isMobile);
    this.markShadowsDirty();
  }

  adjustCamera(layout, isMobile) {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    const halfFovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);

    let targetZ;
    let targetY;
    let lookY;

    if (layout.rows <= 1) {
      if (aspect < 1.0) {
        const reqWidth = layout.maxCol * layout.spacingX + 1.0;
        targetZ = Math.max(12.2, (reqWidth * 0.5) / (Math.tan(halfFovRad) * aspect));
        targetY = 3.2;
      } else {
        const reqWidth = layout.maxCol * layout.spacingX + 2.2;
        const distByWidth = (reqWidth * 0.5) / (Math.tan(halfFovRad) * aspect);
        targetZ = Math.max(8.6, distByWidth);
        targetY = 3.35;
      }
      lookY = 2.35;
    } else {
      const minY = -0.25;
      const maxY = (layout.rows - 1) * layout.rowSpacingY + 4.75;
      const reqHeight = maxY - minY;
      const centerY = (minY + maxY) * 0.5;
      const reqWidth = layout.maxCol * layout.spacingX + 2.4;

      const distByHeight = ((reqHeight / 0.78) * 0.5) / Math.tan(halfFovRad);
      const distByWidth = ((reqWidth / 0.90) * 0.5) / (Math.tan(halfFovRad) * aspect);

      targetZ = Math.max(distByHeight, distByWidth);
      targetY = centerY + 1.1;
      lookY = centerY - 0.55;
    }

    this.lastLookY = lookY;
    this.camera.aspect = aspect;
    this.camera.position.set(0, targetY, targetZ);
    this.camera.lookAt(0, lookY, 0);
    this.camera.updateProjectionMatrix();
    this.reflectionDirty = true;

    // Tighten directional light shadow frustum to active board for sharper shadows & faster fills
    if (this.lights?.sun?.shadow?.camera) {
      const sc = this.lights.sun.shadow.camera;
      const halfW = Math.max(4.5, this.shelfHalfWidth + 2.5);
      sc.left = -halfW;
      sc.right = halfW;
      sc.top = Math.max(6.0, this.maxRowY + 5.5);
      sc.bottom = -1.5;
      sc.updateProjectionMatrix();
      this.markShadowsDirty();
    }
  }

  onWindowResize() {
    if (!this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.isMobile = w < 768;
    BottleMesh.setQualityTier(this.isMobile);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.transmissionResolutionScale = this.isMobile ? 0.5 : 0.85;
    if (this.reflectionRT) {
      this.reflectionRT.setSize(Math.max(128, Math.round(w * 0.35)), Math.max(128, Math.round(h * 0.35)));
      this.reflectionDirty = true;
    }
    this.configurePostProcessing();
    this.updateCanvasRect();
    this.backgroundManager.updateCoverAspect(this.scene, w, h);

    if (this.bottles.length > 0) {
      const isMobile = this.isMobile;
      const layout = this.computeBottleLayout(this.bottles.length, isMobile);
      const liftH = layout.rows >= 2 ? 0.46 : 0.65;
      this.currentRows = layout.rows;
      this.maxRowY = (layout.rows - 1) * layout.rowSpacingY;
      this.shelfHalfWidth = (layout.maxCol * layout.spacingX + 1.45) * 0.5;
      this.buildShelfRack(layout);

      const isPouring = Boolean(this.pourAnimator && this.pourAnimator.activePour);
      const pouringDonor = this.pourAnimator ? this.pourAnimator.activeDonor : null;
      this.bottles.forEach((b, idx) => {
        const p = layout.positions[idx];
        b.basePos.copy(p);
        b.targetY = b.index === this.selectedBottleIndex ? p.y + liftH : p.y;
        if (!isPouring || b !== pouringDonor) {
          b.group.position.x = p.x;
          b.group.position.z = p.z;
          b.group.position.y = b.targetY;
        }
        if (b.groundDecal) {
          b.groundDecal.position.set(p.x, p.y + 0.015, p.z);
        }
      });
      if (isPouring) {
        this.pourAnimator.syncLayoutAfterResize();
      }
      this.adjustCamera(layout, isMobile);
    }
  }

  getBottleAtScreenCoords(clientX, clientY, ignoreIndex = null) {
    const rect = this.getCanvasRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);

    const hitTargets = this.bottles
      .filter((b) => b.index !== ignoreIndex)
      .map((b) => b.hitMesh);
    const intersects = this.raycaster.intersectObjects(hitTargets, false);

    if (intersects.length > 0) {
      const hitObj = intersects[0].object;
      const found = this.bottles.find((b) => b.hitMesh === hitObj);
      return found ? found.index : null;
    }
    return null;
  }

  // --- Drag-to-Pour Visuals ---
  startDragBottle(index) {
    const bottle = this.bottles[index];
    if (!bottle) return;
    this.clearHint();
    this.updateCanvasRect();
    this.draggingBottle = bottle;
    this.selectedBottleIndex = index;
    this.dragPlane.set(new THREE.Vector3(0, 0, 1), -(bottle.basePos.z + 0.55));
    this.dragPrevX = bottle.group.position.x;
    bottle.halo.material.color.setHex(0x38bdf8);
    bottle.halo.material.opacity = 0.52;
    bottle.liquid.triggerSlosh(0.18);
  }

  updateDragBottle(clientX, clientY, hoveredTargetIdx, isValidTarget) {
    const bottle = this.draggingBottle;
    if (!bottle) return;

    const rect = this.getCanvasRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);

    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
      const maxX = this.shelfHalfWidth + 1.2;
      const nextX = THREE.MathUtils.clamp(this.dragIntersect.x, -maxX, maxX);
      const nextY = THREE.MathUtils.clamp(this.dragIntersect.y - 1.75, 0.2, this.maxRowY + 3.4);
      const dx = nextX - this.dragPrevX;
      this.dragPrevX = nextX;

      bottle.group.position.x = THREE.MathUtils.lerp(bottle.group.position.x, nextX, 0.42);
      bottle.group.position.y = THREE.MathUtils.lerp(bottle.group.position.y, nextY, 0.42);
      bottle.group.position.z = THREE.MathUtils.lerp(bottle.group.position.z, bottle.basePos.z + 0.55, 0.35);

      let targetRotZ = THREE.MathUtils.clamp(-dx * 1.4, -0.35, 0.35);
      if (hoveredTargetIdx !== null && isValidTarget && this.bottles[hoveredTargetIdx]) {
        const targetPos = this.bottles[hoveredTargetIdx].basePos;
        targetRotZ = bottle.group.position.x < targetPos.x ? -0.38 : 0.38;
      }
      bottle.group.rotation.z = THREE.MathUtils.lerp(bottle.group.rotation.z, targetRotZ, 0.25);
      if (Math.abs(dx) > 0.02) {
        bottle.liquid.triggerSlosh(THREE.MathUtils.clamp(-dx * 0.45, -0.18, 0.18));
      }
    }

    // Update target hover glow
    if (this.hoveredTargetIndex !== hoveredTargetIdx) {
      if (this.hoveredTargetIndex !== null && this.bottles[this.hoveredTargetIndex] && this.hoveredTargetIndex !== bottle.index) {
        this.bottles[this.hoveredTargetIndex].halo.material.color.setHex(0x38bdf8);
        this.bottles[this.hoveredTargetIndex].halo.material.opacity = 0.0;
      }
      this.hoveredTargetIndex = hoveredTargetIdx;
    }

    if (hoveredTargetIdx !== null && this.bottles[hoveredTargetIdx] && hoveredTargetIdx !== bottle.index) {
      const tb = this.bottles[hoveredTargetIdx];
      tb.halo.material.color.setHex(isValidTarget ? 0x10b981 : 0xf43f5e);
      tb.halo.material.opacity = 0.72;
    }
  }

  endDragBottle(willPour = false) {
    if (this.hoveredTargetIndex !== null && this.bottles[this.hoveredTargetIndex]) {
      const tb = this.bottles[this.hoveredTargetIndex];
      if (!this.draggingBottle || tb.index !== this.draggingBottle.index) {
        tb.halo.material.color.setHex(0x38bdf8);
        tb.halo.material.opacity = 0.0;
      }
    }
    this.hoveredTargetIndex = null;

    const bottle = this.draggingBottle;
    this.draggingBottle = null;
    if (bottle && !willPour) {
      bottle.targetY = bottle.basePos.y;
      bottle.halo.material.opacity = 0.0;
      this.selectedBottleIndex = null;
      bottle.liquid.triggerSlosh(0.16);
    }
  }

  setSelectedBottle(index, validTargetIndices = []) {
    this.clearHint();
    const prevIdx = this.selectedBottleIndex;
    this.selectedBottleIndex = index;
    const liftHeight = this.currentRows >= 2 ? 0.46 : 0.65;
    const validSet = new Set(validTargetIndices || []);

    this.bottles.forEach((b) => {
      if (b.index === index) {
        b.targetY = b.basePos.y + liftHeight;
        b.halo.material.color.setHex(0x38bdf8);
        b.halo.material.opacity = 0.55;
        if (prevIdx !== index && !this.reducedMotion) b.liquid.triggerSlosh(0.16);
      } else if (index !== null && validSet.has(b.index)) {
        b.targetY = b.basePos.y;
        b.halo.material.color.setHex(0x34d399);
        b.halo.material.opacity = 0.28;
      } else {
        b.targetY = b.basePos.y;
        b.halo.material.color.setHex(0x38bdf8);
        b.halo.material.opacity = 0.0;
      }
    });
  }

  clearSelectionForPour(donorIndex) {
    this.clearHint();
    this.selectedBottleIndex = null;
    this.bottles.forEach((b) => {
      b.halo.material.color.setHex(0x38bdf8);
      b.halo.material.opacity = 0.0;
      if (b.index !== donorIndex) {
        b.targetY = b.basePos.y;
      }
    });
  }

  setBottleCompleted(index, isComplete) {
    const bottle = this.bottles[index];
    if (bottle && bottle.stopper) {
      bottle.stopper.visible = Boolean(isComplete);
    }
  }

  shakeBottle(index) {
    const bottle = this.bottles[index];
    if (!bottle || this.reducedMotion) return;

    bottle.liquid.triggerSlosh(0.32);
    this.shakes = this.shakes.filter((s) => s.bottle !== bottle);
    this.shakes.push({ bottle, elapsed: 0, duration: 0.26 });
  }

  highlightHint(fromIdx, toIdx) {
    this.clearHint();
    const bFrom = this.bottles[fromIdx];
    const bTo = this.bottles[toIdx];

    if (bFrom) {
      bFrom.halo.material.color.setHex(0xf59e0b);
      bFrom.halo.material.opacity = 0.85;
      this.hintIndices.add(fromIdx);
    }
    if (bTo) {
      bTo.halo.material.color.setHex(0x10b981);
      bTo.halo.material.opacity = 0.85;
      this.hintIndices.add(toIdx);
    }

    this.hintTimer = setTimeout(() => {
      this.clearHint();
    }, 1800);
  }

  updateBottleLiquid(index, segments) {
    const bottle = this.bottles[index];
    if (bottle) {
      bottle.liquid.update(segments);
      const isComplete = isBottleDataComplete(segments, this.bottleCapacity);
      if (bottle.stopper) {
        bottle.stopper.visible = isComplete;
      }
      if (isComplete && bottle.colorTargetRing) {
        bottle.colorTargetRing.visible = false;
      }
      this.updateBottleCaustic(bottle, segments);
      this.markShadowsDirty();
    }
  }

  startAnimationLoop() {
    const clock = this.animClock;

    const animate = () => {
      requestAnimationFrame(animate);
      if (this.pageHidden) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const lerpFactor = this.reducedMotion ? 1 : (1 - Math.exp(-14 * dt));

      // Drive pour animation strictly BEFORE slosh, clipping planes & render
      let anyMoved = false;
      if (this.pourAnimator && this.pourAnimator.update(dt)) {
        anyMoved = true;
      }

      const pouringDonor = this.pourAnimator ? this.pourAnimator.activeDonor : null;
      if (this.draggingBottle) anyMoved = true;

      // Advance unified bottle shake offsets (never fights the main lerp loop)
      const shakeOffsets = new Map();
      for (let i = this.shakes.length - 1; i >= 0; i--) {
        anyMoved = true;
        const s = this.shakes[i];
        s.elapsed += dt;
        const progress = Math.min(1, s.elapsed / s.duration);
        const decay = 1 - progress;
        const offset = Math.sin(s.elapsed * 58) * 0.13 * decay;
        shakeOffsets.set(s.bottle, offset);
        if (progress >= 1) {
          this.shakes.splice(i, 1);
        }
      }

      let bubbleWriteIdx = 0;

      this.bottles.forEach((b) => {
        if (b.popInTimer >= 0) {
          anyMoved = true;
          b.popInTimer += dt;
          const t = Math.min(1, b.popInTimer / 0.34);
          const c1 = 1.70158;
          const c3 = c1 + 1;
          const scale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
          b.group.scale.setScalar(Math.max(0.05, scale));
          if (t >= 1) {
            b.group.scale.setScalar(1);
            b.popInTimer = -1;
          }
        }

        if (b !== pouringDonor && b !== this.draggingBottle) {
          const shakeX = shakeOffsets.get(b) || 0;
          let bottleMoved = false;
          if (b.introActive) {
            anyMoved = true;
            bottleMoved = true;
            if (b.introDelay > 0) {
              b.introDelay -= dt;
            } else {
              b.group.position.x = THREE.MathUtils.lerp(b.group.position.x, b.basePos.x + shakeX, lerpFactor);
              b.group.position.y = THREE.MathUtils.lerp(b.group.position.y, b.targetY, lerpFactor);
              b.group.position.z = THREE.MathUtils.lerp(b.group.position.z, b.basePos.z, lerpFactor);
              b.group.scale.setScalar(THREE.MathUtils.lerp(b.group.scale.x, 1, lerpFactor));
              if (Math.abs(b.group.position.y - b.targetY) < 0.015) {
                b.group.position.y = b.targetY;
                b.group.scale.setScalar(1);
                b.introActive = false;
                if (b.liquid.currentFloatLevel > 0) b.liquid.triggerSlosh(0.11);
              }
            }
          } else {
            const targetX = b.basePos.x + shakeX;
            const dx = Math.abs(b.group.position.x - targetX);
            const dy = Math.abs(b.group.position.y - b.targetY);
            const dz = Math.abs(b.group.position.z - b.basePos.z);
            const dr = Math.abs(b.group.rotation.z);
            const vyAbs = Math.abs(b.yVel || 0);
            if (dx > 0.0005 || dy > 0.0005 || dz > 0.0005 || dr > 0.0005 || vyAbs > 0.002) {
              bottleMoved = true;
              anyMoved = true;
              if (shakeX !== 0) {
                b.group.position.x = targetX;
              } else {
                b.group.position.x = dx < 0.001 ? b.basePos.x : THREE.MathUtils.lerp(b.group.position.x, b.basePos.x, lerpFactor);
              }
              if (this.reducedMotion) {
                b.group.position.y = b.targetY;
                b.yVel = 0;
              } else {
                // Subtle damped spring for tactile lift/selection overshoot & gentle landing settle
                const stiffness = 260;
                const damping = 20;
                const ay = (b.targetY - b.group.position.y) * stiffness - (b.yVel || 0) * damping;
                b.yVel = (b.yVel || 0) + ay * dt;
                b.group.position.y += b.yVel * dt;
                if (Math.abs(b.group.position.y - b.targetY) < 0.0012 && Math.abs(b.yVel) < 0.006) {
                  b.group.position.y = b.targetY;
                  b.yVel = 0;
                }
              }
              b.group.position.z = dz < 0.001 ? b.basePos.z : THREE.MathUtils.lerp(b.group.position.z, b.basePos.z, lerpFactor);
              b.group.rotation.z = dr < 0.001 ? 0 : THREE.MathUtils.lerp(b.group.rotation.z, 0, lerpFactor);
            }
          }

          if (bottleMoved) {
            const liftDiv = this.currentRows >= 2 ? 0.46 : 0.65;
            const lift = Math.max(0, Math.min(1, (b.group.position.y - b.basePos.y) / liftDiv));
            if (b.groundDecal) {
              b.groundDecal.position.set(b.group.position.x, b.basePos.y + 0.015, b.basePos.z);
              const u = b.groundDecal.material.uniforms;
              u.uShadowOpacity.value = THREE.MathUtils.lerp(0.44, 0.22, lift);
              u.uShadowScale.value = THREE.MathUtils.lerp(1.0, 0.84, lift);
              u.uCausticOpacity.value = (b.causticBaseOpacity || 0) * THREE.MathUtils.lerp(1.0, 0.35, lift);
              u.uCausticScale.value = THREE.MathUtils.lerp(1.0, 0.86, lift);
            }
          }
        } else if (b === this.draggingBottle) {
          if (b.groundDecal?.material?.uniforms) {
            const u = b.groundDecal.material.uniforms;
            u.uShadowOpacity.value = THREE.MathUtils.lerp(u.uShadowOpacity.value, 0.12, lerpFactor);
            u.uShadowScale.value = THREE.MathUtils.lerp(u.uShadowScale.value, 0.72, lerpFactor);
            u.uCausticOpacity.value = THREE.MathUtils.lerp(u.uCausticOpacity.value, (b.causticBaseOpacity || 0) * 0.1, lerpFactor);
            u.uCausticScale.value = THREE.MathUtils.lerp(u.uCausticScale.value, 0.76, lerpFactor);
          }
        }

        // Sloshing gravity-level liquid tilt, reveal transitions & rising micro-bubbles
        b.liquid.updateSloshAndTilt(dt, b.group, b.isReceivingPour);
        b.liquid.updateRevealAnimations(dt);
        b.liquid.updateMysteryShimmer(elapsed, b.index, this.reducedMotion);

        // Drive live caustic shimmer during slosh / active pouring
        if (b.groundDecal?.material?.uniforms) {
          const u = b.groundDecal.material.uniforms;
          u.uTime.value = elapsed;
          u.uSlosh.value = Math.min(1.0, Math.abs(b.liquid.sloshAngle) * 2.2 + (b.isReceivingPour ? 0.55 : 0.0));
        }

        if (!this.reducedMotion && b.colorTargetRing && b.colorTargetRing.visible) {
          b.colorTargetRing.material.emissiveIntensity = 0.42 + (Math.sin(elapsed * 3.0 + b.index) * 0.5 + 0.5) * 0.42;
        }
        if (this.bubbleMesh && b.liquid.updateBubbles(dt, b.isReceivingPour)) {
          const minY = b.liquid.baseY + 0.06;
          const maxY = Math.max(minY + 0.08, b.liquid.getSurfaceY(b.liquid.currentFloatLevel) - 0.06);
          const rotZ = b.group.rotation.z;
          const particles = b.liquid.bubbleParticles;
          for (let i = 0; i < particles.length && bubbleWriteIdx < MAX_BUBBLES; i++) {
            const p = particles[i];
            const ly = THREE.MathUtils.lerp(minY, maxY, p.phase);
            const lvl = (ly - b.liquid.baseY) / b.liquid.layerHeight;
            const r = b.liquid.getRadiusAtLevel(lvl) * p.distFrac;
            const wobble = Math.sin(p.phase * Math.PI * 4 + i) * 0.04;
            _localPos.set(Math.cos(p.angle) * r + wobble, ly, Math.sin(p.angle) * r);
            if (Math.abs(rotZ) > 0.001) {
              _localPos.applyAxisAngle(_zAxis, rotZ);
            }
            _instDummy.position.set(
              b.group.position.x + _localPos.x,
              b.group.position.y + _localPos.y,
              b.group.position.z + _localPos.z
            );
            _instDummy.rotation.set(0, 0, 0);
            _instDummy.scale.setScalar(p.scale * b.group.scale.x);
            _instDummy.updateMatrix();
            _instColor.set(b.liquid.getColorAtLevel(lvl));
            this.bubbleMesh.setColorAt(bubbleWriteIdx, _instColor);
            this.bubbleMesh.setMatrixAt(bubbleWriteIdx++, _instDummy.matrix);
          }
        }

        if (b.liquid.meniscusMesh && b.liquid.meniscusMesh.visible) {
          b.liquid.meniscusMesh.rotation.y = Math.sin(elapsed * 1.5 + b.index) * 0.05;
        }
      });

      if (this.bubbleMesh) {
        this.bubbleMesh.count = bubbleWriteIdx;
        if (bubbleWriteIdx > 0) {
          this.bubbleMesh.instanceMatrix.needsUpdate = true;
          if (this.bubbleMesh.instanceColor) this.bubbleMesh.instanceColor.needsUpdate = true;
        }
      }

      if (this.ambientMotes && this.ambientMotes.visible) {
        const posAttr = this.ambientMotes.geometry.attributes.position;
        const arr = posAttr.array;
        const yOffset = this.maxRowY * 0.35;
        for (let i = 0; i < this.moteSeeds.length; i++) {
          const m = this.moteSeeds[i];
          arr[i * 3] = m.bx + Math.sin(elapsed * m.speedX + m.phase) * m.ampX;
          arr[i * 3 + 1] = m.by + yOffset + Math.cos(elapsed * m.speedY + m.phase) * m.ampY;
        }
        posAttr.needsUpdate = true;
      }

      // Elastic cork-drop bounce animations
      for (let i = this.corkBounces.length - 1; i >= 0; i--) {
        anyMoved = true;
        const cb = this.corkBounces[i];
        cb.elapsed += dt;
        const t = Math.min(1, cb.elapsed / cb.duration);
        // Overshoot bounce easing
        const c4 = (2 * Math.PI) / 3;
        const bounce = t === 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos((t * 10 - 0.75) * c4);
        if (cb.bottle.stopper) {
          cb.bottle.stopper.position.y = THREE.MathUtils.lerp(4.45, 3.55, Math.min(1.08, bounce));
        }
        if (t >= 1) {
          if (cb.bottle.stopper) cb.bottle.stopper.position.y = 3.55;
          this.corkBounces.splice(i, 1);
        }
      }

      // Shimmer flash fade-outs
      for (let i = this.shimmerFlashes.length - 1; i >= 0; i--) {
        const sf = this.shimmerFlashes[i];
        sf.elapsed += dt;
        const t = Math.min(1, sf.elapsed / sf.duration);
        if (sf.bottle.index !== this.selectedBottleIndex) {
          sf.bottle.halo.material.opacity = (1 - t) * 0.82;
        }
        if (t >= 1) {
          if (sf.bottle.index !== this.selectedBottleIndex) {
            sf.bottle.halo.material.color.setHex(0x38bdf8);
            sf.bottle.halo.material.opacity = 0.0;
          }
          this.shimmerFlashes.splice(i, 1);
        }
      }

      // Instanced 3D sparkle burst particles (single draw call, zero per-burst allocations)
      let sparkleWriteIdx = 0;
      for (let i = this.sparkles.length - 1; i >= 0; i--) {
        const s = this.sparkles[i];
        s.age += dt;
        if (s.age >= s.life) {
          this.sparkles.splice(i, 1);
          continue;
        }
        s.vy -= 6.5 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.rx += s.rotSpeed * dt;
        s.ry += s.rotSpeed * dt;
        const fade = 1 - s.age / s.life;
        if (this.sparkleMesh && sparkleWriteIdx < MAX_SPARKLES) {
          _instDummy.position.set(s.x, s.y, s.z);
          _instDummy.rotation.set(s.rx, s.ry, 0);
          _instDummy.scale.setScalar(Math.max(0.01, fade * s.baseScale * 1.1));
          _instDummy.updateMatrix();
          this.sparkleMesh.setMatrixAt(sparkleWriteIdx, _instDummy.matrix);
          _instColor.setHex(s.colorHex).multiplyScalar(fade);
          this.sparkleMesh.setColorAt(sparkleWriteIdx, _instColor);
          sparkleWriteIdx++;
        }
      }
      if (this.sparkleMesh) {
        this.sparkleMesh.count = sparkleWriteIdx;
        if (sparkleWriteIdx > 0) {
          this.sparkleMesh.instanceMatrix.needsUpdate = true;
          if (this.sparkleMesh.instanceColor) this.sparkleMesh.instanceColor.needsUpdate = true;
        }
      }

      if (anyMoved || this.shadowsDirty) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowsDirty = false;
      }

      if (this.currentRows <= 1 && (anyMoved || this.reflectionDirty)) {
        this.renderPlanarReflection();
      }

      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    };

    animate();
  }
}
