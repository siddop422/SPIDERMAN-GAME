import * as THREE from 'three';

export interface CityTextureSet {
  asphaltMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  glassBlueMap: THREE.CanvasTexture;
  glassBlueRoughness: THREE.CanvasTexture;
  glassBumpMap: THREE.CanvasTexture;
  glassGoldMap: THREE.CanvasTexture;
  masonryBrickMap: THREE.CanvasTexture;
  masonryBumpMap: THREE.CanvasTexture;
  storefrontMap: THREE.CanvasTexture;
  helipadMap: THREE.CanvasTexture;
  suitCrimsonMap: THREE.CanvasTexture;
  suitCobaltMap: THREE.CanvasTexture;
  suitMaskMap: THREE.CanvasTexture;
  suitVanguardMap: THREE.CanvasTexture;
  suitMaskVanguardMap: THREE.CanvasTexture;
  suitFutureMap: THREE.CanvasTexture;
  suitMaskFutureMap: THREE.CanvasTexture;
  suitStealthMap: THREE.CanvasTexture;
  suitSymbioteMap: THREE.CanvasTexture;
  suitScarletMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeAsphaltRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f252e';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear tracks
  ctx.fillStyle = 'rgba(15, 19, 24, 0.25)';
  ctx.fillRect(110, 0, 44, 512);
  ctx.fillRect(184, 0, 44, 512);
  ctx.fillRect(284, 0, 44, 512);
  ctx.fillRect(358, 0, 44, 512);

  // Double yellow center line
  ctx.fillStyle = '#eab308';
  ctx.fillRect(249, 0, 4, 512);
  ctx.fillRect(259, 0, 4, 512);

  // Dashed lane lines
  ctx.fillStyle = '#e2e8f0';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(132, y, 4, 34);
    ctx.fillRect(376, y, 4, 34);
  }

  // Edge shoulder lines
  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.fillRect(14, 0, 3, 512);
  ctx.fillRect(495, 0, 3, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 256, 256);

  const tile = 64;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const shade = ((row * 7 + col * 13) % 5) * 4;
      ctx.fillStyle = `rgb(${96 + shade}, ${110 + shade}, ${128 + shade})`;
      ctx.fillRect(col * tile + 2, row * tile + 2, tile - 4, tile - 4);
    }
  }

  for (let i = 0; i < 1200; i++) {
    const x = (i * 53) % 256;
    const y = (i * 101) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.06)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeGlassCurtainWallTextures(
  maxAnisotropy: number,
  frameColor: string,
  litColors: string[],
  darkGlass: string,
): {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 512;
  cCanvas.height = 1024;
  const ctx = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 1024;
  const rCtx = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 1024;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = frameColor;
  ctx.fillRect(0, 0, 512, 1024);

  rCtx.fillStyle = 'rgb(195, 195, 195)';
  rCtx.fillRect(0, 0, 512, 1024);

  // Raised mullions (bright in bump map)
  bCtx.fillStyle = 'rgb(220, 220, 220)';
  bCtx.fillRect(0, 0, 512, 1024);

  const cols = 8;
  const rows = 20;
  const padX = 8;
  const padY = 10;
  const winW = (512 - padX * (cols + 1)) / cols;
  const winH = (1024 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(0, r * (winH + padY), 512, 4);

    for (let c = 0; c < cols; c++) {
      const x = padX + c * (winW + padX);
      const y = padY + r * (winH + padY);
      const hash = ((r * 37 + c * 19 + r * c) % 17) / 17;

      const grad = ctx.createLinearGradient(x, y, x, y + winH);
      if (hash > 0.72) {
        const tint = litColors[(r + c) % litColors.length];
        grad.addColorStop(0, tint);
        grad.addColorStop(1, '#334155');
      } else if (hash > 0.32) {
        grad.addColorStop(0, '#475569');
        grad.addColorStop(0.55, darkGlass);
        grad.addColorStop(1, '#0f172a');
      } else {
        grad.addColorStop(0, darkGlass);
        grad.addColorStop(1, '#090f1a');
      }

      ctx.fillStyle = grad;
      ctx.fillRect(x, y, winW, winH);

      if (hash > 0.45 && hash <= 0.72) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
        ctx.fillRect(x + 2, y + 2, winW - 4, winH * 0.35);
      }

      // Glossy glass pane
      rCtx.fillStyle = 'rgb(40, 40, 40)';
      rCtx.fillRect(x, y, winW, winH);

      // Recessed window pane in bump map
      bCtx.fillStyle = 'rgb(70, 70, 70)';
      bCtx.fillRect(x, y, winW, winH);
    }
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { colorMap, roughnessMap, bumpMap };
}

