import * as THREE from 'three';
import { DEVICE_TIER } from '../../lib/deviceTier';

export type AegisBadgeKey = 'context' | 'tool' | 'state' | 'recovery';
export type FraudShieldCardKey = 'chart' | 'card' | 'rupee' | 'alert';

interface CachedRelicTextures {
  aegisBadges: Record<AegisBadgeKey, THREE.CanvasTexture>;
  aegisEmblem: THREE.CanvasTexture;
  aircastIndiaMap: THREE.CanvasTexture;
  aircastPm25Card: THREE.CanvasTexture;
  fraudshieldFingerprint: THREE.CanvasTexture;
  fraudshieldCards: Record<FraudShieldCardKey, THREE.CanvasTexture>;
  helpdeskHeadset: THREE.CanvasTexture;
  helpdeskWorkflow: THREE.CanvasTexture;
}

const FONT_DISPLAY = "'Space Grotesk', 'Plus Jakarta Sans', 'Satoshi', sans-serif";
const FONT_MONO = "'IBM Plex Mono', monospace";

let cachedTextures: CachedRelicTextures | null = null;

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const scale = DEVICE_TIER.hologramTextureScale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  wrapS: THREE.Wrapping = THREE.ClampToEdgeWrapping,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.wrapS = wrapS;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string,
  lineWidth = 2,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // Top-right
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // Bottom-right
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - len, y + h);
  // Bottom-left
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();
  ctx.restore();
}

