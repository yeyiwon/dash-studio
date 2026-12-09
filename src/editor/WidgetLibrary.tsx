'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useProjectStore } from '@/project-store/store';
import type { CollectionId, ColorKey, MaterialId, SizeClass, WidgetInstance, WidgetType } from '@/shared-types';
import { CATEGORY_HINT, WIDGET_CATEGORIES, WIDGET_ORDER, WIDGET_REGISTRY } from '@/widgets/registry';
import { SIZE_CLASS, SIZE_CLASS_ORDER } from '@/widgets/meta';
import { WidgetView } from '@/dashboard-renderer/DashboardRenderer';
import { ACCENTS, COLLECTIONS, PLANNED_COLLECTIONS } from '@/design-system';
import { pearlReport } from '@/theme-engine';
import { IconPanelLeft, IconPlus, IconSearch } from './icons';
import { useCapacity } from './useCapacity';
import { FULL_MESSAGE } from '@/project-store/store';

const CATEGORIES = ['전체', '최근', ...WIDGET_CATEGORIES] as const;
export const DRAG_MIME = 'application/x-dash-widget';

/** 최근 추가한 위젯 종류(이 브라우저에만 저장). 즐겨찾기도 같은 방식으로 확장한다 */
const RECENT_KEY = 'dash-studio:recent-widgets';
function readRecent(): WidgetType[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((t): t is WidgetType => t in WIDGET_REGISTRY) : [];
  } catch {
    return [];
  }
}
export function pushRecent(t: WidgetType) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([t, ...readRecent().filter((x) => x !== t)].slice(0, 8)));
    window.dispatchEvent(new Event('ds:recent'));
  } catch {
    /* 저장소를 쓸 수 없는 환경이면 최근 목록 없이 동작 */
  }
}

/** 크기 등급을 미리보기할 대표 픽셀 크기 (실제 캔버스 기준) */
const SIZE_PREVIEW: Record<SizeClass, { w: number; h: number }> = {
  auto: { w: 560, h: 320 },
  small: { w: 320, h: 300 },
  medium: { w: 620, h: 300 },
  large: { w: 620, h: 560 },
  wide: { w: 940, h: 290 },
  tall: { w: 320, h: 600 },
};

/** 미리보기 배경: 컬렉션에 어울리는 바탕 위에서 보여준다 */
export const PREVIEW_BG: Record<CollectionId, string> = {
  corporate: '#F3F4F6',
  chromatic: '#F4F1EA',
  pearl: 'radial-gradient(420px 220px at 20% 10%, rgba(150,190,245,0.35), transparent 70%), radial-gradient(380px 240px at 90% 100%, rgba(180,164,245,0.32), transparent 70%), #EEF0F6',
  swiss: '#FFFFFF',
  orbital: 'radial-gradient(400px 260px at 20% 0%, rgba(70,90,200,0.3), transparent 70%), #0B0D13',
  organic: '#EFE8DC',
  modern: '#F4F1E8',
};

interface Look {
  collection: CollectionId;
  color: ColorKey;
  material?: MaterialId;
}

function sample(type: WidgetType, variant: string | undefined, look: Look, base?: WidgetInstance): WidgetInstance {
  const seed = base ?? ({ id: 'x', type, importance: 2, ...WIDGET_REGISTRY[type].create(), title: WIDGET_REGISTRY[type].label } as WidgetInstance);
  return {
    ...seed,
    id: `preview-${type}-${variant ?? seed.variant}-${look.collection}-${look.color}`,
    variant: variant ?? seed.variant,
    style: { ...seed.style, design: look.collection, color: look.color, material: look.material ?? 'auto' },
  } as WidgetInstance;
}

