// 그래프 공통 그래픽 요소 — 값 말풍선, 발광 선(필터 없이 겹친 선), 기준선. 화면과 출력이 같게 SVG 기본 요소만 쓴다.
import type { DashboardTheme } from '@/theme-engine';
import type { GraphicTune } from '@/shared-types';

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

// ── 비교선: 목표 · 평균 · 이전 기간 (위젯 고급 설정 tune.refs) ──
export interface RefSpec {
  key: 'target' | 'average' | 'previous';
  label: string;
  value: number;
}
/** 실제 데이터에서 계산한 비교선. 값이 정의되지 않으면 만들지 않는다 */
export function refsOf(tune: GraphicTune | undefined, values: number[], fmt: (v: number) => string, previous?: number): RefSpec[] {
  const r = tune?.refs;
  if (!r || !values.length) return [];
  const out: RefSpec[] = [];
  if (typeof r.target === 'number' && Number.isFinite(r.target)) out.push({ key: 'target', label: `목표 ${fmt(r.target)}`, value: r.target });
  if (r.average) {
    const avg = values.reduce((a, v) => a + v, 0) / values.length;
    out.push({ key: 'average', label: `평균 ${fmt(avg)}`, value: avg });
  }
  const prev = previous ?? (values.length >= 2 ? values[values.length - 2] : undefined);
  if (r.previous && prev !== undefined && Number.isFinite(prev)) out.push({ key: 'previous', label: `이전 기간 ${fmt(prev)}`, value: prev });
  return out;
}
/** 축 범위에 비교선 값도 넣는다 (목표선이 그래프 밖으로 잘리지 않게) */
export const withRefs = (values: number[], refs: RefSpec[]) => (refs.length ? [...values, ...refs.map((r) => r.value)] : values);

export function RefLines({ refs, y, x1, x2, theme }: { refs: RefSpec[]; y: (v: number) => number; x1: number; x2: number; theme: DashboardTheme }) {
  // 라벨이 겹치지 않게 세로로 벌린다
  const placed = refs.map((r) => ({ r, ly: y(r.value) })).sort((a, b) => a.ly - b.ly);
  for (let i = 1; i < placed.length; i++) placed[i].ly = Math.max(placed[i].ly, placed[i - 1].ly + 20);
  const color = (k: RefSpec['key']) => (k === 'target' ? theme.color.negative : k === 'average' ? theme.color.inkSoft : theme.color.muted);
  return (
    <g data-refs={refs.map((r) => r.key).join(',')}>
      {placed.map(({ r, ly }) => (
        <g key={r.key}>
          <line x1={x1} x2={x2} y1={y(r.value)} y2={y(r.value)} stroke={color(r.key)} strokeWidth={r.key === 'target' ? 1.6 : 1.2} strokeDasharray={r.key === 'target' ? '7 4' : r.key === 'average' ? '2 5' : '1 4'} strokeLinecap="round" />
          <rect x={x2 - textW(r.label, 12) - 16} y={ly - 9} width={textW(r.label, 12) + 12} height={18} rx={9} fill={theme.color.surface} opacity={0.94} />
          <text x={x2 - 10} y={ly + 4} textAnchor="end" fontSize={12} fontWeight={600} fill={color(r.key)}>
            {r.label}
          </text>
        </g>
      ))}
    </g>
  );
}

/** 데이터 포인트 모양 (tune.point). 'auto'면 그리지 않고 각 디자인 기본을 쓴다 */
export function Points({ kind, xs, ys, values, color, theme, size = 4.5, fmt }: { kind: GraphicTune['point']; xs: number[]; ys: number[]; values: number[]; color: string; theme: DashboardTheme; size?: number; fmt: (v: number) => string }) {
  if (!kind || kind === 'auto' || kind === 'none') return null;
  const last = xs.length - 1;
  return (
    <g data-points={kind}>
      {xs.map((x, i) => {
        if (kind === 'highlight' && i !== last) return null;
        const r = kind === 'highlight' ? size * 1.5 : size;
        return (
          <g key={i}>
            {kind === 'highlight' ? <circle cx={x} cy={ys[i]} r={r * 2.2} fill={color} opacity={0.16} /> : null}
            {kind === 'dot' ? <circle cx={x} cy={ys[i]} r={r} fill={color} /> : <circle cx={x} cy={ys[i]} r={r} fill={theme.color.surface} stroke={color} strokeWidth={Math.max(1.5, r * 0.45)} />}
            {kind === 'label' || kind === 'highlight' ? (
              <text x={x} y={ys[i] - r - 7} textAnchor="middle" fontSize={11.5} fontWeight={650} fill={color}>
                {fmt(values[i])}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
