// Environmental Background Softening, Cover-Crop, and Scene Lighting Harmonizer

import * as THREE from 'three';

export const ENV_THEMES = [
  {
    id: 'kitchen',
    name: 'Sunlit Marble Kitchen',
    image: './backgrounds/bg_kitchen.jpg',
    sunPosition: [-10, 14, 9],
    rimPosition: [9, 9, -6],
    sunColor: 0xfff5e4,
    sunIntensity: 2.35,
    hemiSkyColor: 0xfff8ee,
    hemiGroundColor: 0x9c8b78,
    hemiIntensity: 0.72,
    ambientColor: 0xfff1e0,
    ambientIntensity: 0.16,
    rimColor: 0xffdfba,
    rimIntensity: 0.85,
    tableReflectivity: 0.28,
    dofTableStart: 0.66,
    pmremHotspots: [
      { color: 0xfff8eb, intensity: 4.2, pos: [-9.2, 2.2, 3.0], rot: [0, Math.PI / 2.2, 0], size: [3.6, 11] },
      { color: 0xfffaf0, intensity: 2.0, pos: [0, 8.8, 2.5], rot: [Math.PI / 2, 0, 0], size: [10, 4.5] },
      { color: 0xffe6c2, intensity: 1.35, pos: [9.2, 2.5, 2.0], rot: [0, -Math.PI / 2.2, 0], size: [2.4, 10] }
    ],
    envColors: {
      shell: 0x1e222a,
      left: 0xfffbf0,
      right: 0xffd9a0,
      top: 0xfff8e7,
      rear: 0xfff1d6,
      floor: 0x4b4238
    },
    shelfColors: {
      wood: 0x6b4c35,
      trim: 0xd9b37c,
      post: 0x433024
    }
  },
  {
    id: 'zen',
    name: 'Bamboo Zen Garden',
    image: './backgrounds/bg_zen.jpg',
    sunPosition: [-4, 17, 9],
    rimPosition: [7, 8, -7],
    sunColor: 0xf4fff5,
    sunIntensity: 2.2,
    hemiSkyColor: 0xdff7e8,
    hemiGroundColor: 0x2a3b3c,
    hemiIntensity: 0.65,
    ambientColor: 0xd8f0e0,
    ambientIntensity: 0.15,
    rimColor: 0xbbe8f8,
    rimIntensity: 0.95,
    tableReflectivity: 0.42,
    dofTableStart: 0.68,
    pmremHotspots: [
      { color: 0xf0fff4, intensity: 4.0, pos: [-3.2, 7.6, 2.0], rot: [Math.PI / 2.6, 0, 0], size: [5.5, 6.0] },
      { color: 0xdbeafe, intensity: 1.7, pos: [8.8, 3.5, 2.5], rot: [0, -Math.PI / 2.2, 0], size: [2.6, 10] },
      { color: 0xbbf7d0, intensity: 1.8, pos: [0, 4.5, -10], rot: [0, 0, 0], size: [12, 3.5] }
    ],
    envColors: {
      shell: 0x121d20,
      left: 0xf0fdf4,
      right: 0xbae6fd,
      top: 0xe2f8ee,
      rear: 0x99f6e4,
      floor: 0x1f2d2e
    },
    shelfColors: {
      wood: 0x28353a,
      trim: 0x7a96a0,
      post: 0x1a2327
    }
  },
  {
    id: 'greenhouse',
    name: 'Botanical Greenhouse',
    image: './backgrounds/bg_greenhouse.jpg',
    sunPosition: [-10, 15, 10],
    rimPosition: [8, 9, -6],
    sunColor: 0xfff6d9,
    sunIntensity: 2.3,
    hemiSkyColor: 0xfffbe6,
    hemiGroundColor: 0x7b5a3c,
    hemiIntensity: 0.68,
    ambientColor: 0xfff4d8,
    ambientIntensity: 0.16,
    rimColor: 0xd9f2e0,
    rimIntensity: 0.9,
    tableReflectivity: 0.16,
    dofTableStart: 0.70,
    pmremHotspots: [
      { color: 0xfffbe6, intensity: 4.2, pos: [-9.2, 3.0, 3.0], rot: [0, Math.PI / 2.2, 0], size: [3.8, 11.5] },
      { color: 0xfef9c3, intensity: 2.6, pos: [0, 8.8, 1.5], rot: [Math.PI / 2, 0, 0], size: [11, 5.0] },
      { color: 0xdcfce7, intensity: 1.35, pos: [9.2, 2.0, -2.0], rot: [0, -Math.PI / 2.2, 0], size: [2.4, 10] }
    ],
    envColors: {
      shell: 0x16221c,
      left: 0xffffff,
      right: 0xfde68a,
      top: 0xfef9c3,
      rear: 0xbbf7d0,
      floor: 0x3f3224
    },
    shelfColors: {
      wood: 0x5c3d28,
      trim: 0xc99c62,
      post: 0x3b2618
    }
  }
];

