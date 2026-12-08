// Optics — 위젯 표면 재질의 픽셀 렌더러 (Canvas 2D, 순수 함수)
//
// 실제로 계산하는 것과 흉내 내는 것을 구분한다.
//   실제 계산: 굴절(위젯 뒤 대시보드 배경을 표면 법선에 따라 어긋나게 샘플링), 색 분산(RGB 채널별 굴절량 차이),
//             반투과 흐림(배경을 실제로 흐리게 한 뒤 투과), Fresnel 반사(시야각에 따른 반사율, Schlick 근사),
//             정반사 하이라이트(Blinn-Phong), 박막 간섭(진주: 파장별 위상차)
//   모사: 표면 두께는 둥근 모서리 SDF 위의 높이 함수로 정의한 가상의 두께다. 금속은 실제 주변이 아니라
//         가상의 스튜디오 환경을 반사한다. 위젯 '뒤'로 보이는 것은 대시보드 배경뿐이다(다른 위젯은 겹치지 않는다).
//
// 결과는 <canvas> 비트맵이므로 PNG·JPG·PDF 출력에 그대로 들어간다(backdrop-filter·SVG filter를 쓰지 않는다).

export type OpticKind = 'liquid' | 'frosted' | 'smoked' | 'pearl-iris' | 'metal';

export interface OpticParams {
  /** 표면 투명도 0~1 (1 = 거의 투명) */
  clarity: number;
  /** 배경 흐림 px */
  blur: number;
  /** 굴절 강도 0~1 */
  refraction: number;
  /** 반사 강도 0~1 */
  reflection: number;
  /** 표면 두께(가장자리 곡면 폭) px */
  thickness: number;
  /** 색 분산 0~1 */
  dispersion: number;
  /** 표면 색 [r,g,b] 0~255 */
  tint: [number, number, number];
  /** 표면 색 섞는 정도 0~1 */
  tintAmount: number;
}

export const OPTIC_DEFAULTS: Record<OpticKind, OpticParams> = {
  liquid: { clarity: 0.9, blur: 1, refraction: 0.8, reflection: 0.65, thickness: 24, dispersion: 0.4, tint: [255, 255, 255], tintAmount: 0.07 },
  frosted: { clarity: 0.6, blur: 22, refraction: 0.25, reflection: 0.45, thickness: 16, dispersion: 0.05, tint: [250, 251, 255], tintAmount: 0.42 },
  smoked: { clarity: 0.4, blur: 8, refraction: 0.6, reflection: 0.55, thickness: 22, dispersion: 0.15, tint: [14, 16, 24], tintAmount: 0.86 },
  'pearl-iris': { clarity: 0.12, blur: 30, refraction: 0.2, reflection: 0.55, thickness: 30, dispersion: 0, tint: [248, 246, 250], tintAmount: 0.78 },
  metal: { clarity: 0, blur: 0, refraction: 0, reflection: 0.9, thickness: 34, dispersion: 0, tint: [200, 204, 212], tintAmount: 1 },
};

// ── 대시보드 배경 → 그릴 수 있는 형태 ─────────────────────
type RGBA = [number, number, number, number];
export type BackdropLayer =
  | { kind: 'radial'; rx: number; ry: number; cx: number; cy: number; cxPct: boolean; cyPct: boolean; color: RGBA; stop: number }
  | { kind: 'linear'; angle: number; from: RGBA; to: RGBA; stop: number };
export interface Backdrop {
  base: RGBA;
  layers: BackdropLayer[];
  width: number;
  height: number;
}

function parseColor(s: string): RGBA | null {
  s = s.trim();
  if (s === 'transparent') return [0, 0, 0, 0];
  let m = s.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  return null;
}

/** 쉼표로 나누되 괄호 안의 쉼표는 무시 */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * 테마 배경(단색 + CSS 그라디언트 목록)을 해석한다. 이 서비스의 배경 프리셋이 쓰는 형식만 다룬다:
 * radial-gradient(Wpx Hpx at X% Y%, color, transparent P%) · linear-gradient(Ndeg, color, color P%)
 */
