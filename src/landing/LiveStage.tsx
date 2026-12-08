'use client';
// Hero: 실제 위젯이 하나씩 추가되며 자동으로 다시 배치된다. 편집기와 같은 레이아웃 엔진·렌더러.
import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { build, type Seed } from '@/project-store/templates';
import { ScaledDashboard } from './parts';

type Piece = Seed & { key: string };

const EOK = 100_000_000;
const PIECES: Piece[] = [
  { key: 'rev', type: 'kpi', variant: 'large', title: '이번 달 매출', importance: 3, design: 'chromatic', color: 'lime', unit: 'hundredMillion', data: { kind: 'currency', value: 12.8 * EOK, previous: 12.0 * EOK } },
  { key: 'trend', type: 'area', variant: 'smooth', title: '월별 매출', design: 'pearl', color: 'ice', importance: 3 },
  { key: 'goal', type: 'progress', variant: 'big', title: '분기 목표', design: 'orbital', color: 'lime', data: { current: 72, target: 100, unitLabel: '%' } },
  { key: 'orders', type: 'bar', variant: 'pill', title: '주간 주문', design: 'chromatic', color: 'orange', data: { kind: 'count', countSuffix: '건', series: [42, 58, 51, 66, 73, 81].map((v, i) => ({ label: `${i + 1}주`, value: v })) } },
  { key: 'todo', type: 'checklist', variant: 'list', title: '이번 주 할 일', design: 'organic', color: 'teal' },
  { key: 'mix', type: 'donut', variant: 'ring', title: '비용 구성', design: 'swiss', color: 'coral', unit: 'million', data: { kind: 'currency', segments: [{ label: '인건비', value: 412_000_000 }, { label: '마케팅', value: 186_000_000 }, { label: '운영비', value: 154_000_000 }] } },
  { key: 'cal', type: 'calendar', variant: 'month', title: '12월 일정', design: 'pearl', material: 'glass', color: 'amethyst' },
  { key: 'note', type: 'text', variant: 'headline', title: '이번 달 원칙', design: 'modern', color: 'yellow', data: { text: '작게, 정확하게, 끝까지.', note: '' } },
];
const START = ['rev', 'trend'];
const AUTO = ['goal', 'orders', 'todo', 'mix'];

function projectOf(keys: string[]) {
  const seeds = keys.map((k) => {
    const p = PIECES.find((x) => x.key === k)!;
    return { ...p, id: p.key };
  });
  return build('hero', '이번 달 한눈에', { title: '이번 달 한눈에', period: '2026년 12월', subtitle: '', showDemoBadge: false }, seeds, { background: 'aurora', radius: 28, gap: 22, numberStyle: 'semibold', collection: 'pearl' });
}

const RIBBON_A = ['KPI', '추이 그래프', '보고 표', '목표 달성률', '할 일', '일정', '도넛 · 트리맵', '워터폴'];
const RIBBON_B = ['자동 배치', '엑셀 · CSV 연결', 'PNG', 'PDF', 'PPTX', '96가지 그래프 디자인', '9가지 재질'];

/** 장식용 띠: 같은 낱말을 이어 붙여 끝없이 흐른다 (스크린 리더에는 숨김) */
function Ribbon({ words, className, reverse }: { words: string[]; className: string; reverse?: boolean }) {
  const run = [...words, ...words, ...words];
  return (
    <div className={`ld-ribbon ${className}`} aria-hidden="true">
      <div className={`track${reverse ? ' rev' : ''}`}>
        {run.map((w, i) => (
          <span key={i}>
            {w}
            <i>✱</i>
          </span>
        ))}
      </div>
    </div>
  );
}

/** 위젯이 하나씩 들어오며 다시 배치되는 모습을 천천히 반복한다. 동작 줄이기 설정이면 완성된 화면만 보여 준다 */
export function LiveStage() {
  const reduce = useReducedMotion();
  const [n, setN] = useState(START.length);
  const order = [...START, ...AUTO];
  const keys = reduce ? order : order.slice(0, n);
  const project = useMemo(() => projectOf(keys), [keys.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (reduce) return;
    // 다 채운 뒤에는 잠시 머물렀다가 처음 두 개로 돌아간다
    const t = setTimeout(() => setN((v) => (v >= order.length ? START.length : v + 1)), n >= order.length ? 4200 : 1800);
    return () => clearTimeout(t);
  }, [n, reduce, order.length]);

  return (
    <div className="ld-stage">
      <div className="ld-stage-surface">
        <Ribbon className="back" words={RIBBON_A} />
        <div className="ld-stage-screen">
          <ScaledDashboard project={project} animate label={`자동 배치 미리보기: 위젯 ${keys.length}개`} />
        </div>
        <Ribbon className="front" words={RIBBON_B} reverse />
        <span className="ld-sticker free" aria-hidden="true">
          베타 기간
          <b>무료</b>
        </span>
        <span className="ld-sticker nosign" aria-hidden="true">
          가입 없이
          <b>바로 시작</b>
        </span>
      </div>
    </div>
  );
}
