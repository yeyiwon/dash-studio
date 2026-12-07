'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useProjectStore } from '@/project-store/store';
import type { SizeClass, WidgetInstance, WidgetType } from '@/shared-types';
import { WIDGET_CATEGORIES, WIDGET_ORDER, WIDGET_REGISTRY } from '@/widgets/registry';
import { SIZE_CLASS, SIZE_CLASS_ORDER } from '@/widgets/meta';
import { WidgetView } from '@/dashboard-renderer/DashboardRenderer';
import { pearlReport } from '@/theme-engine';
import { IconPanelLeft, IconPlus, IconSearch } from './icons';

const CATEGORIES = ['전체', ...WIDGET_CATEGORIES] as const;

/** 크기 등급을 미리보기할 대표 픽셀 크기 (실제 캔버스 기준) */
const SIZE_PREVIEW: Record<SizeClass, { w: number; h: number }> = {
  auto: { w: 560, h: 320 },
  small: { w: 320, h: 300 },
  medium: { w: 620, h: 300 },
  large: { w: 620, h: 560 },
  wide: { w: 940, h: 290 },
  tall: { w: 320, h: 600 },
};

function sample(type: WidgetType, variant?: string): WidgetInstance {
  const seed = WIDGET_REGISTRY[type].create();
  return { id: `preview-${type}-${variant ?? seed.variant}`, type, importance: 2, ...seed, variant: variant ?? seed.variant, title: WIDGET_REGISTRY[type].label } as WidgetInstance;
}

/** 실제 렌더러와 같은 컴포넌트를 원래 크기로 그린 뒤, 주어진 상자에 맞게 축소한다 */
function LivePreview({ widget, w, h, box }: { widget: WidgetInstance; w: number; h: number; box: { w: number; h: number } }) {
  const k = Math.min(box.w / w, box.h / h);
  return (
    <div style={{ position: 'relative', width: w * k, height: h * k, flex: 'none' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, transform: `scale(${k})`, transformOrigin: '0 0', fontFamily: pearlReport.font }}>
        <WidgetView widget={widget} width={w} height={h} theme={pearlReport} />
      </div>
    </div>
  );
}

function useWidth(ref: React.RefObject<HTMLElement | null>, initial: number) {
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function CardPreview({ type }: { type: WidgetType }) {
  const ref = useRef<HTMLDivElement>(null);
  const cw = useWidth(ref, 240);
  const widget = useMemo(() => sample(type), [type]);
  return (
    <div className="preview" ref={ref} style={{ height: cw * (224 / 480) }}>
      <div style={{ position: 'absolute', inset: '6%' }}>
        <LivePreview widget={widget} w={456} h={200} box={{ w: cw * 0.88, h: cw * (224 / 480) * 0.88 }} />
      </div>
    </div>
  );
}

/** Apple 위젯 갤러리처럼: 디자인과 크기를 실제 모습으로 보고 고른 뒤 추가한다 */
function Gallery({ type, onClose }: { type: WidgetType; onClose: () => void }) {
  const def = WIDGET_REGISTRY[type];
  const [variant, setVariant] = useState(def.variants[0].id);
  const [size, setSize] = useState<SizeClass>('auto');
  const reduce = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const stageW = useWidth(stageRef, 640);
  const widget = useMemo(() => sample(type, variant), [type, variant]);
  const px = SIZE_PREVIEW[size];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), onClose());
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const add = () => {
    useProjectStore.getState().addWidget(type, { variant, size });
    onClose();
  };

  return (
    <motion.div className="ds-gallery-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        className="ds-gallery"
        role="dialog"
        aria-label={`${def.label} 위젯 갤러리`}
        data-testid="gallery"
        initial={reduce ? false : { opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      >
        <header>
          <div>
            <h2>{def.label}</h2>
            <p>{def.description}</p>
          </div>
          <button className="ds-btn" onClick={onClose} data-testid="gallery-close">
            닫기
          </button>
        </header>
        <div className="stage" ref={stageRef}>
          <motion.div key={`${variant}-${size}`} initial={reduce ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.22 }} className="stage-item">
            <LivePreview widget={widget} w={px.w} h={px.h} box={{ w: stageW - 64, h: 196 }} />
          </motion.div>
          <span className="size-note">
            {size === 'auto' ? '자동 크기 — 다른 위젯과 함께 놓일 때 배치 엔진이 크기를 정합니다' : `${SIZE_CLASS[size].label} 크기 미리보기`}
          </span>
        </div>
        <section>
          <h3>디자인</h3>
          <div className="variants" role="radiogroup" aria-label="디자인">
            {def.variants.map((v) => (
              <button key={v.id} role="radio" aria-checked={variant === v.id} className={variant === v.id ? 'on' : undefined} onClick={() => setVariant(v.id)} data-testid={`gallery-variant-${v.id}`}>
                <LivePreview widget={sample(type, v.id)} w={420} h={240} box={{ w: 112, h: 62 }} />
                <span>{v.label}</span>
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3>크기</h3>
          <div className="sizes" role="radiogroup" aria-label="크기">
            {SIZE_CLASS_ORDER.map((s) => {
              const p = SIZE_PREVIEW[s];
              const k = 30 / Math.max(p.w, p.h);
              return (
                <button key={s} role="radio" aria-checked={size === s} className={size === s ? 'on' : undefined} onClick={() => setSize(s)} data-testid={`gallery-size-${s}`}>
                  <i style={{ width: s === 'auto' ? 30 : p.w * k, height: s === 'auto' ? 18 : p.h * k }} className={s === 'auto' ? 'auto' : undefined} />
                  <span>{s === 'auto' ? '자동' : SIZE_CLASS[s].label}</span>
                </button>
              );
            })}
          </div>
        </section>
        <footer>
          <button className="ds-btn primary" onClick={add} data-testid="gallery-add">
            <IconPlus /> 위젯 추가
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}

export function WidgetLibrary() {
  const open = useProjectStore((s) => s.libraryOpen);
  const { toggleLibrary, addWidget } = useProjectStore.getState();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('전체');
  const [gallery, setGallery] = useState<WidgetType | null>(null);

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
            <div key={t} className="ds-card">
              <button className="open" onClick={() => setGallery(t)} data-testid={`open-${t}`} aria-label={`${d.label} 디자인과 크기 보기`}>
                <CardPreview type={t} />
                <div className="meta">
                  <b>{d.label}</b>
                  <span>
                    디자인 {d.variants.length} · 크기 {SIZE_CLASS_ORDER.length - 1}
                  </span>
                </div>
                <div className="desc">{d.description}</div>
              </button>
              <button className="quick" onClick={() => addWidget(t)} data-testid={`add-${t}`} aria-label={`${d.label} 바로 추가`} title="바로 추가">
                <IconPlus />
              </button>
            </div>
          );
        })}
        {list.length === 0 ? <div className="ds-empty">‘{q}’에 맞는 위젯이 없습니다</div> : null}
      </div>
      <AnimatePresence>{gallery ? <Gallery key={gallery} type={gallery} onClose={() => setGallery(null)} /> : null}</AnimatePresence>
    </aside>
  );
}