function processBackgroundImage(image, theme = ENV_THEMES[0]) {
  const viewMax = Math.max(window.innerWidth || 1280, window.innerHeight || 720);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const maxWidth = Math.min(1920, Math.max(960, Math.round(viewMax * dpr)));
  const srcW = image.naturalWidth || image.width || 1280;
  const srcH = image.naturalHeight || image.height || 720;
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);
  const dofTableStart = theme?.dofTableStart ?? 0.68;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Distant creamy bokeh pass
  ctx.filter = 'blur(4.5px) brightness(0.91) contrast(0.99) saturate(0.96)';
  const pad = 16;
  ctx.drawImage(image, -pad, -pad, width + pad * 2, height + pad * 2);
  ctx.filter = 'none';

  // Vertical-gradient shallow-DoF composite keeping foreground tabletop crisp
  const sharpCanvas = document.createElement('canvas');
  sharpCanvas.width = width;
  sharpCanvas.height = height;
  const sCtx = sharpCanvas.getContext('2d');
  sCtx.filter = 'brightness(0.96) contrast(1.03) saturate(1.02)';
  sCtx.drawImage(image, 0, 0, width, height);
  sCtx.filter = 'none';

  sCtx.globalCompositeOperation = 'destination-in';
  const maskGrad = sCtx.createLinearGradient(0, 0, 0, height);
  const rampStart = Math.max(0.05, dofTableStart - 0.14);
  maskGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  maskGrad.addColorStop(rampStart, 'rgba(0, 0, 0, 0)');
  maskGrad.addColorStop(dofTableStart, 'rgba(0, 0, 0, 1)');
  maskGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
  sCtx.fillStyle = maskGrad;
  sCtx.fillRect(0, 0, width, height);
  sCtx.globalCompositeOperation = 'source-over';

  ctx.drawImage(sharpCanvas, 0, 0);

  // Subtle edge vignette for natural studio depth (keeps foreground & flasks bright)
  const vignette = ctx.createRadialGradient(
    width * 0.5, height * 0.5, Math.min(width, height) * 0.30,
    width * 0.5, height * 0.5, Math.max(width, height) * 0.74
  );
  vignette.addColorStop(0, 'rgba(8, 13, 24, 0.0)');
  vignette.addColorStop(0.7, 'rgba(8, 13, 24, 0.08)');
  vignette.addColorStop(1, 'rgba(8, 13, 24, 0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.userData.aspect = width / height;
  tex.userData.sourceImage = image;
  tex.needsUpdate = true;
  return tex;
}

export class BackgroundManager {
  constructor() {
    this.loadedTextures = {};
    this.loadingPromises = {};
    this.currentThemeIndex = 0;
    this.lastViewportW = window.innerWidth;
    this.lastViewportH = window.innerHeight;
    this.idlePreloadScheduled = false;
  }

