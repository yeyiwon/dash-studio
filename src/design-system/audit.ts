// Smart Design Assistant — 규칙 기반 디자인 검사 (유료 AI 없이).
// 프로젝트 데이터로 판단할 수 있는 검사는 여기서, 실제로 그려진 화면이 필요한 검사(글자 크기·명암·잘림)는
// 편집기에서 DOM을 측정해 같은 형식으로 더한다. 고치는 것은 사용자가 '수정'을 눌렀을 때만.
import type { ColorKey, CurrencyUnit, LayoutItem, Project, WidgetInstance } from '@/shared-types';
import { crowdedness } from '@/data-engine';
import { recommendVisuals } from '@/data-engine/recommend';
import { evaluate } from '@/layout-engine/quality';
import { editArea } from '@/canvas';
import { LAYOUT_META } from '@/widgets/meta';
import { WIDGET_REGISTRY } from '@/widgets/registry';

export type Severity = 'high' | 'medium' | 'low';

export type Fix =
  | { kind: 'arrange' }
  | { kind: 'color'; ids: string[]; color: ColorKey }
  | { kind: 'unit'; ids: string[]; unit: CurrencyUnit }
  | { kind: 'type'; id: string; type: WidgetInstance['type'] }
  | { kind: 'limit'; id: string; limit: number }
  | { kind: 'density'; density: 'compact' | 'spacious' };

export interface Issue {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  widgets: string[];
  fix?: Fix & { label: string };
}

