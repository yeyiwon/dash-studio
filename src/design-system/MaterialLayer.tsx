'use client';
// 위젯 표면 재질 레이어. 광학 재질은 위젯 뒤 대시보드 배경을 실제로 굴절·투과시켜 canvas에 그린다.
import { createContext, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { OPTIC_DEFAULTS, parseBackdrop, renderOptic, type Backdrop, type OpticKind, type OpticParams } from './optics';

export interface OpticsEnvValue {
  backdrop: Backdrop;
  /** 이 위젯의 대시보드 안 위치 */
  x: number;
  y: number;
  /** 픽셀 배율(출력 해상도) */
  scale?: number;
}

export const OpticsEnv = createContext<OpticsEnvValue | null>(null);
/** 출력 중이면 해상도 배율 (4K = 2) */
export const OpticsScale = createContext<number | null>(null);

/** 미리보기(갤러리·랜딩)처럼 대시보드 밖에서 그릴 때 쓰는 기본 배경 */
const PREVIEW_BACKDROP = parseBackdrop(
  '#E9EDF4',
  'radial-gradient(420px 260px at 15% 10%, rgba(120, 190, 255, 0.55), transparent 70%), radial-gradient(380px 260px at 90% 95%, rgba(190, 150, 255, 0.5), transparent 70%), radial-gradient(300px 200px at 60% 40%, rgba(255, 190, 140, 0.35), transparent 70%)',
  620,
  320,
);

export interface OpticsSpec {
  kind: OpticKind;
  params: OpticParams;
}

export function MaterialLayer({ spec, width, height, radius }: { spec: OpticsSpec; width: number; height: number; radius: number }) {
  const env = useContext(OpticsEnv);
  const exportScale = useContext(OpticsScale);
  const ref = useRef<HTMLCanvasElement>(null);
  const backdrop = env?.backdrop ?? PREVIEW_BACKDROP;
  const x = env?.x ?? 0;
  const y = env?.y ?? 0;
  const key = useMemo(() => JSON.stringify([spec, width, height, radius, x, y, backdrop, exportScale]), [spec, width, height, radius, x, y, backdrop, exportScale]);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || width < 2 || height < 2) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    // 화면: 기기 배율(최대 2) · 출력: 요청 해상도 배율. 픽셀 수가 너무 많으면 줄인다
    let s = exportScale ?? Math.min(2, Math.max(1, dpr));
    const budget = 2_400_000;
    if (width * height * s * s > budget) s = Math.sqrt(budget / (width * height));
    renderOptic(c, { kind: spec.kind, params: spec.params, width, height, radius, x, y, backdrop, scale: s });
    c.dataset.rendered = '1';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <canvas ref={ref} aria-hidden data-optics={spec.kind} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: radius, pointerEvents: 'none' }} />;
}

export function opticsParams(kind: OpticKind, patch?: Partial<OpticParams>): OpticParams {
  return { ...OPTIC_DEFAULTS[kind], ...(patch ?? {}) };
}