/** 실제 렌더러와 같은 컴포넌트를 원래 크기로 그린 뒤, 주어진 상자에 맞게 축소한다 */
function LivePreview({ widget, w, h, box }: { widget: WidgetInstance; w: number; h: number; box: { w: number; h: number } }) {
  const k = Math.min(box.w / w, box.h / h);
  const collection = (widget.style.design && widget.style.design !== 'auto' ? widget.style.design : 'pearl') as CollectionId;
  return (
    <div style={{ position: 'relative', width: w * k, height: h * k, flex: 'none' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, transform: `scale(${k})`, transformOrigin: '0 0', fontFamily: pearlReport.font }}>
        <WidgetView widget={widget} width={w} height={h} theme={pearlReport} collection={collection} />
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

function CardPreview({ type, look }: { type: WidgetType; look: Look }) {
  const ref = useRef<HTMLDivElement>(null);
  const cw = useWidth(ref, 240);
  const widget = useMemo(() => sample(type, undefined, look), [type, look]);
  return (
    <div className="preview" ref={ref} style={{ height: cw * (224 / 480), background: PREVIEW_BG[look.collection] }}>
      <div style={{ position: 'absolute', inset: '6%' }}>
        <LivePreview widget={widget} w={456} h={200} box={{ w: cw * 0.88, h: cw * (224 / 480) * 0.88 }} />
      </div>
    </div>
  );
}

/**
 * Apple 위젯 갤러리처럼: 컬렉션·디자인·강조색·크기를 실제 모습으로 보고 고른 뒤 추가한다.
 * replace가 있으면 이미 놓인 위젯의 디자인만 교체한다(데이터·제목 유지).
 */
function Gallery({ type, replace, initialLook, onClose }: { type: WidgetType; replace?: WidgetInstance; initialLook: Look; onClose: () => void }) {
  const def = WIDGET_REGISTRY[type];
  const [variant, setVariant] = useState(replace?.variant ?? def.variants[0].id);
  const [size, setSize] = useState<SizeClass>(replace?.placement?.size ?? 'auto');
  const [look, setLook] = useState<Look>(initialLook);
  const reduce = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const stageW = useWidth(stageRef, 640);
  const widget = useMemo(() => sample(type, variant, look, replace), [type, variant, look, replace]);
  const px = SIZE_PREVIEW[size];
  const accents = COLLECTIONS.find((c) => c.id === look.collection)!.accents;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), onClose());
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const style = { design: look.collection, color: look.color, material: 'auto' as MaterialId };
  const cap = useCapacity();
  const blocked = !replace && !cap.can[type];
  const done = () => {
    const st = useProjectStore.getState();
    if (replace) st.applyDesign(replace.id, { variant, style, size: size !== (replace.placement?.size ?? 'auto') ? size : undefined });
    else {
      st.addWidget(type, { variant, size, style });
      pushRecent(type);
    }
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
            <h2>
              {def.label}
              {replace ? <span className="mode">디자인 교체</span> : null}
            </h2>
            <p>{replace ? `‘${replace.title}’의 데이터는 그대로 두고 모양만 바꿉니다` : def.description}</p>
          </div>
          <button className="ds-btn" onClick={onClose} data-testid="gallery-close">
            닫기
          </button>
        </header>
        <div className="collections" role="radiogroup" aria-label="컬렉션">
          {COLLECTIONS.map((c) => (
            <button
              key={c.id}
              role="radio"
              aria-checked={look.collection === c.id}
              className={`c-${c.id}${look.collection === c.id ? ' on' : ''}`}
              onClick={() => setLook({ collection: c.id, color: c.accents.includes(look.color) ? look.color : c.accents[0] })}
              data-testid={`gallery-collection-${c.id}`}
            >
              <i />
              <b>{c.label}</b>
              <span>{c.description}</span>
            </button>
          ))}
          {PLANNED_COLLECTIONS.map((n) => (
            <button key={n} disabled className="planned">
              <i />
              <b>{n}</b>
              <span>준비 중</span>
            </button>
          ))}
        </div>
        <div className="stage" ref={stageRef} style={{ background: PREVIEW_BG[look.collection] }}>
          <motion.div key={`${variant}-${size}-${look.collection}-${look.color}`} initial={reduce ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.22 }} className="stage-item">
            <LivePreview widget={widget} w={px.w} h={px.h} box={{ w: stageW - 64, h: 196 }} />
          </motion.div>
          <span className="size-note" style={{ color: look.collection === 'orbital' ? '#8C92A4' : undefined }}>
            {size === 'auto' ? '자동 크기 — 함께 놓일 위젯에 맞춰 배치 엔진이 크기를 정합니다' : `${SIZE_CLASS[size].label} 크기 미리보기`}
          </span>
        </div>
        <section>
          <h3>디자인 · 같은 데이터, 다른 그래픽 구조</h3>
          <div className="variants" role="radiogroup" aria-label="디자인">
            {def.variants.map((v) => (
              <button key={v.id} role="radio" aria-checked={variant === v.id} className={variant === v.id ? 'on' : undefined} onClick={() => setVariant(v.id)} data-testid={`gallery-variant-${v.id}`}>
                <div style={{ background: PREVIEW_BG[look.collection], padding: 5, borderRadius: 8 }}>
                  <LivePreview widget={sample(type, v.id, look, replace)} w={420} h={240} box={{ w: 104, h: 58 }} />
                </div>
                <span>{v.label}</span>
              </button>
            ))}
          </div>
        </section>
        <div className="row2">
          <section>
            <h3>강조색</h3>
            <div className="ds-swatches wrap">
              {ACCENTS.map((a) => (
                <button
                  key={a.key}
                  aria-label={a.label}
                  title={a.label}
                  aria-pressed={look.color === a.key}
                  className={accents.includes(a.key) ? 'suggested' : undefined}
                  style={{ background: pearlReport.palette[a.key].solid }}
                  onClick={() => setLook({ ...look, color: a.key })}
                  data-testid={`gallery-color-${a.key}`}
                />
              ))}
            </div>
          </section>
          <section>
            <h3>크기</h3>
            <div className="sizes" role="radiogroup" aria-label="크기">
              {SIZE_CLASS_ORDER.map((s) => {
                const p = SIZE_PREVIEW[s];
                const k = 26 / Math.max(p.w, p.h);
                return (
                  <button key={s} role="radio" aria-checked={size === s} className={size === s ? 'on' : undefined} onClick={() => setSize(s)} data-testid={`gallery-size-${s}`}>
                    <i style={{ width: s === 'auto' ? 26 : p.w * k, height: s === 'auto' ? 16 : p.h * k }} className={s === 'auto' ? 'auto' : undefined} />
                    <span>{s === 'auto' ? '자동' : SIZE_CLASS[s].label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
        <footer>
          <span className="hint" style={blocked ? { color: '#C2413C' } : undefined}>{blocked ? FULL_MESSAGE : replace ? '실행 취소(⌘Z)로 되돌릴 수 있습니다' : '목록의 카드를 캔버스로 끌어다 놓아도 추가됩니다'}</span>
          <button className="ds-btn primary" onClick={done} disabled={blocked} data-testid="gallery-add">
            {replace ? (
              '이 디자인으로 교체'
            ) : (
              <>
                <IconPlus /> 위젯 추가
              </>
            )}
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}

export function WidgetLibrary() {
  const open = useProjectStore((s) => s.libraryOpen);
  const canvasCollection = useProjectStore((s) => s.project.dashboard.style?.collection ?? 'pearl');
  const { toggleLibrary, addWidget } = useProjectStore.getState();
  const [q, setQ] = useState('');
  // 추가 패널이 열려 있는 동안은 같은 역할의 갤러리를 접어 캔버스를 넓게 쓴다
  const adding = useProjectStore((s) => s.addOpen);
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('전체');
  const [browse, setBrowse] = useState<CollectionId | null>(null);
  const [recent, setRecent] = useState<WidgetType[]>([]);
  const [gallery, setGallery] = useState<{ type: WidgetType; replace?: WidgetInstance } | null>(null);
  const cap = useCapacity();
  const collection = browse ?? canvasCollection;
  const look = useMemo<Look>(() => ({ collection, color: COLLECTIONS.find((c) => c.id === collection)!.accents[0] }), [collection]);

  useEffect(() => {
    const sync = () => setRecent(readRecent());
    sync();
    window.addEventListener('ds:recent', sync);
    // 인스펙터·도구막대·도크의 '디자인 교체'와 '위젯 추가'
    const onOpen = (e: Event) => {
      const { type, replace } = (e as CustomEvent<{ type: WidgetType; replace?: string }>).detail;
      const w = replace ? useProjectStore.getState().project.widgets.find((x) => x.id === replace) : undefined;
      setGallery({ type, replace: w });
    };
    window.addEventListener('ds:open-gallery', onOpen);
    return () => {
      window.removeEventListener('ds:recent', sync);
      window.removeEventListener('ds:open-gallery', onOpen);
    };
  }, []);

  const list = (cat === '최근' ? recent : WIDGET_ORDER).filter((t) => {
    const d = WIDGET_REGISTRY[t];
    if (cat !== '전체' && cat !== '최근' && d.category !== cat) return false;
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return [d.label, d.description, ...d.keywords].some((k) => k.toLowerCase().includes(s));
  });

  const galleryLook = (g: NonNullable<typeof gallery>): Look =>
    g.replace
      ? { collection: (g.replace.style.design && g.replace.style.design !== 'auto' ? g.replace.style.design : canvasCollection) as CollectionId, color: g.replace.style.color }
      : look;

  return (
    <aside className="ds-rail ds-lib" data-open={open && !adding} aria-label="위젯 갤러리">
      <div className="ds-rail-head">
        <span className="ds-rail-title">위젯 갤러리</span>
        <button className="ds-icon" onClick={toggleLibrary} aria-label={open ? '위젯 패널 접기' : '위젯 패널 펼치기'} aria-expanded={open} data-testid="toggle-library">
          <IconPanelLeft />
        </button>
      </div>
      <div className="ds-rail-body">
        <div className="ds-search">
          <IconSearch />
          <input className="ds-input" placeholder="위젯 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="위젯 검색" data-testid="widget-search" />
        </div>
        {!cap.any ? (
          <div className="ds-full-banner" role="status" data-testid="full-banner">
            {FULL_MESSAGE}
          </div>
        ) : null}
        <p className="ds-lib-label">디자인 스타일</p>
        <div className="ds-lib-collections" role="radiogroup" aria-label="디자인 스타일로 둘러보기">
          {COLLECTIONS.map((c) => (
            <button key={c.id} role="radio" aria-checked={collection === c.id} className={`c-${c.id}`} title={c.label} onClick={() => setBrowse(c.id)} data-testid={`browse-${c.id}`}>
              <i />
              <span>{c.label.split(' ')[0]}</span>
            </button>
          ))}
        </div>
        <p className="ds-lib-label">무엇을 보여 줄까요?</p>
        <div className="ds-tabs" role="group" aria-label="보여 줄 내용">
          {CATEGORIES.map((c) => (
            <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)} data-testid={`cat-${c}`}>
              {c}
            </button>
          ))}
        </div>
        {cat in CATEGORY_HINT ? <p className="ds-lib-hint">{CATEGORY_HINT[cat as keyof typeof CATEGORY_HINT]}</p> : null}
        {list.map((t) => {
          const d = WIDGET_REGISTRY[t];
          return (
            <div
              key={t}
              className={`ds-card${cap.can[t] ? '' : ' full'}`}
              title={cap.can[t] ? undefined : FULL_MESSAGE}
              draggable={cap.can[t]}
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ type: t, collection: look.collection, color: look.color, explicit: !!browse }));
                e.dataTransfer.effectAllowed = 'copy';
              }}
              data-testid={`card-${t}`}
            >
              <button className="open" onClick={() => setGallery({ type: t })} data-testid={`open-${t}`} aria-label={`${d.label} 디자인과 크기 보기`}>
                <CardPreview type={t} look={look} />
                <div className="meta">
                  <b>{d.label}</b>
                  <span>
                    디자인 {d.variants.length} · 크기 {SIZE_CLASS_ORDER.length - 1}
                  </span>
                </div>
                <div className="desc">{d.description}</div>
              </button>
              {cap.can[t] ? null : <span className="full-tag">공간 부족</span>}
              <button
                className="quick"
                disabled={!cap.can[t]}
                onClick={() => {
                  addWidget(t, browse ? { style: { design: look.collection, color: look.color } } : {});
                  pushRecent(t);
                }}
                data-testid={`add-${t}`}
                aria-label={`${d.label} 바로 추가`}
                title="바로 추가"
              >
                <IconPlus />
              </button>
            </div>
          );
        })}
        {list.length === 0 ? <div className="ds-empty">{cat === '최근' ? '아직 추가한 위젯이 없습니다' : `‘${q}’에 맞는 위젯이 없습니다`}</div> : null}
      </div>
      <AnimatePresence>
        {gallery ? <Gallery key={`${gallery.type}-${gallery.replace?.id ?? 'new'}`} type={gallery.type} replace={gallery.replace} initialLook={galleryLook(gallery)} onClose={() => setGallery(null)} /> : null}
      </AnimatePresence>
    </aside>
  );
}