const UNIT_NAME: Record<CurrencyUnit, string> = { won: '원', thousand: '천 원', million: '백만 원', hundredMillion: '억 원' };
const count = <T,>(xs: T[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());
const mostCommon = <T,>(xs: T[]) => [...count(xs).entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

export function auditProject(p: Project): Issue[] {
  const out: Issue[] = [];
  const area = editArea(p);
  const ws = p.widgets;
  if (!ws.length) return out;
  const item = (id: string) => p.layout.items.find((i) => i.widgetId === id);
  const pxW = (it: LayoutItem) => (it.w * (area.width - area.gap * (p.layout.grid.cols - 1))) / p.layout.grid.cols + (it.w - 1) * area.gap;
  const pxH = (it: LayoutItem) => (it.h * (area.height - area.gap * (p.layout.grid.baseRows - 1))) / p.layout.grid.baseRows + (it.h - 1) * area.gap;

  // 캔버스 공간
  if (p.layout.overflow.length) out.push({ id: 'overflow', severity: 'high', title: '캔버스 공간 부족', detail: `위젯 ${p.layout.overflow.length}개가 캔버스에 들어가지 못했습니다. 위젯을 줄이거나 캔버스 크기를 바꾸세요.`, widgets: p.layout.overflow });

  // 정보 밀도: 최소 크기로만 들어간 위젯이 많다
  const tight = ws.filter((w) => {
    const it = item(w.id);
    if (!it) return false;
    const c = LAYOUT_META[w.type].comfort;
    return pxW(it) < c.w * 0.92 || pxH(it) < c.h * 0.92;
  });
  if (tight.length >= Math.max(2, Math.ceil(ws.length / 3)))
    out.push({ id: 'density', severity: 'medium', title: '정보 밀도가 높습니다', detail: `위젯 ${tight.length}개가 편안하게 읽을 크기보다 작습니다. 밀도를 ‘촘촘’으로 바꾸면 글자·여백이 작아져 덜 답답해지고, 위젯을 줄이면 더 크게 볼 수 있습니다.`, widgets: tight.map((w) => w.id), fix: { kind: 'density', density: 'compact', label: '촘촘하게' } });

  // 데이터 항목이 이 크기에서 너무 많다
  for (const w of ws) {
    const it = item(w.id);
    if (!it) continue;
    const c = crowdedness(w, p.dataSources, pxW(it));
    if (c && c.count > c.comfortable && !w.binding?.limit)
      out.push({ id: `crowd-${w.id}`, severity: 'medium', title: `‘${w.title}’ 항목이 많아 잘립니다`, detail: `항목 ${c.count}개는 이 크기에서 약 ${c.comfortable}개까지 읽을 수 있습니다.`, widgets: [w.id], fix: { kind: 'limit', id: w.id, limit: c.comfortable, label: `최근 ${c.comfortable}개만` } });
  }

  // 그래프와 데이터의 조합
  for (const w of ws) {
    const s = w.binding && p.dataSources?.find((x) => x.id === w.binding!.sourceId);
    if (s) {
      const { recs } = recommendVisuals(s, w.binding);
      if (recs.length && !recs.some((r) => r.type === w.type)) {
        const r = recs[0];
        out.push({ id: `fit-${w.id}`, severity: 'medium', title: `‘${w.title}’ 그래프가 데이터와 맞지 않습니다`, detail: `${r.reason}. 지금은 ${WIDGET_REGISTRY[w.type].label}입니다.`, widgets: [w.id], fix: { kind: 'type', id: w.id, type: r.type, label: `${WIDGET_REGISTRY[r.type].label}로` } });
      }
      continue;
    }
    const d = w.data as unknown as Record<string, unknown>;
    if (w.type === 'donut' && Array.isArray(d.segments) && d.segments.length > 8)
      out.push({ id: `fit-${w.id}`, severity: 'low', title: `‘${w.title}’ 도넛 항목이 너무 많습니다`, detail: `항목 ${d.segments.length}개는 조각이 작아 비교하기 어렵습니다. 막대·트리맵이 더 읽기 쉽습니다.`, widgets: [w.id], fix: { kind: 'type', id: w.id, type: 'treemap', label: '트리맵으로' } });
  }

  // 강조색
  const colored = ws.filter((w) => w.type !== 'text' && w.type !== 'image' && w.type !== 'clock');
  const colors = count(colored.map((w) => w.style.color));
  const collection = p.dashboard.style?.collection;
  if (colors.size > 4 && collection !== 'chromatic') {
    const main = mostCommon(colored.map((w) => w.style.color))!;
    out.push({ id: 'colors', severity: 'low', title: '강조색이 많습니다', detail: `강조색 ${colors.size}가지가 쓰여 무엇이 중요한지 흐려집니다. 한두 가지로 줄이면 위계가 분명해집니다.`, widgets: colored.filter((w) => w.style.color !== main).map((w) => w.id), fix: { kind: 'color', ids: colored.map((w) => w.id), color: main, label: '한 가지로 맞추기' } });
  }

  // 금액 단위
  const money = ws.filter((w) => (w.data as unknown as { kind?: string }).kind === 'currency');
  const units = count(money.map((w) => w.style.currencyUnit));
  if (units.size > 1) {
    const main = mostCommon(money.map((w) => w.style.currencyUnit))!;
    out.push({ id: 'units', severity: 'medium', title: '금액 단위가 섞여 있습니다', detail: `${[...units.keys()].map((u) => UNIT_NAME[u]).join(' · ')} 단위가 함께 쓰여 숫자를 바로 비교하기 어렵습니다.`, widgets: money.filter((w) => w.style.currencyUnit !== main).map((w) => w.id), fix: { kind: 'unit', ids: money.map((w) => w.id), unit: main, label: `${UNIT_NAME[main]}로 맞추기` } });
  }

  // 정렬·빈 공간·위계 (배치 평가)
  const q = evaluate({ items: p.layout.items, widgets: ws, area, grid: p.layout.grid, overflow: p.layout.overflow });
  if (q.scores.space < 0.9) out.push({ id: 'space', severity: 'low', title: '빈 공간이 남아 있습니다', detail: '배치에 쓰지 않은 칸이 있습니다. 자동 배치로 위젯을 다시 나누면 공간을 채웁니다.', widgets: [], fix: { kind: 'arrange', label: '자동 배치' } });
  if (q.scores.alignment < 0.55 && ws.length >= 4) out.push({ id: 'align', severity: 'low', title: '위젯 경계가 들쭉날쭉합니다', detail: '서로 다른 기준선이 많아 정돈돼 보이지 않습니다. 자동 배치는 기준선을 줄인 배치를 고릅니다.', widgets: [], fix: { kind: 'arrange', label: '자동 배치' } });
  if (q.scores.hierarchy < 0.6 && ws.length >= 4) out.push({ id: 'hierarchy', severity: 'low', title: '핵심 지표가 아래쪽에 있습니다', detail: '요약 지표가 상세 정보보다 아래에 있어 읽는 순서가 뒤집혀 있습니다. 의도한 배치라면 그대로 두세요.', widgets: [], fix: { kind: 'arrange', label: '자동 배치' } });
  return out;
}
