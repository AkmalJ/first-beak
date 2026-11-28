// FIRST BEAK — every surface texture is painted on a canvas at runtime:
// dirt, grass, wood planks, barn boards, plaid cloth, denim, feathers, soil.
// No image files, so the game stays fully offline, but nothing is a flat
// colour any more.

import * as THREE from 'three';

function canvasTexture(size, painter, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  painter(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function speckle(ctx, s, colors, count, rMin, rMax) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
    ctx.globalAlpha = 0.12 + Math.random() * 0.25;
    const r = rMin + Math.random() * (rMax - rMin);
    ctx.beginPath();
    ctx.arc(Math.random() * s, Math.random() * s, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function dirtTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#8a653c'; ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, ['#77572f', '#9c7c50', '#6b4a2a', '#ab8a5c'], 900, 1, 5);
    speckle(ctx, s, ['#bfa06c'], 120, 0.5, 1.6);
    // wheel ruts: two darker worn lines
    ctx.fillStyle = 'rgba(70,48,24,0.22)';
    ctx.fillRect(s * 0.22, 0, s * 0.09, s);
    ctx.fillRect(s * 0.7, 0, s * 0.09, s);
  }, 3, 60);
}

export function grassTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#77743a'; ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, ['#6a7034', '#868248', '#5d662c', '#989052'], 1100, 1, 4);
    // grass strokes
    ctx.strokeStyle = 'rgba(90,100,44,0.5)';
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2 - Math.random() * 4, y - 4 - Math.random() * 4); ctx.stroke();
    }
  }, 24, 60);
}

export function soilTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#66502e'; ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, ['#574325', '#77603a', '#4a381d'], 800, 1, 5);
    speckle(ctx, s, ['#b7a05a', '#c9b96e'], 90, 1, 3); // fallen corn leaf flecks
  }, 3, 44);
}

export function woodTexture(base = '#8a6844', dark = '#5f452c') {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, s, s);
    const planks = 4, ph = s / planks;
    for (let p = 0; p < planks; p++) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, p * ph - 1, s, 2.5);
      // grain lines
      for (let i = 0; i < 9; i++) {
        ctx.strokeStyle = `rgba(60,40,20,${0.08 + Math.random() * 0.12})`;
        ctx.lineWidth = 1 + Math.random();
        const y = p * ph + Math.random() * ph;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.3, y + 3, s * 0.6, y - 3, s, y + 2);
        ctx.stroke();
      }
      // knots
      ctx.fillStyle = 'rgba(50,32,14,0.5)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, p * ph + ph / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    void dark;
  }, 1, 1);
}

export function barnTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#a03a28'; ctx.fillRect(0, 0, s, s);
    const planks = 6, pw = s / planks;
    for (let p = 0; p < planks; p++) {
      ctx.fillStyle = p % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(p * pw, 0, pw, s);
      ctx.fillStyle = 'rgba(40,10,5,0.55)';
      ctx.fillRect(p * pw - 1, 0, 2.2, s);
      for (let i = 0; i < 5; i++) {
        ctx.strokeStyle = `rgba(70,20,10,${0.1 + Math.random() * 0.1})`;
        const x = p * pw + Math.random() * pw;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 2, s); ctx.stroke();
      }
    }
    speckle(ctx, s, ['#8c3222', '#b54830'], 200, 1, 4);
  }, 2, 1);
}

export function plaidTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#b03a2e'; ctx.fillRect(0, 0, s, s);
    const band = s / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(60,16,12,0.4)';
      ctx.fillRect(i * band, 0, band * 0.42, s);
      ctx.fillRect(0, i * band, s, band * 0.42);
      ctx.fillStyle = 'rgba(255,214,150,0.35)';
      ctx.fillRect(i * band + band * 0.5, 0, 3, s);
      ctx.fillRect(0, i * band + band * 0.5, s, 3);
    }
  }, 2, 2);
}

export function denimTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#33549e'; ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, ['#2c4a8c', '#3d5fae', '#27407c'], 700, 1, 3);
    ctx.strokeStyle = 'rgba(216,164,65,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(10, 10, s - 20, s - 20);
    ctx.setLineDash([]);
  }, 1, 1);
}

export function featherTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#9c7c50'; ctx.fillRect(0, 0, s, s);
    // layered feather barbs: overlapping arcs in browns and cream
    const cols = ['#8a6538', '#b08e58', '#7a5830', '#d9c096'];
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 7; x++) {
        ctx.fillStyle = cols[(x + y) % cols.length];
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.ellipse(x * 38 + (y % 2) * 18, y * 30 + 12, 21, 12, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }, 1, 1);
}

export function signTexture(lines, bg = '#e9dcbc', fg = '#5d3a1a') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = fg; ctx.lineWidth = 10; ctx.strokeRect(12, 12, 488, 232);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = lines.length > 1 ? 62 : 82;
  ctx.font = `bold ${size}px Georgia, serif`;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest > 460) {
    size = Math.floor(size * (460 / widest));
    ctx.font = `bold ${size}px Georgia, serif`;
  }
  lines.forEach((line, i) => {
    ctx.fillText(line, 256, 128 + (i - (lines.length - 1) / 2) * (size + 14));
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---- Photographic textures (Poly Haven, CC0), bundled in game/assets ----
// Loaded through one manager so screenshot staging can wait for them.
export const textureManager = new THREE.LoadingManager();
const photoLoader = new THREE.TextureLoader(textureManager);

export function photoTexture(file, repeatX = 1, repeatY = 1) {
  const tex = photoLoader.load(`./assets/${file}`);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Full PBR set for one Poly Haven texture: colour + normal + roughness +
// ambient occlusion, all sharing one repeat. `base` is the file stem, e.g.
// 'wood_floor_worn' loads wood_floor_worn.jpg / _nor / _rough / _ao.
export function photoPBR(base, repeatX = 1, repeatY = 1, { ao = true } = {}) {
  const load = (suffix, srgb) => {
    const tex = photoLoader.load(`./assets/${base}${suffix}.jpg`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const maps = {
    map: load('', true),
    normalMap: load('_nor', false),
    roughnessMap: load('_rough', false),
  };
  if (ao) {
    maps.aoMap = load('_ao', false);
    maps.aoMap.channel = 0; // share the main UVs
  }
  return maps;
}

export function leafSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(232,139,58,1)');
  grad.addColorStop(0.7, 'rgba(214,110,40,0.9)');
  grad.addColorStop(1, 'rgba(200,95,32,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(32, 32, 26, 17, 0.6, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function flameTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 96, 6, 64, 80, 70);
  grad.addColorStop(0, '#fff3b0');
  grad.addColorStop(0.35, '#ffb03a');
  grad.addColorStop(0.7, '#ff6a1f');
  grad.addColorStop(1, 'rgba(120,20,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
