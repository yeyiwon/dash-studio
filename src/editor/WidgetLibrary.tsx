'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useProjectStore } from '@/project-store/store';
import type { WidgetInstance, WidgetType } from '@/shared-types';
import { WIDGET_ORDER, WIDGET_REGISTRY } from '@/widgets/registry';
import { WidgetView } from '@/dashboard-renderer/DashboardRenderer';
import { pearlReport } from '@/theme-engine';
import { IconPanelLeft, IconSearch } from './icons';

const CATEGORIES = ['전체', '지표', '차트', '진행'] as const;
const PREVIEW_W = 480;
const PREVIEW_H = 224;

function Preview({ type }: { type: WidgetType }) {
  // 실제 렌더러와 같은 컴포넌트를 기본 데이터로 그린다
  const widget = useMemo(() => {
    const seed = WIDGET_REGISTRY[type].create();
    return { id: `preview-${type}`, type, importance: 2, ...seed, title: WIDGET_REGISTRY[type].label } as WidgetInstance;
  }, [type]);
  // 카드 폭에 맞춰 축소 비율을 계산한다 (레일 폭이 바뀌어도 잘리지 않게)
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / PREVIEW_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="preview" ref={ref} style={{ height: PREVIEW_H * k }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: PREVIEW_W, height: PREVIEW_H, transform: `scale(${k})`, transformOrigin: '0 0', fontFamily: pearlReport.font, padding: 0 }}>
        <div style={{ position: 'absolute', inset: 12 }}>
          <WidgetView widget={widget} width={PREVIEW_W - 24} height={PREVIEW_H - 24} theme={pearlReport} />
        </div>
      </div>
    </div>
  );
}

export function WidgetLibrary() {
  const open = useProjectStore((s) => s.libraryOpen);
  const { toggleLibrary, addWidget } = useProjectStore.getState();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('전체');

  const list = WIDGET_ORDER.filter((t) => {
    const d = WIDGET_REGISTRY[t];
    if (cat !== '전체' && d.category !== cat) return false;
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return [d.label, d.description, ...d.keywords].some((k) => k.toLowerCase().includes(s));
  });

  return (
    <aside className="ds-rail ds-lib" data-open={open} aria-label="위젯 라이브러리">
      <div className="ds-rail-head">
        <span className="ds-rail-title">위젯</span>
        <button className="ds-icon" onClick={toggleLibrary} aria-label={open ? '위젯 패널 접기' : '위젯 패널 펼치기'} aria-expanded={open} data-testid="toggle-library">
          <IconPanelLeft />
        </button>
      </div>
      <div className="ds-rail-body">
        <div className="ds-search">
          <IconSearch />
          <input className="ds-input" placeholder="위젯 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="위젯 검색" data-testid="widget-search" />
        </div>
        <div className="ds-tabs" role="group" aria-label="카테고리">
          {CATEGORIES.map((c) => (
            <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
        {list.map((t) => {
          const d = WIDGET_REGISTRY[t];
          return (
            <button key={t} className="ds-card" onClick={() => addWidget(t)} data-testid={`add-${t}`} aria-label={`${d.label} 추가`}>
              <Preview type={t} />
              <div className="meta">
                <b>{d.label}</b>
                <span>{d.category}</span>
              </div>
              <div className="desc">{d.description}</div>
            </button>
          );
        })}
        {list.length === 0 ? <div className="ds-empty">‘{q}’에 맞는 위젯이 없습니다</div> : null}
      </div>
    </aside>
  );
}