function drawScanlines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  step: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function createAegisBadgeTexture(
  key: AegisBadgeKey,
  label: string,
  code: string,
): THREE.CanvasTexture {
  const created = createCanvas(512, 192);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 512, 192);

  // Outer translucent dark-amber backing
  drawRoundedRectPath(ctx, 8, 8, 496, 176, 20);
  const bgGrad = ctx.createLinearGradient(0, 8, 512, 184);
  bgGrad.addColorStop(0, 'rgba(34, 21, 7, 0.90)');
  bgGrad.addColorStop(1, 'rgba(20, 13, 5, 0.84)');
  ctx.fillStyle = bgGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  drawScanlines(ctx, 512, 192, 6, 'rgba(251, 191, 36, 0.045)');
  ctx.restore();

  // Glowing amber hairline border
  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.55)';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2.5;
  drawRoundedRectPath(ctx, 8, 8, 496, 176, 20);
  ctx.stroke();
  ctx.restore();

  // Inner subtle highlight border
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.28)';
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, 15, 15, 482, 162, 14);
  ctx.stroke();

  // Left icon reticle
  const iconCx = 78;
  const iconCy = 96;
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.fillStyle = 'rgba(245, 158, 11, 0.10)';
  ctx.lineWidth = 1.6;
  drawRoundedRectPath(ctx, iconCx - 38, iconCy - 38, 76, 76, 14);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#FBBF24';
  ctx.fillStyle = '#FBBF24';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (key === 'context') {
    // Stacked context layers
    for (let i = -1; i <= 1; i++) {
      const oy = iconCy + i * 14;
      ctx.beginPath();
      ctx.moveTo(iconCx, oy - 8);
      ctx.lineTo(iconCx + 20, oy);
      ctx.lineTo(iconCx, oy + 8);
      ctx.lineTo(iconCx - 20, oy);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (key === 'tool') {
    // Shield + checkmark gate
    ctx.beginPath();
    ctx.moveTo(iconCx, iconCy - 22);
    ctx.lineTo(iconCx + 18, iconCy - 14);
    ctx.lineTo(iconCx + 16, iconCy + 4);
    ctx.quadraticCurveTo(iconCx + 12, iconCy + 18, iconCx, iconCy + 24);
    ctx.quadraticCurveTo(iconCx - 12, iconCy + 18, iconCx - 16, iconCy + 4);
    ctx.lineTo(iconCx - 18, iconCy - 14);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(iconCx - 7, iconCy + 1);
    ctx.lineTo(iconCx - 1, iconCy + 7);
    ctx.lineTo(iconCx + 9, iconCy - 6);
    ctx.stroke();
  } else if (key === 'state') {
    // Interlocked memory nodes
    const nodes: [number, number][] = [
      [iconCx - 14, iconCy - 10],
      [iconCx + 14, iconCy - 10],
      [iconCx, iconCy + 14],
    ];
    ctx.beginPath();
    ctx.moveTo(nodes[0][0], nodes[0][1]);
    ctx.lineTo(nodes[1][0], nodes[1][1]);
    ctx.lineTo(nodes[2][0], nodes[2][1]);
    ctx.closePath();
    ctx.stroke();

    for (const [nx, ny] of nodes) {
      ctx.beginPath();
      ctx.arc(nx, ny, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#1E1205';
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Circular recovery arc + pulse
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, 19, Math.PI * 0.25, Math.PI * 1.85);
    ctx.stroke();
    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(iconCx + 12, iconCy - 17);
    ctx.lineTo(iconCx + 21, iconCy - 11);
    ctx.lineTo(iconCx + 10, iconCy - 6);
    ctx.stroke();
    // Core pulse
    ctx.beginPath();
    ctx.moveTo(iconCx - 10, iconCy);
    ctx.lineTo(iconCx - 4, iconCy);
    ctx.lineTo(iconCx - 1, iconCy - 8);
    ctx.lineTo(iconCx + 3, iconCy + 8);
    ctx.lineTo(iconCx + 6, iconCy);
    ctx.lineTo(iconCx + 11, iconCy);
    ctx.stroke();
  }
  ctx.restore();

  // Micro code tag
  ctx.fillStyle = 'rgba(251, 191, 36, 0.78)';
  ctx.font = `500 17px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(`AEGIS // ${code}`, 136, 60);

  // Main label
  ctx.fillStyle = '#FEF3C7';
  ctx.font = `600 31px ${FONT_DISPLAY}`;
  ctx.fillText(label, 136, 114);

  // Right status pip
  ctx.fillStyle = '#FBBF24';
  ctx.beginPath();
  ctx.arc(470, 58, 4.5, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas);
}

function createAegisEmblemTexture(): THREE.CanvasTexture {
  const created = createCanvas(256, 256);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;

  // Outer ambient radial halo
  const halo = ctx.createRadialGradient(cx, cy, 14, cx, cy, 116);
  halo.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
  halo.addColorStop(0.55, 'rgba(245, 158, 11, 0.12)');
  halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  // Outer precision hexagonal ring
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * 96;
    const py = cy + Math.sin(a) * 96;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Inner circle reticle
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();

  // Geometric 'A' emblem
  ctx.shadowColor = 'rgba(251, 191, 36, 0.85)';
  ctx.shadowBlur = 18;
  const goldGrad = ctx.createLinearGradient(cx, 54, cx, 196);
  goldGrad.addColorStop(0, '#FEF3C7');
  goldGrad.addColorStop(0.45, '#FBBF24');
  goldGrad.addColorStop(1, '#D97706');

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(cx - 48, 184);
  ctx.lineTo(cx, 62);
  ctx.lineTo(cx + 48, 184);
  ctx.stroke();

  // Precision crossbar
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(cx - 32, 146);
  ctx.lineTo(cx + 32, 146);
  ctx.stroke();

  // Apex core diamond
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.moveTo(cx, 102);
  ctx.lineTo(cx + 10, 118);
  ctx.lineTo(cx, 134);
  ctx.lineTo(cx - 10, 118);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  return finalizeTexture(canvas);
}

const INDIA_COASTLINE_POLY: readonly [number, number][] = [
  [68.2, 23.6],
  [69.0, 22.4],
  [70.4, 20.8],
  [72.2, 21.6],
  [72.8, 20.4],
  [72.85, 19.05],
  [73.3, 17.5],
  [73.8, 15.4],
  [74.8, 12.9],
  [76.2, 9.9],
  [77.55, 8.08],
  [78.15, 8.8],
  [79.3, 9.3],
  [79.85, 11.9],
  [80.28, 13.08],
  [80.1, 15.5],
  [82.2, 16.9],
  [83.3, 17.7],
  [85.0, 19.3],
  [86.9, 20.7],
  [88.1, 21.7],
  [88.9, 22.6],
  [88.4, 25.0],
  [88.1, 26.7],
  [89.8, 26.2],
  [91.7, 26.1],
  [91.8, 25.2],
  [92.7, 24.5],
  [92.8, 22.0],
  [94.4, 24.4],
  [95.3, 26.2],
  [97.3, 28.0],
  [96.0, 29.1],
  [93.5, 28.5],
  [91.6, 27.6],
  [88.6, 27.9],
  [88.0, 27.1],
  [84.5, 27.4],
  [80.3, 28.8],
  [79.0, 31.1],
  [78.5, 32.5],
  [79.4, 34.0],
  [77.6, 35.4],
  [74.6, 36.8],
  [73.8, 34.4],
  [74.8, 32.7],
  [74.5, 31.6],
  [73.8, 29.9],
  [70.5, 27.8],
  [69.5, 26.8],
  [70.8, 24.7],
];

const CONTEXT_LANDMASSES: readonly (readonly [number, number][])[] = [
  // Arabian Peninsula (subtle context west of India)
  [
    [35, 30],
    [48, 30],
    [56, 26],
    [59, 22],
    [54, 17],
    [45, 13],
    [43, 15],
    [39, 21],
    [35, 28],
  ],
  // Southeast Asia / Indochina (subtle context east of India)
  [
    [98, 21],
    [104, 22],
    [108, 17],
    [109, 12],
    [105, 9],
    [102, 13],
    [103, 4],
    [100, 6],
    [98, 12],
    [96, 17],
  ],
  // Sri Lanka
  [
    [80.0, 9.7],
    [81.8, 7.6],
    [80.5, 6.0],
    [79.8, 7.8],
  ],
];

const INDIA_CITIES: readonly { name: string; lon: number; lat: number }[] = [
  { name: 'DEL', lon: 77.21, lat: 28.61 },
  { name: 'MUM', lon: 72.88, lat: 19.08 },
  { name: 'KOL', lon: 88.36, lat: 22.57 },
  { name: 'BLR', lon: 77.59, lat: 12.97 },
  { name: 'CHE', lon: 80.27, lat: 13.08 },
];

function createAirCastIndiaMapTexture(): THREE.CanvasTexture {
  const created = createCanvas(1024, 512);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 1024, 512);

  const toX = (lon: number) => ((lon + 180) / 360) * 1024;
  const toY = (lat: number) => ((90 - lat) / 180) * 512;

  // Subtle equirectangular lat/lon wireframe grid (every 15 deg)
  ctx.save();
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = toX(lon);
    ctx.strokeStyle =
      lon % 45 === 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(56, 189, 248, 0.10)';
    ctx.lineWidth = lon % 45 === 0 ? 1.2 : 0.75;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = toY(lat);
    ctx.strokeStyle =
      lat === 0 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(56, 189, 248, 0.11)';
    ctx.lineWidth = lat === 0 ? 1.4 : 0.75;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle neighboring silhouettes
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.fillStyle = 'rgba(14, 165, 233, 0.05)';
  ctx.lineWidth = 1.1;
  for (const poly of CONTEXT_LANDMASSES) {
    ctx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = toX(lon);
      const y = toY(lat);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Regional telemetry radar rings centered on India
  const centerIndiaX = toX(79.5);
  const centerIndiaY = toY(21.5);
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  for (const r of [56, 92]) {
    ctx.beginPath();
    ctx.arc(centerIndiaX, centerIndiaY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Luminous vector outline of India
  ctx.save();
  ctx.beginPath();
  INDIA_COASTLINE_POLY.forEach(([lon, lat], idx) => {
    const x = toX(lon);
    const y = toY(lat);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();

  const indiaFill = ctx.createRadialGradient(
    centerIndiaX,
    centerIndiaY,
    6,
    centerIndiaX,
    centerIndiaY,
    58,
  );
  indiaFill.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
  indiaFill.addColorStop(1, 'rgba(14, 165, 233, 0.14)');
  ctx.fillStyle = indiaFill;
  ctx.fill();

  ctx.shadowColor = 'rgba(56, 189, 248, 0.95)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#7DD3FC';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // Inter-station telemetry links
  ctx.save();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.32)';
  ctx.lineWidth = 0.9;
  const pts = INDIA_CITIES.map((c) => ({ ...c, x: toX(c.lon), y: toY(c.lat) }));
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();

  // 5 glowing station dots (Delhi, Mumbai, Kolkata, Bengaluru, Chennai)
  for (const city of pts) {
    ctx.save();
    const glow = ctx.createRadialGradient(city.x, city.y, 1, city.x, city.y, 8);
    glow.addColorStop(0, 'rgba(224, 242, 254, 1)');
    glow.addColorStop(0.45, 'rgba(56, 189, 248, 0.78)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(city.x, city.y, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.arc(city.x, city.y, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.75)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(city.x, city.y, 5.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  return finalizeTexture(canvas, THREE.RepeatWrapping);
}

function createAirCastPm25CardTexture(): THREE.CanvasTexture {
  const created = createCanvas(512, 320);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;
  ctx.clearRect(0, 0, 512, 320);

  // Translucent dark-cyan backdrop
  drawRoundedRectPath(ctx, 8, 8, 496, 304, 16);
  const bgGrad = ctx.createLinearGradient(0, 8, 512, 312);
  bgGrad.addColorStop(0, 'rgba(7, 23, 36, 0.90)');
  bgGrad.addColorStop(1, 'rgba(10, 31, 46, 0.84)');
  ctx.fillStyle = bgGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  drawScanlines(ctx, 512, 320, 8, 'rgba(56, 189, 248, 0.04)');
  ctx.restore();

  // Glowing cyan border + corner ticks
  ctx.save();
  ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 8, 8, 496, 304, 16);
  ctx.stroke();
  ctx.restore();
  drawCornerBrackets(ctx, 14, 14, 484, 292, 16, '#BAE6FD', 1.8);

  // Header
  ctx.fillStyle = '#E0F2FE';
  ctx.font = `600 22px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('PM2.5 Forecast', 32, 42);

  ctx.fillStyle = '#38BDF8';
  ctx.font = `500 13px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText('CAMS · Q10–Q90', 478, 42);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(32, 64);
  ctx.lineTo(480, 64);
  ctx.stroke();

  // Chart area
  const cx0 = 66;
  const cx1 = 474;
  const cy0 = 86;
  const cy1 = 248;

  // Grid lines & Y axis ticks
  ctx.font = `400 11px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(186, 230, 253, 0.62)';
  const yTicks = [150, 100, 50, 0];
  yTicks.forEach((val, idx) => {
    const y = cy0 + (idx / (yTicks.length - 1)) * (cy1 - cy0);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx0, y);
    ctx.lineTo(cx1, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(String(val), cx0 - 10, y);
  });

  // X axis labels
  ctx.textAlign = 'center';
  ['T+0H', 'T+24H', 'T+48H', 'T+72H'].forEach((lbl, idx) => {
    const x = cx0 + (idx / 3) * (cx1 - cx0);
    ctx.fillText(lbl, x, cy1 + 18);
  });
  ctx.textAlign = 'left';

  // Quantile data points (normalized 0..150 -> y)
  const samples: readonly { t: number; q10: number; q50: number; q90: number }[] = [
    { t: 0.0, q10: 54, q50: 62, q90: 72 },
    { t: 0.16, q10: 62, q50: 76, q90: 92 },
    { t: 0.34, q10: 78, q50: 98, q90: 118 },
    { t: 0.52, q10: 84, q50: 112, q90: 138 },
    { t: 0.7, q10: 68, q50: 94, q90: 124 },
    { t: 0.86, q10: 52, q50: 78, q90: 108 },
    { t: 1.0, q10: 46, q50: 70, q90: 102 },
  ];

  const px = (t: number) => cx0 + t * (cx1 - cx0);
  const py = (val: number) => cy1 - (val / 150) * (cy1 - cy0);

  // Quantile prediction band polygon
  ctx.save();
  ctx.beginPath();
  samples.forEach((s, i) => {
    const x = px(s.t);
    const y = py(s.q90);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i];
    ctx.lineTo(px(s.t), py(s.q10));
  }
  ctx.closePath();

  const bandGrad = ctx.createLinearGradient(cx0, cy0, cx1, cy1);
  bandGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
  bandGrad.addColorStop(1, 'rgba(100, 116, 139, 0.24)');
  ctx.fillStyle = bandGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Median forecast curve
  ctx.save();
  ctx.shadowColor = 'rgba(56, 189, 248, 0.9)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  samples.forEach((s, i) => {
    const x = px(s.t);
    const y = py(s.q50);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();

  // Peak highlight marker
  const peak = samples[3];
  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath();
  ctx.arc(px(peak.t), py(peak.q50), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px(peak.t), py(peak.q50), 9.5, 0, Math.PI * 2);
  ctx.stroke();

  // Footer metrics
  ctx.fillStyle = 'rgba(186, 230, 253, 0.8)';
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.fillText('5 CITIES · 7,095 RECORDS', 32, 290);
  ctx.fillStyle = '#7DD3FC';
  ctx.textAlign = 'right';
  ctx.fillText('LIVE CI CALIBRATED', 478, 290);
  ctx.textAlign = 'left';

  return finalizeTexture(canvas);
}

function createFraudShieldFingerprintTexture(): THREE.CanvasTexture {
  const created = createCanvas(512, 512);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 262;

  // Soft luminous crimson core halo
  const halo = ctx.createRadialGradient(cx, cy, 14, cx, cy, 224);
  halo.addColorStop(0, 'rgba(225, 29, 72, 0.48)');
  halo.addColorStop(0.58, 'rgba(225, 29, 72, 0.22)');
  halo.addColorStop(1, 'rgba(225, 29, 72, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 512, 512);

  // Outer precision biometric reticle
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 92, 119, 0.82)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 206, 0, Math.PI * 2);
  ctx.stroke();
  drawCornerBrackets(ctx, 56, 50, 400, 412, 26, 'rgba(253, 164, 175, 0.96)', 3.0);
  ctx.restore();

  // Concentric whorl/loop biometric arcs rendered via parametric polylines
  // (avoids GPU Canvas2D Skia clip+ellipse+shadowBlur batch drops)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawRidgeSet = (strokeStyle: string, lineWidth: number) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;

    const ridgeCount = 13;
    for (let i = 0; i < ridgeCount; i++) {
      const rx = Math.min(132, 14 + i * 9.8);
      const ry = Math.min(168, 22 + i * 12.1);
      const centerY = cy - 10 + i * 1.1;
      const centerX = cx + Math.sin(i * 0.6) * 2.5;
      const tilt = 0.04;
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);
      const segments = i < 3 ? 2 : 3;

      for (let s = 0; s < segments; s++) {
        const start =
          (s / segments) * Math.PI * 2 +
          Math.sin(i * 1.7 + s * 2.1) * 0.25 +
          i * 0.35;
        const span = (Math.PI * 2) / segments - (0.28 + ((i + s) % 3) * 0.1);
        const steps = 20;

        ctx.beginPath();
        for (let k = 0; k <= steps; k++) {
          const theta = start + (k / steps) * span;
          const lx = rx * Math.cos(theta);
          const ly = ry * Math.sin(theta);
          const px = centerX + lx * cosT - ly * sinT;
          const py = centerY + lx * sinT + ly * cosT;
          if (k === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }
    }

    // Lower basal arch ridges within the oval footprint
    for (let j = 0; j < 4; j++) {
      const yOff = cy + 122 + j * 12;
      const halfSpan = Math.max(48, 108 - j * 16);
      ctx.beginPath();
      ctx.moveTo(cx - halfSpan, yOff + 12);
      ctx.quadraticCurveTo(cx, yOff - 16, cx + halfSpan, yOff + 12);
      ctx.stroke();
    }
  };

  drawRidgeSet('rgba(225, 29, 72, 0.5)', 12);
  drawRidgeSet('#FF5C77', 5.0);
  drawRidgeSet('rgba(253, 164, 175, 0.72)', 2.0);
  ctx.restore();

  return finalizeTexture(canvas);
}

function createFraudShieldCardTexture(key: FraudShieldCardKey): THREE.CanvasTexture {
  const created = createCanvas(256, 256);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;
  ctx.clearRect(0, 0, 256, 256);

  // Dark crimson translucent panel
  drawRoundedRectPath(ctx, 10, 10, 236, 236, 20);
  const bg = ctx.createLinearGradient(10, 10, 246, 246);
  bg.addColorStop(0, 'rgba(38, 9, 18, 0.90)');
  bg.addColorStop(1, 'rgba(22, 6, 11, 0.85)');
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.save();
  ctx.clip();
  drawScanlines(ctx, 256, 256, 7, 'rgba(244, 63, 94, 0.05)');
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(225, 29, 72, 0.6)';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = '#F43F5E';
  ctx.lineWidth = 2.4;
  drawRoundedRectPath(ctx, 10, 10, 236, 236, 20);
  ctx.stroke();
  ctx.restore();
  drawCornerBrackets(ctx, 18, 18, 220, 220, 14, 'rgba(253, 164, 175, 0.55)', 1.5);

  ctx.save();
  ctx.strokeStyle = '#FDA4AF';
  ctx.fillStyle = '#F43F5E';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const labelMap: Record<FraudShieldCardKey, string> = {
    chart: 'TELEMETRY',
    card: 'CARD AUTH',
    rupee: 'INR RAIL',
    alert: 'ANOMALY',
  };

  if (key === 'chart') {
    // Bar chart analytics
    const heights = [48, 74, 56, 108, 82];
    const barW = 20;
    const gap = 10;
    const startX = 128 - (heights.length * barW + (heights.length - 1) * gap) / 2;
    const baseY = 168;
    heights.forEach((h, idx) => {
      const bx = startX + idx * (barW + gap);
      const isSpike = idx === 3;
      ctx.fillStyle = isSpike ? '#FDA4AF' : 'rgba(244, 63, 94, 0.58)';
      drawRoundedRectPath(ctx, bx, baseY - h, barW, h, 4);
      ctx.fill();
    });
    ctx.strokeStyle = 'rgba(253, 164, 175, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(46, baseY + 4);
    ctx.lineTo(210, baseY + 4);
    ctx.stroke();
  } else if (key === 'card') {
    // Payment credit card silhouette
    drawRoundedRectPath(ctx, 44, 68, 168, 106, 12);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#FDA4AF';
    ctx.stroke();

    // Stripe
    ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.fillRect(46, 90, 164, 18);

    // EMV chip
    drawRoundedRectPath(ctx, 62, 122, 28, 22, 4);
    ctx.fillStyle = '#F43F5E';
    ctx.fill();

    ctx.fillStyle = '#FFE4E6';
    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillText('•••• 4829', 104, 140);
  } else if (key === 'rupee') {
    // Crisp Rupee ₹ symbol inside telemetry ring
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 114, 58, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#FFE4E6';
    ctx.shadowColor = 'rgba(244, 63, 94, 0.85)';
    ctx.shadowBlur = 12;
    ctx.font = `600 84px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₹', 128, 118);
  } else {
    // Warning Alert Triangle
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FDA4AF';
    ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
    ctx.beginPath();
    ctx.moveTo(128, 56);
    ctx.lineTo(192, 166);
    ctx.lineTo(64, 166);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFE4E6';
    ctx.fillRect(124, 96, 8, 36);
    ctx.beginPath();
    ctx.arc(128, 148, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = 'rgba(253, 164, 175, 0.86)';
  ctx.font = `500 16px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelMap[key], 128, 212);

  return finalizeTexture(canvas);
}

function createHelpDeskHeadsetTexture(): THREE.CanvasTexture {
  const created = createCanvas(256, 256);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;

  // Warm amber radial glow
  const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, 112);
  halo.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
  halo.addColorStop(0.6, 'rgba(217, 119, 6, 0.10)');
  halo.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle chamfered outer ring
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.85)';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = '#FBBF24';
  ctx.fillStyle = '#F59E0B';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Headset band arc
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy + 4, 54, Math.PI, 0, false);
  ctx.stroke();

  // Left & Right earcups
  drawRoundedRectPath(ctx, cx - 66, cy - 2, 20, 42, 9);
  ctx.fill();
  ctx.stroke();
  drawRoundedRectPath(ctx, cx + 46, cy - 2, 20, 42, 9);
  ctx.fill();
  ctx.stroke();

  // Boom mic curving to chin
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx + 56, cy + 36);
  ctx.quadraticCurveTo(cx + 46, cy + 68, cx + 10, cy + 68);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 8, cy + 68, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();

  // Friendly smile arc inside headset
  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.arc(cx, cy + 8, 28, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  ctx.restore();

  return finalizeTexture(canvas);
}

function createHelpDeskWorkflowTexture(): THREE.CanvasTexture {
  const created = createCanvas(384, 384);
  if (!created) return new THREE.CanvasTexture(new ImageData(1, 1) as unknown as HTMLCanvasElement);
  const { canvas, ctx } = created;
  ctx.clearRect(0, 0, 384, 384);

  // Rich high-contrast dark slate backing
  drawRoundedRectPath(ctx, 10, 10, 364, 364, 22);
  const bg = ctx.createLinearGradient(10, 10, 374, 374);
  bg.addColorStop(0, 'rgba(12, 20, 30, 0.94)');
  bg.addColorStop(1, 'rgba(10, 17, 26, 0.90)');
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.save();
  ctx.clip();
  drawScanlines(ctx, 384, 384, 8, 'rgba(96, 165, 250, 0.05)');
  ctx.restore();

  // Slate-blue luminous border
  ctx.save();
  ctx.shadowColor = 'rgba(96, 165, 250, 0.58)';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = '#60A5FA';
  ctx.lineWidth = 2.6;
  drawRoundedRectPath(ctx, 10, 10, 364, 364, 22);
  ctx.stroke();
  ctx.restore();
  drawCornerBrackets(ctx, 18, 18, 348, 348, 16, '#BFDBFE', 1.8);

  // Header
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `600 22px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('HelpDesk Workflow', 32, 46);

  ctx.fillStyle = '#60A5FA';
  ctx.font = `500 13px ${FONT_MONO}`;
  ctx.fillText('RAG + FASTAPI · SLA < 2S', 32, 70);

  ctx.strokeStyle = 'rgba(96, 165, 250, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(32, 88);
  ctx.lineTo(352, 88);
  ctx.stroke();

  const rows: readonly { symbol: string; title: string; badge: string }[] = [
    { symbol: '+', title: 'Raise Ticket', badge: '01' },
    { symbol: '↻', title: 'Track Status', badge: '02' },
    { symbol: '☑', title: 'Assign & Resolve', badge: '03' },
  ];

  rows.forEach((row, idx) => {
    const ry = 104 + idx * 80;
    drawRoundedRectPath(ctx, 32, ry, 320, 66, 12);
    ctx.fillStyle = idx === 2 ? 'rgba(59, 130, 246, 0.28)' : 'rgba(23, 42, 78, 0.42)';
    ctx.fill();
    ctx.strokeStyle = idx === 2 ? 'rgba(147, 197, 253, 0.85)' : 'rgba(96, 165, 250, 0.58)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Icon badge on left
    ctx.fillStyle = 'rgba(96, 165, 250, 0.24)';
    ctx.beginPath();
    ctx.arc(64, ry + 33, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#EFF6FF';
    ctx.font = `600 22px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText(row.symbol, 64, ry + 34);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `600 20px ${FONT_DISPLAY}`;
    ctx.fillText(row.title, 96, ry + 34);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(191, 219, 254, 0.88)';
    ctx.font = `500 13px ${FONT_MONO}`;
    ctx.fillText(row.badge, 336, ry + 34);
    ctx.textAlign = 'left';
  });

  return finalizeTexture(canvas);
}

/**
 * Returns the cached high-DPI CanvasTexture set for all 4 exhibition relics.
 */
export function getRelicTextures(): CachedRelicTextures {
  if (cachedTextures) return cachedTextures;

  cachedTextures = {
    aegisBadges: {
      context: createAegisBadgeTexture('context', 'Context Management', '01'),
      tool: createAegisBadgeTexture('tool', 'Tool Policy', '02'),
      state: createAegisBadgeTexture('state', 'State Retention', '03'),
      recovery: createAegisBadgeTexture('recovery', 'Failure Recovery', '04'),
    },
    aegisEmblem: createAegisEmblemTexture(),
    aircastIndiaMap: createAirCastIndiaMapTexture(),
    aircastPm25Card: createAirCastPm25CardTexture(),
    fraudshieldFingerprint: createFraudShieldFingerprintTexture(),
    fraudshieldCards: {
      chart: createFraudShieldCardTexture('chart'),
      card: createFraudShieldCardTexture('card'),
      rupee: createFraudShieldCardTexture('rupee'),
      alert: createFraudShieldCardTexture('alert'),
    },
    helpdeskHeadset: createHelpDeskHeadsetTexture(),
    helpdeskWorkflow: createHelpDeskWorkflowTexture(),
  };

  return cachedTextures;
}

/**
 * Disposes all cached relic CanvasTextures and resets the module cache.
 */
export function disposeRelicTextures(): void {
  if (!cachedTextures) return;

  Object.values(cachedTextures.aegisBadges).forEach((tex) => tex.dispose());
  cachedTextures.aegisEmblem.dispose();
  cachedTextures.aircastIndiaMap.dispose();
  cachedTextures.aircastPm25Card.dispose();
  cachedTextures.fraudshieldFingerprint.dispose();
  Object.values(cachedTextures.fraudshieldCards).forEach((tex) => tex.dispose());
  cachedTextures.helpdeskHeadset.dispose();
  cachedTextures.helpdeskWorkflow.dispose();

  cachedTextures = null;
}