export function parseBackdrop(color: string, glow: string, width: number, height: number): Backdrop {
  const base = parseColor(color) ?? [240, 241, 245, 1];
  const layers: BackdropLayer[] = [];
  for (const g of splitTop(glow)) {
    const rm = g.match(/^radial-gradient\((.*)\)$/s);
    if (rm) {
      const parts = splitTop(rm[1]);
      const geo = parts[0].match(/(\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px\s+at\s+(-?\d+(?:\.\d+)?)(%|px)\s+(-?\d+(?:\.\d+)?)(%|px)/);
      const c = parseColor(parts[1] ?? '');
      const stop = parseFloat((parts[2] ?? '').match(/(\d+(?:\.\d+)?)%/)?.[1] ?? '100');
      if (geo && c) layers.push({ kind: 'radial', rx: +geo[1], ry: +geo[2], cx: +geo[3], cxPct: geo[4] === '%', cy: +geo[5], cyPct: geo[6] === '%', color: c, stop });
      continue;
    }
    const lm = g.match(/^linear-gradient\((.*)\)$/s);
    if (lm) {
      const parts = splitTop(lm[1]);
      let angle = 180;
      let i = 0;
      const am = parts[0].match(/^(-?\d+(?:\.\d+)?)deg$/);
      if (am) {
        angle = +am[1];
        i = 1;
      }
      const from = parseColor(parts[i]?.replace(/\s+\d+%$/, '') ?? '');
      const to = parseColor(parts[i + 1]?.replace(/\s+\d+(\.\d+)?%$/, '') ?? '');
      const stop = parseFloat((parts[i + 1] ?? '').match(/(\d+(?:\.\d+)?)%/)?.[1] ?? '100');
      if (from && to) layers.push({ kind: 'linear', angle, from, to, stop });
    }
  }
  return { base, layers, width, height };
}

const css = (c: RGBA) => `rgba(${c[0]},${c[1]},${c[2]},${c[3]})`;

/** 배경의 (ox,oy)부터 w×h 영역을 ctx에 s배 해상도로 그린다 */
export function paintBackdrop(ctx: CanvasRenderingContext2D, b: Backdrop, ox: number, oy: number, w: number, h: number, s: number) {
  ctx.save();
  ctx.setTransform(s, 0, 0, s, -ox * s, -oy * s);
  ctx.fillStyle = css(b.base);
  ctx.fillRect(ox, oy, w, h);
  // CSS는 앞의 레이어가 위 → 뒤에서부터 그린다
  for (const L of [...b.layers].reverse()) {
    if (L.kind === 'radial') {
      const cx = L.cxPct ? (L.cx / 100) * b.width : L.cx;
      const cy = L.cyPct ? (L.cy / 100) * b.height : L.cy;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, L.ry / L.rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L.rx);
      g.addColorStop(0, css(L.color));
      g.addColorStop(Math.min(1, L.stop / 100), css([L.color[0], L.color[1], L.color[2], 0]));
      ctx.fillStyle = g;
      const k = L.rx / L.ry;
      ctx.fillRect(ox - cx - 10, (oy - cy) * k - 10, w + 20, h * k + 20);
      ctx.restore();
    } else {
      const a = ((L.angle - 90) * Math.PI) / 180;
      const len = Math.abs(b.width * Math.cos(a)) + Math.abs(b.height * Math.sin(a));
      const cx = b.width / 2;
      const cy = b.height / 2;
      const g = ctx.createLinearGradient(cx - (Math.cos(a) * len) / 2, cy - (Math.sin(a) * len) / 2, cx + (Math.cos(a) * len) / 2, cy + (Math.sin(a) * len) / 2);
      g.addColorStop(0, css(L.from));
      g.addColorStop(Math.min(1, L.stop / 100), css(L.to));
      ctx.fillStyle = g;
      ctx.fillRect(ox, oy, w, h);
    }
  }
  ctx.restore();
}

