// Environmental Background Softening, Cover-Crop, and Scene Lighting Harmonizer

import * as THREE from 'three';

export const ENV_THEMES = [
  {
    id: 'kitchen',
    name: 'Sunlit Marble Kitchen',
    image: './backgrounds/bg_kitchen.jpg',
    sunColor: 0xfff4e0,
    sunIntensity: 2.1,
    ambientColor: 0xfbeada,
    ambientIntensity: 0.9,
    rimColor: 0xdbeafe,
    rimIntensity: 1.0,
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
    sunColor: 0xf0fff4,
    sunIntensity: 2.0,
    ambientColor: 0xd8ebd6,
    ambientIntensity: 0.88,
    rimColor: 0xbae6fd,
    rimIntensity: 1.15,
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
    sunColor: 0xfff8dc,
    sunIntensity: 2.05,
    ambientColor: 0xdcfce7,
    ambientIntensity: 0.9,
    rimColor: 0xe0f2fe,
    rimIntensity: 1.05,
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

function processBackgroundImage(image) {
  const viewMax = Math.max(window.innerWidth || 1280, window.innerHeight || 720);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const maxWidth = Math.min(1920, Math.max(960, Math.round(viewMax * dpr)));
  const srcW = image.naturalWidth || image.width || 1280;
  const srcH = image.naturalHeight || image.height || 720;
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Subtle depth-of-field blur & gentle dimming so flasks & liquids pop cleanly
  ctx.filter = 'blur(2.5px) brightness(0.84) contrast(0.96) saturate(0.92)';
  // Expand draw rect slightly so blur doesn't darken frame edges
  const pad = 12;
  ctx.drawImage(image, -pad, -pad, width + pad * 2, height + pad * 2);
  ctx.filter = 'none';

  // Soft radial vignette for natural studio depth
  const vignette = ctx.createRadialGradient(
    width * 0.5, height * 0.48, Math.min(width, height) * 0.22,
    width * 0.5, height * 0.5, Math.max(width, height) * 0.72
  );
  vignette.addColorStop(0, 'rgba(15, 23, 42, 0.06)');
  vignette.addColorStop(0.65, 'rgba(15, 23, 42, 0.16)');
  vignette.addColorStop(1, 'rgba(8, 13, 24, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // Very gentle center-band atmospheric wash where bottles sit
  const centerBand = ctx.createLinearGradient(0, height * 0.25, 0, height * 0.88);
  centerBand.addColorStop(0, 'rgba(15, 23, 42, 0.0)');
  centerBand.addColorStop(0.55, 'rgba(15, 23, 42, 0.10)');
  centerBand.addColorStop(1, 'rgba(10, 15, 28, 0.18)');
  ctx.fillStyle = centerBand;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.userData.aspect = width / height;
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
          const tex = processBackgroundImage(img);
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

  applyTheme(themeIndex, scene, lights) {
    this.currentThemeIndex = ((themeIndex % ENV_THEMES.length) + ENV_THEMES.length) % ENV_THEMES.length;
    const theme = ENV_THEMES[this.currentThemeIndex];

    const applyTexture = (tex) => {
      scene.background = tex;
      this.updateCoverAspect(scene, this.lastViewportW, this.lastViewportH);
      // Note: Do NOT overwrite scene.environment (keep studio PMREM lighting!)
      // Note: Do NOT overwrite tableMesh.material (ShadowMaterial should stay dark!)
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

    // Harmonize scene lights without disturbing table shadows
    if (lights) {
      if (lights.sun) {
        lights.sun.color.setHex(theme.sunColor);
        lights.sun.intensity = theme.sunIntensity;
      }
      if (lights.ambient) {
        lights.ambient.color.setHex(theme.ambientColor);
        lights.ambient.intensity = theme.ambientIntensity;
      }
      if (lights.rim) {
        lights.rim.color.setHex(theme.rimColor);
        lights.rim.intensity = theme.rimIntensity;
      }
    }

    return theme;
  }

  nextTheme(scene, lights) {
    const nextIdx = (this.currentThemeIndex + 1) % ENV_THEMES.length;
    return this.applyTheme(nextIdx, scene, lights);
  }

  randomize(scene, lights) {
    let nextIdx;
    do {
      nextIdx = Math.floor(Math.random() * ENV_THEMES.length);
    } while (nextIdx === this.currentThemeIndex && ENV_THEMES.length > 1);

    return this.applyTheme(nextIdx, scene, lights);
  }
}
