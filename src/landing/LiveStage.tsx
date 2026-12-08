'use client';
// Hero: 실제 위젯이 하나씩 추가되며 자동으로 다시 배치된다. 편집기와 같은 레이아웃 엔진·렌더러.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { build, type Seed } from '@/project-store/templates';
import { ScaledDashboard } from './parts';

type Piece = Seed & { key: string; chip: string };

const EOK = 100_000_000;
const PIECES: Piece[] = [
  { key: 'rev', chip: '매출 숫자', type: 'kpi', variant: 'large', title: '이번 달 매출', importance: 3, design: 'chromatic', color: 'lime', unit: 'hundredMillion', data: { kind: 'currency', value: 12.8 * EOK, previous: 12.0 * EOK } },
  { key: 'trend', chip: '매출 추이', type: 'area', variant: 'smooth', title: '월별 매출', design: 'pearl', color: 'ice', importance: 3 },
  { key: 'goal', chip: '목표 링', type: 'progress', variant: 'big', title: '분기 목표', design: 'orbital', color: 'lime', data: { current: 72, target: 100, unitLabel: '%' } },
  { key: 'orders', chip: '주간 주문', type: 'bar', variant: 'pill', title: '주간 주문', design: 'chromatic', color: 'orange', data: { kind: 'count', countSuffix: '건', series: [42, 58, 51, 66, 73, 81].map((v, i) => ({ label: `${i + 1}주`, value: v })) } },
  { key: 'todo', chip: '할 일', type: 'checklist', variant: 'list', title: '이번 주 할 일', design: 'organic', color: 'teal' },
  { key: 'mix', chip: '비용 구성', type: 'donut', variant: 'ring', title: '비용 구성', design: 'swiss', color: 'coral', unit: 'million', data: { kind: 'currency', segments: [{ label: '인건비', value: 412_000_000 }, { label: '마케팅', value: 186_000_000 }, { label: '운영비', value: 154_000_000 }] } },
  { key: 'cal', chip: '일정', type: 'calendar', variant: 'month', title: '12월 일정', design: 'pearl', material: 'glass', color: 'amethyst' },
  { key: 'note', chip: '한 줄 메모', type: 'text', variant: 'headline', title: '이번 달 원칙', design: 'modern', color: 'yellow', data: { text: '작게, 정확하게, 끝까지.', note: '' } },
];
const START = ['rev', 'trend'];
const AUTO = ['goal', 'orders', 'todo', 'mix'];

/** '데이터 바꾸기': 같은 위젯에 다음 달 값 — 숫자와 그래프가 함께 바뀐다 */
const NEXT: Record<string, Partial<Seed>> = {
  rev: { data: { kind: 'currency', value: 14.1 * EOK, previous: 12.8 * EOK } },
  trend: { data: { kind: 'currency', series: [10.2, 11.0, 10.6, 11.8, 12.4, 12.8, 14.1].map((v, i) => ({ label: `${6 + i}월`, value: v * EOK })) } },
  goal: { data: { current: 84, target: 100, unitLabel: '%' } },
  orders: { data: { kind: 'count', countSuffix: '건', series: [58, 51, 66, 73, 81, 92].map((v, i) => ({ label: `${i + 2}주`, value: v })) } },
};

function projectOf(keys: string[], next = false) {
  const seeds = keys.map((k) => {
    const p = PIECES.find((x) => x.key === k)!;
    return { ...p, ...(next ? NEXT[k] : null), id: p.key } as Piece;
  });
  return build('hero', '이번 달 한눈에', { title: '이번 달 한눈에', period: '2026년 12월', subtitle: '', showDemoBadge: false }, seeds, { background: 'aurora', radius: 28, gap: 22, numberStyle: 'semibold', collection: 'pearl' });
}

export function LiveStage() {
  const reduce = useReducedMotion();
  const [keys, setKeys] = useState<string[]>(START);
  const [msg, setMsg] = useState<string>('');
  const [next, setNext] = useState(false);
  const [seen, setSeen] = useState(false);
  const auto = useRef(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const project = useMemo(() => projectOf(keys, next), [keys, next]);
  // 화면에 보일 때 시연을 시작한다 — 스크롤해 내려온 사람도 처음부터 본다
  useEffect(() => {
    const el = stageRef.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  const tryAdd = (k: string) => {
    const nk = [...keys, k];
    const p = projectOf(nk, next);
    if (p.layout.overflow.length) {
      setMsg('이 화면에는 더 넣을 자리가 없습니다. 편집기에서는 위젯 크기를 줄이거나 캔버스를 키울 수 있어요.');
      return false;
    }
    setKeys(nk);
    setMsg(`${PIECES.find((x) => x.key === k)!.chip} 추가 — 위젯 ${nk.length}개를 다시 배치했습니다.`);
    return true;
  };

  useEffect(() => {
    if (reduce || !seen) return;
    let i = 0;
    const t = setInterval(() => {
      if (!auto.current || i >= AUTO.length) return clearInterval(t);
      const k = AUTO[i++];
      setKeys((ks) => (ks.includes(k) ? ks : [...ks, k]));
    }, 1700);
    return () => clearInterval(t);
  }, [reduce, seen]);

  const user = (fn: () => void) => {
    auto.current = false;
    fn();
  };

  return (
    <div className="ld-stage" ref={stageRef}>
      <div className="ld-stage-screen">
        <ScaledDashboard project={project} animate label={`실제로 작동하는 대시보드 미리보기: 위젯 ${keys.length}개`} />
      </div>
      <div className="ld-stage-ctrl" role="group" aria-label="미리보기에 위젯 넣고 빼기">
        {PIECES.map((p) => {
          const on = keys.includes(p.key);
          return (
            <button
              key={p.key}
              aria-pressed={on}
              data-testid={`hero-chip-${p.key}`}
              onClick={() =>
                user(() => {
                  if (on) {
                    if (keys.length === 1) return;
                    setKeys(keys.filter((k) => k !== p.key));
                    setMsg(`${p.chip} 삭제 — 남은 위젯 ${keys.length - 1}개를 다시 배치했습니다.`);
                  } else tryAdd(p.key);
                })
              }
            >
              <i aria-hidden="true">{on ? '−' : '+'}</i>
              {p.chip}
            </button>
          );
        })}
        <button
          className="data"
          aria-pressed={next}
          data-testid="hero-data"
          onClick={() =>
            user(() => {
              setNext(!next);
              setMsg(next ? '11월 데이터로 돌아왔습니다.' : '12월 데이터로 바꿨습니다 — 연결된 숫자와 그래프가 함께 바뀝니다. 배치와 디자인은 그대로입니다.');
            })
          }
        >
          <i aria-hidden="true">↻</i>
          {next ? '11월 데이터로' : '12월 데이터로 바꾸기'}
        </button>
      </div>
      <p className="ld-stage-msg" role="status" aria-live="polite" data-testid="hero-status">
        {msg || '버튼을 눌러 위젯을 넣고 빼 보세요. 빈 곳 없이 다시 배치됩니다.'}
      </p>
    </div>
  );
}