  loadThemeTexture(theme) {
    if (this.loadedTextures[theme.id]) {
      return Promise.resolve(this.loadedTextures[theme.id]);
    }
    if (this.loadingPromises[theme.id]) {
      return this.loadingPromises[theme.id];
    }

    const promise = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const tex = processBackgroundImage(img, theme);
          this.loadedTextures[theme.id] = tex;
          resolve(tex);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (err) => reject(err);
      img.src = theme.image;
    });

    this.loadingPromises[theme.id] = promise;
    return promise;
  }

  scheduleIdlePreload() {
    if (this.idlePreloadScheduled) return;
    this.idlePreloadScheduled = true;

    const scheduleNext = () => {
      const nextTheme = ENV_THEMES.find(
        (t) => !this.loadedTextures[t.id] && !this.loadingPromises[t.id]
      );
      if (!nextTheme) {
        this.idlePreloadScheduled = false;
        return;
      }

      const runLoad = () => {
        this.loadThemeTexture(nextTheme)
          .catch((err) => {
            console.warn(`Could not preload background ${nextTheme.id}:`, err);
          })
          .finally(() => {
            scheduleNext();
          });
      };

      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(runLoad, { timeout: 2000 });
      } else {
        setTimeout(runLoad, 1200);
      }
    };

    scheduleNext();
  }

  preload() {
    this.scheduleIdlePreload();
  }

  updateCoverAspect(scene, viewportW, viewportH) {
    this.lastViewportW = viewportW || this.lastViewportW;
    this.lastViewportH = viewportH || this.lastViewportH;

    const tex = scene?.background;
    if (!tex || !tex.isTexture || !tex.userData?.aspect) return;

    const viewAspect = this.lastViewportW / Math.max(1, this.lastViewportH);
    const imgAspect = tex.userData.aspect;

    if (viewAspect > imgAspect) {
      // Viewport is wider than image: crop top/bottom
      const repeatY = imgAspect / viewAspect;
      tex.repeat.set(1, repeatY);
      tex.offset.set(0, (1 - repeatY) * 0.5);
    } else {
      // Viewport is taller than image: crop left/right
      const repeatX = viewAspect / imgAspect;
      tex.repeat.set(repeatX, 1);
      tex.offset.set((1 - repeatX) * 0.5, 0);
    }
  }

  applyTheme(themeIndex, scene, lights, onTextureReady = null) {
    this.currentThemeIndex = ((themeIndex % ENV_THEMES.length) + ENV_THEMES.length) % ENV_THEMES.length;
    const theme = ENV_THEMES[this.currentThemeIndex];

    const applyTexture = (tex) => {
      scene.background = tex;
      this.updateCoverAspect(scene, this.lastViewportW, this.lastViewportH);
      // Note: Do NOT overwrite scene.environment (keep photo-derived PMREM lighting!)
      // Note: Do NOT overwrite tableMesh.material (ShadowMaterial should stay dark!)
      if (typeof onTextureReady === 'function') {
        onTextureReady(theme, tex);
      }
    };

    if (this.loadedTextures[theme.id]) {
      applyTexture(this.loadedTextures[theme.id]);
      this.scheduleIdlePreload();
    } else {
      this.loadThemeTexture(theme)
        .then((tex) => {
          if (ENV_THEMES[this.currentThemeIndex].id === theme.id) {
            applyTexture(tex);
          }
          this.scheduleIdlePreload();
        })
        .catch((err) => {
          console.warn(`Could not load background ${theme.id}:`, err);
        });
    }

    // Harmonize scene lights with the actual light sources in the photograph
    if (lights) {
      if (lights.sun) {
        lights.sun.color.setHex(theme.sunColor);
        lights.sun.intensity = theme.sunIntensity;
        if (Array.isArray(theme.sunPosition) && theme.sunPosition.length === 3) {
          lights.sun.position.set(theme.sunPosition[0], theme.sunPosition[1], theme.sunPosition[2]);
        }
      }
      if (lights.hemi) {
        lights.hemi.color.setHex(theme.hemiSkyColor ?? 0xfff8ee);
        lights.hemi.groundColor.setHex(theme.hemiGroundColor ?? 0x6b5a4a);
        lights.hemi.intensity = theme.hemiIntensity ?? 0.68;
      }
      if (lights.ambient) {
        lights.ambient.color.setHex(theme.ambientColor);
        lights.ambient.intensity = theme.ambientIntensity;
      }
      if (lights.rim) {
        lights.rim.color.setHex(theme.rimColor);
        lights.rim.intensity = theme.rimIntensity;
        if (Array.isArray(theme.rimPosition) && theme.rimPosition.length === 3) {
          lights.rim.position.set(theme.rimPosition[0], theme.rimPosition[1], theme.rimPosition[2]);
        }
      }
    }

    return theme;
  }

  nextTheme(scene, lights, onTextureReady = null) {
    const nextIdx = (this.currentThemeIndex + 1) % ENV_THEMES.length;
    return this.applyTheme(nextIdx, scene, lights, onTextureReady);
  }

  randomize(scene, lights, onTextureReady = null) {
    let nextIdx;
    do {
      nextIdx = Math.floor(Math.random() * ENV_THEMES.length);
    } while (nextIdx === this.currentThemeIndex && ENV_THEMES.length > 1);

    return this.applyTheme(nextIdx, scene, lights, onTextureReady);
  }
}