function makeMasonryBrickTextures(maxAnisotropy: number): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = '#5c4b45';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = 'rgb(185, 185, 185)';
  bCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, 512, 2);
    bCtx.fillStyle = 'rgb(140, 140, 140)';
    bCtx.fillRect(0, y, 512, 2);
  }

  const cols = 6;
  const rows = 8;
  const padX = 18;
  const padY = 16;
  const winW = (512 - padX * (cols + 1)) / cols;
  const winH = (512 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (winW + padX);
      const y = padY + r * (winH + padY);
      const hash = ((r * 29 + c * 43) % 13) / 13;

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x - 3, y - 4, winW + 6, 4);
      ctx.fillRect(x - 3, y + winH, winW + 6, 4);
      bCtx.fillStyle = 'rgb(245, 245, 245)';
      bCtx.fillRect(x - 3, y - 4, winW + 6, 4);
      bCtx.fillRect(x - 3, y + winH, winW + 6, 4);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, winW, winH);
      bCtx.fillStyle = 'rgb(50, 50, 50)';
      bCtx.fillRect(x, y, winW, winH);

      ctx.fillStyle = hash > 0.68 ? '#fde68a' : hash > 0.35 ? '#334155' : '#0f172a';
      ctx.fillRect(x + 4, y + 4, winW - 8, winH - 8);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 4, y + winH * 0.5 - 1, winW - 8, 2);
      ctx.fillRect(x + winW * 0.5 - 1, y + 4, 2, winH - 8);
    }
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap };
}

function makeStorefrontTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d3542';
  ctx.fillRect(0, 0, 512, 128);

  // Upper granite cornice band
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 114, 512, 14);

  // Ground-floor retail glass bays & stone piers
  const canopies = ['#1e293b', '#334155', '#134e4a', '#7f1d1d'];
  for (let idx = 0, x = 14; x < 512; idx++, x += 64) {
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(x, 22, 46, 92);
    ctx.fillStyle = idx % 3 === 0 ? '#fde68a' : '#bae6fd';
    ctx.globalAlpha = idx % 3 === 0 ? 0.28 : 0.16;
    ctx.fillRect(x + 4, 28, 38, 76);
    ctx.globalAlpha = 1;
    // Vertical mullion
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 22, 28, 2, 76);
    // Subtle architectural canopy bar
    ctx.fillStyle = canopies[idx % canopies.length];
    ctx.fillRect(x - 2, 18, 50, 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeHelipadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.arc(128, 128, 84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(86, 76, 18, 104);
  ctx.fillRect(152, 76, 18, 104);
  ctx.fillRect(86, 118, 84, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeSuitTexture(
  maxAnisotropy: number,
  baseHex: string,
  withWebbing: boolean,
  lineColor = 'rgba(10, 14, 24, 0.88)',
  accentPiping = 'rgba(15, 23, 42, 0.45)',
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle muscle-contour shading bands across UV wrap so limbs & torso pop with athletic depth
  const shadeGrad = ctx.createLinearGradient(0, 0, size, 0);
  shadeGrad.addColorStop(0, 'rgba(0, 0, 0, 0.18)');
  shadeGrad.addColorStop(0.25, 'rgba(255, 255, 255, 0.09)');
  shadeGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.06)');
  shadeGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.09)');
  shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, size, size);

  // Crisp micro-hex athletic compression weave
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 1.25;
  const stepX = 16;
  const stepY = 14;
  ctx.beginPath();
  for (let row = 0; row <= size / stepY + 1; row++) {
    const y = row * stepY;
    const xOff = (row % 2) * (stepX * 0.5);
    for (let col = -1; col <= size / stepX + 1; col++) {
      const x = col * stepX + xOff;
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 4);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
    }
  }
  ctx.stroke();

  if (withWebbing) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 4.2;
    for (let x = 0; x <= size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += 56) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x < size; x += 64) {
        ctx.quadraticCurveTo(x + 32, y + 14, x + 64, y);
      }
      ctx.stroke();
    }
  } else {
    // Tactical carbon armor seam & circuit piping
    ctx.strokeStyle = accentPiping;
    ctx.lineWidth = 3.2;
    for (let x = 32; x <= size; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    ctx.lineWidth = 2;
    for (let y = 48; y <= size; y += 96) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + 24);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeMaskTexture(
  maxAnisotropy: number,
  baseHex: string,
  lineColor = 'rgba(10, 14, 24, 0.9)',
  radialOnly = false,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.48;

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 3.8;

  if (!radialOnly) {
    for (let r = 34; r <= 320; r += 38) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const spokes = radialOnly ? 8 : 14;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 380, cy + Math.sin(a) * 380);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCityTextureSet(maxAnisotropy: number): CityTextureSet {
  const asphaltMap = makeAsphaltRoadTexture(maxAnisotropy);
  const sidewalkMap = makeSidewalkTexture(maxAnisotropy);
  const blueGlass = makeGlassCurtainWallTextures(
    maxAnisotropy,
    '#334155',
    ['#bae6fd', '#e0f2fe', '#7dd3fc'],
    '#1e3a5f',
  );
  const goldGlass = makeGlassCurtainWallTextures(
    maxAnisotropy,
    '#475569',
    ['#fde68a', '#fef3c7', '#cbd5e1'],
    '#1e293b',
  );
  const masonry = makeMasonryBrickTextures(maxAnisotropy);
  const storefrontMap = makeStorefrontTexture(maxAnisotropy);
  const helipadMap = makeHelipadTexture(maxAnisotropy);
  const suitCrimsonMap = makeSuitTexture(maxAnisotropy, '#e11d2a', true);
  const suitCobaltMap = makeSuitTexture(maxAnisotropy, '#1d4ed8', false);
  const suitMaskMap = makeMaskTexture(maxAnisotropy, '#e11d2a');

  const suitVanguardMap = makeSuitTexture(
    maxAnisotropy,
    '#b91c1c',
    true,
    'rgba(251, 191, 36, 0.85)',
  );
  const suitMaskVanguardMap = makeMaskTexture(
    maxAnisotropy,
    '#b91c1c',
    'rgba(251, 191, 36, 0.9)',
  );
  const suitFutureMap = makeSuitTexture(
    maxAnisotropy,
    '#172554',
    false,
    'rgba(239, 68, 68, 0.65)',
    'rgba(239, 68, 68, 0.72)',
  );
  const suitMaskFutureMap = makeMaskTexture(
    maxAnisotropy,
    '#172554',
    'rgba(239, 68, 68, 0.85)',
    true,
  );
  const suitStealthMap = makeSuitTexture(
    maxAnisotropy,
    '#18181b',
    false,
    'rgba(16, 185, 129, 0.5)',
    'rgba(16, 185, 129, 0.55)',
  );
  const suitSymbioteMap = makeSuitTexture(
    maxAnisotropy,
    '#09090b',
    false,
    'rgba(248, 250, 252, 0.28)',
    'rgba(248, 250, 252, 0.22)',
  );
  const suitScarletMap = makeSuitTexture(
    maxAnisotropy,
    '#e11d48',
    false,
    'rgba(15, 23, 42, 0.55)',
    'rgba(15, 23, 42, 0.55)',
  );

  return {
    asphaltMap,
    sidewalkMap,
    glassBlueMap: blueGlass.colorMap,
    glassBlueRoughness: blueGlass.roughnessMap,
    glassBumpMap: blueGlass.bumpMap,
    glassGoldMap: goldGlass.colorMap,
    masonryBrickMap: masonry.colorMap,
    masonryBumpMap: masonry.bumpMap,
    storefrontMap,
    helipadMap,
    suitCrimsonMap,
    suitCobaltMap,
    suitMaskMap,
    suitVanguardMap,
    suitMaskVanguardMap,
    suitFutureMap,
    suitMaskFutureMap,
    suitStealthMap,
    suitSymbioteMap,
    suitScarletMap,
    dispose: () => {
      asphaltMap.dispose();
      sidewalkMap.dispose();
      blueGlass.colorMap.dispose();
      blueGlass.roughnessMap.dispose();
      blueGlass.bumpMap.dispose();
      goldGlass.colorMap.dispose();
      goldGlass.roughnessMap.dispose();
      goldGlass.bumpMap.dispose();
      masonry.colorMap.dispose();
      masonry.bumpMap.dispose();
      storefrontMap.dispose();
      helipadMap.dispose();
      suitCrimsonMap.dispose();
      suitCobaltMap.dispose();
      suitMaskMap.dispose();
      suitVanguardMap.dispose();
      suitMaskVanguardMap.dispose();
      suitFutureMap.dispose();
      suitMaskFutureMap.dispose();
      suitStealthMap.dispose();
      suitSymbioteMap.dispose();
      suitScarletMap.dispose();
    },
  };
}