/** 배경의 평균 밝기(0~1) — 투명한 재질 위 글자색을 고를 때 */
export function backdropLuminance(b: Backdrop) {
  let [r, g, bl] = b.base;
  for (const L of b.layers) {
    const c = L.kind === 'radial' ? L.color : L.from;
    const a = c[3] * 0.25;
    r = r * (1 - a) + c[0] * a;
    g = g * (1 - a) + c[1] * a;
    bl = bl * (1 - a) + c[2] * a;
  }
  return (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255;
}

// ── 흐림: 3회 상자 흐림 ≈ 가우시안 (Safari에는 canvas filter가 없어 직접 계산) ──
function boxBlur(src: Uint8ClampedArray, w: number, h: number, r: number) {
  if (r < 1) return src;
  const tmp = new Uint8ClampedArray(src.length);
  const pass = (a: Uint8ClampedArray, b: Uint8ClampedArray, horizontal: boolean) => {
    const n = horizontal ? w : h;
    const m = horizontal ? h : w;
    const win = r * 2 + 1;
    for (let j = 0; j < m; j++) {
      for (let ch = 0; ch < 4; ch++) {
        let acc = 0;
        const at = (i: number) => {
          const k = Math.min(n - 1, Math.max(0, i));
          return (horizontal ? j * w + k : k * w + j) * 4 + ch;
        };
        for (let i = -r; i <= r; i++) acc += a[at(i)];
        for (let i = 0; i < n; i++) {
          b[(horizontal ? j * w + i : i * w + j) * 4 + ch] = acc / win;
          acc += a[at(i + r + 1)] - a[at(i - r)];
        }
      }
    }
  };
  let a = src;
  let b = tmp;
  for (let k = 0; k < 3; k++) {
    pass(a, b, true);
    pass(b, a, false);
  }
  void b;
  return a;
}

// ── 둥근 사각형 SDF ─────────────────────────────────────
/** 안쪽 거리(px, 안쪽이 +)와 바깥 방향 단위벡터 */
function sdf(px: number, py: number, w: number, h: number, r: number): [number, number, number] {
  const hx = w / 2;
  const hy = h / 2;
  const dx = px - hx;
  const dy = py - hy;
  const qx = Math.abs(dx) - (hx - r);
  const qy = Math.abs(dy) - (hy - r);
  const sx = dx < 0 ? -1 : 1;
  const sy = dy < 0 ? -1 : 1;
  if (qx > 0 && qy > 0) {
    const l = Math.hypot(qx, qy);
    return [r - l, (qx / l) * sx, (qy / l) * sy];
  }
  if (qx > qy) return [r - qx, sx, 0];
  return [r - qy, 0, sy];
}

export interface RenderInput {
  kind: OpticKind;
  params: OpticParams;
  width: number;
  height: number;
  radius: number;
  /** 대시보드 안에서 위젯 왼쪽 위 좌표 */
  x: number;
  y: number;
  backdrop: Backdrop;
  /** 픽셀 배율 */
  scale: number;
}

const clamp = (v: number, a = 0, b = 255) => (v < a ? a : v > b ? b : v);

/** 재질 하나를 canvas에 그린다. 반환: 계산에 걸린 시간(ms) */
export function renderOptic(canvas: HTMLCanvasElement, inp: RenderInput): number {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const { kind, params: P, width, height, radius, x, y, backdrop, scale } = inp;
  const s = scale;
  const W = Math.max(1, Math.round(width * s));
  const H = Math.max(1, Math.round(height * s));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 0;

  // 1) 위젯 뒤 배경 (굴절로 밖에서 끌어올 수 있게 여백 m을 둔다)
  const m = Math.ceil(P.thickness * 1.6 + 8);
  const SW = W + 2 * Math.round(m * s);
  const SH = H + 2 * Math.round(m * s);
  const ms = Math.round(m * s);
  const bg = document.createElement('canvas');
  bg.width = SW;
  bg.height = SH;
  const bctx = bg.getContext('2d', { willReadFrequently: true })!;
  if (kind !== 'metal') paintBackdrop(bctx, backdrop, x - m, y - m, width + 2 * m, height + 2 * m, s);
  let src: Uint8ClampedArray = bctx.getImageData(0, 0, SW, SH).data;
  if (P.blur > 0 && kind !== 'metal') src = boxBlur(new Uint8ClampedArray(src), SW, SH, Math.max(1, Math.round((P.blur * s) / 2)));

  const out = ctx.createImageData(W, H);
  const o = out.data;
  const T = Math.max(1, P.thickness * s);
  const R = Math.min(radius * s, W / 2, H / 2);
  // 빛: 왼쪽 위 앞쪽
  const L = [-0.45, -0.75, 0.48];
  const Ll = Math.hypot(L[0], L[1], L[2]);
  const Lx = L[0] / Ll;
  const Ly = L[1] / Ll;
  const Lz = L[2] / Ll;
  const Hx = Lx;
  const Hy = Ly;
  const Hz = Lz + 1;
  const Hl = Math.hypot(Hx, Hy, Hz);
  const tint = P.tint;
  const sample = (sx: number, sy: number, ch: number) => {
    const ix = Math.min(SW - 1, Math.max(0, Math.round(sx)));
    const iy = Math.min(SH - 1, Math.max(0, Math.round(sy)));
    return src[(iy * SW + ix) * 4 + ch];
  };

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const i = (py * W + px) * 4;
      const [d, gx, gy] = sdf(px + 0.5, py + 0.5, W, H, R);
      if (d < -0.5) {
        o[i + 3] = 0;
        continue;
      }
      // 높이 함수: 가장자리 폭 T 안에서 원호 단면 → 법선
      let nx = 0;
      let ny = 0;
      let nz = 1;
      let u = 0;
      if (d < T) {
        u = 1 - Math.max(0, d) / T; // 가장자리 1 → 안쪽 0
        const slope = u / Math.sqrt(Math.max(0.02, 1 - u * u));
        nx = gx * slope;
        ny = gy * slope;
        const l = Math.hypot(nx, ny, 1);
        nx /= l;
        ny /= l;
        nz = 1 / l;
      }
      const cosT = nz;
      // Fresnel (Schlick, F0=0.04 유리)
      const fres = 0.04 + 0.96 * Math.pow(1 - cosT, 5);
      const spec = Math.pow(Math.max(0, (nx * Hx + ny * Hy + nz * Hz) / Hl), 70);
      const diff = Math.max(0, nx * Lx + ny * Ly + nz * Lz);

      let r: number;
      let g: number;
      let b: number;
      if (kind === 'metal') {
        // 가상의 스튜디오 환경 반사(모사): 반사 벡터의 y로 하늘·수평선·바닥 띠를 고른다
        const ry = 2 * nz * ny - 0;
        const band = 0.5 + 0.5 * Math.tanh((ry + (py / H - 0.5) * 0.9) * 3.2);
        const env = 70 + 150 * (1 - band) + 30 * Math.sin((px / W) * 3 + ry * 4);
        const base = (tint[0] + tint[1] + tint[2]) / 3;
        const v = base * 0.55 + env * 0.45;
        r = v * (tint[0] / base);
        g = v * (tint[1] / base);
        b = v * (tint[2] / base) + 6;
        const rim = u > 0 ? 40 * u * (ny < 0 ? 1 : -0.6) : 0;
        r += rim + 255 * spec * P.reflection;
        g += rim + 255 * spec * P.reflection;
        b += rim + 255 * spec * P.reflection;
      } else {
        // 굴절: 바깥 방향으로 끌어와 가장자리에서 배경이 휘어 보인다 + 평평한 면의 약한 확대
        const k = P.refraction * T * 1.25 * u * u;
        const cx = (px - W / 2) * 0.025 * P.refraction;
        const cy = (py - H / 2) * 0.025 * P.refraction;
        const bx = px + ms - cx;
        const by = py + ms - cy;
        const dsp = P.dispersion * 0.22;
        r = sample(bx + nx * k * (1 + dsp) * 1.0 + gx * k * (1 + dsp), by + ny * k * (1 + dsp) + gy * k * (1 + dsp), 0);
        g = sample(bx + nx * k + gx * k, by + ny * k + gy * k, 1);
        b = sample(bx + nx * k * (1 - dsp) + gx * k * (1 - dsp), by + ny * k * (1 - dsp) + gy * k * (1 - dsp), 2);
        // 투과 + 표면색
        const ta = P.tintAmount * (1 - P.clarity * 0.5);
        r = r * (1 - ta) + tint[0] * ta;
        g = g * (1 - ta) + tint[1] * ta;
        b = b * (1 - ta) + tint[2] * ta;
        if (kind === 'pearl-iris') {
          // 박막 간섭: 두께가 위치에 따라 천천히 변하는 막(약 300~700nm)에서 R·G·B 파장별 반사 위상
          const film = 420 + 170 * Math.sin((px / W) * 2.3 + (py / H) * 1.7) + 90 * Math.cos((px / W) * 5.1 - (py / H) * 3.3) + 140 * u;
          const cosR = Math.sqrt(1 - (1 - cosT * cosT) / 1.9);
          const ph = 4 * Math.PI * 1.38 * film * cosR;
          const ir = 0.5 + 0.5 * Math.cos(ph / 650 + Math.PI);
          const ig = 0.5 + 0.5 * Math.cos(ph / 532 + Math.PI);
          const ib = 0.5 + 0.5 * Math.cos(ph / 450 + Math.PI);
          const amt = 0.16 + 0.22 * u;
          r = r * (1 - amt) + 255 * (0.72 + 0.28 * ir) * amt;
          g = g * (1 - amt) + 255 * (0.72 + 0.28 * ig) * amt;
          b = b * (1 - amt) + 255 * (0.72 + 0.28 * ib) * amt;
          // 무광 진주 몸체의 부드러운 음영
          const shade = 0.92 + 0.1 * diff;
          r *= shade;
          g *= shade;
          b *= shade;
        }
        // 반사: Fresnel + 정반사 + 가장자리 윗변 하이라이트 선
        const refl = P.reflection;
        // 가장자리 1.5px: 빛을 받는 윗변·왼변은 밝게, 반대편은 옅게
        const facing = -(gx * Lx + gy * Ly);
        const edgeLine = d < 1.5 * s ? 0.25 + 0.45 * Math.max(0, facing) : 0;
        const add = 255 * (fres * refl * 0.45 + spec * refl * 0.8 + edgeLine * refl);
        // 두께에 의한 흡수: 빛 반대편 곡면이 살짝 어둡다
        if (u > 0) {
          const shade = 1 - 0.1 * u * Math.max(0, -facing) * (0.5 + refl * 0.5);
          r *= shade;
          g *= shade;
          b *= shade;
        }
        const dark = kind === 'smoked' ? 0.6 : 1;
        r += add * dark;
        g += add * dark;
        b += add * dark;
        // 아래쪽 가장자리: 빛이 모이는 밝은 띠(투과 집광)
        if (u > 0 && ny > 0.3 && kind !== 'smoked') {
          const c = 34 * u * ny * refl;
          r += c;
          g += c;
          b += c;
        }
      }
      const aEdge = d < 0.5 ? clamp(d + 0.5, 0, 1) : 1;
      o[i] = clamp(r);
      o[i + 1] = clamp(g);
      o[i + 2] = clamp(b);
      o[i + 3] = Math.round(255 * aEdge);
    }
  }
  ctx.putImageData(out, 0, 0);
  return (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
}
