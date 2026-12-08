// 그래프 공통 그래픽 요소 — 값 말풍선, 발광 선(필터 없이 겹친 선), 기준선. 화면과 출력이 같게 SVG 기본 요소만 쓴다.
import type { DashboardTheme } from '@/theme-engine';

/** 글자 폭 근사 (Pretendard 기준, 숫자·한글 혼합) */
export const textW = (s: string, size: number) => [...s].reduce((a, ch) => a + (/[가-힣]/.test(ch) ? size * 0.95 : /[0-9.,%+\-−₩]/.test(ch) ? size * 0.6 : size * 0.62), 0);

/** 값 말풍선: 강조 지점 위의 둥근 라벨 + 꼬리 */
export function Callout({ x, y, text, fill, ink, size = 14, minX = 0, maxX = Infinity }: { x: number; y: number; text: string; fill: string; ink: string; size?: number; minX?: number; maxX?: number }) {
  const w = textW(text, size) + size * 1.3;
  const h = size * 1.9;
  const left = Math.min(Math.max(x - w / 2, minX), maxX - w);
  const top = y - h - 10;
  return (
    <g>
      <rect x={left} y={top} width={w} height={h} rx={h / 2} fill={fill} />
      <path d={`M${x - 5} ${top + h - 0.5}L${x} ${top + h + 6}L${x + 5} ${top + h - 0.5}Z`} fill={fill} />
      <text x={left + w / 2} y={top + h / 2 + size * 0.36} textAnchor="middle" fontSize={size} fontWeight={700} fill={ink}>
        {text}
      </text>
    </g>
  );
}

/** 발광 선: 굵고 옅은 선 두 겹 + 본선 (SVG 필터를 쓰지 않아 PNG·PDF와 화면이 같다) */
export function GlowPath({ d, color, stroke, glow = true, dash }: { d: string; color: string; stroke: number; glow?: boolean; dash?: string }) {
  return (
    <>
      {glow ? <path d={d} fill="none" stroke={color} strokeWidth={stroke * 5.5} strokeOpacity={0.08} strokeLinecap="round" strokeLinejoin="round" /> : null}
      {glow ? <path d={d} fill="none" stroke={color} strokeWidth={stroke * 2.6} strokeOpacity={0.16} strokeLinecap="round" strokeLinejoin="round" /> : null}
      <path d={d} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />
    </>
  );
}

/** 기준선(평균·목표): 점선 + 왼쪽 끝 라벨 (강조 말풍선과 겹치지 않도록 시작점에 둔다) */
export function RefLine({ x1, x2, y, label, theme, color }: { x1: number; x2: number; y: number; label: string; theme: DashboardTheme; color?: string }) {
  const c = color ?? theme.color.inkSoft;
  const w = textW(label, 12) + 12;
  return (
    <g>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke={c} strokeWidth={1.2} strokeDasharray="2 5" strokeLinecap="round" />
      <rect x={x1 + 4} y={y - 9} width={w} height={18} rx={9} fill={theme.color.surface} opacity={0.92} />
      <text x={x1 + 10} y={y + 4} fontSize={12} fontWeight={600} fill={c}>
        {label}
      </text>
    </g>
  );
}

/** Y축 폭: 가장 긴 눈금 글자에 맞춘다 (긴 원 단위 숫자가 잘리지 않게) */
export const axisWidth = (labels: string[], min = 40) => Math.max(min, Math.ceil(Math.max(0, ...labels.map((l) => textW(l, 12.5)))) + 14);

/** 선 그래프용 눈금: 0을 강제하지 않고 데이터 범위에 맞춘다 (막대·영역은 0 기준을 쓴다) */
export function rangeTicks(vals: number[], count = 4) {
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((u) => u >= raw) ?? raw;
  const a = Math.floor((lo - span * 0.08) / step) * step;
  const b = Math.ceil((hi + span * 0.08) / step) * step;
  const ticks: number[] = [];
  for (let t = a; t <= b + step / 2; t += step) ticks.push(Math.round(t / step) * step);
  return { domain: [a, b] as [number, number], ticks };
}

/** 어두운 바탕 위 대비색 */
export const onColor = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.62 ? '#14171F' : '#FFFFFF';
};
