'use client';
import './studio.css';
// 실제 대시보드 상태를 그대로 축소해 그린 썸네일 (이미지를 따로 저장하지 않아 항상 최신)
import { useEffect, useRef, useState } from 'react';
import type { Project } from '@/shared-types';
import { DashboardRenderer } from '@/dashboard-renderer/DashboardRenderer';
import { resolveView } from '@/canvas';

export function Thumb({ project, eager = false }: { project: Project; eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [visible, setVisible] = useState(eager);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: '400px' });
    io.observe(el);
    return () => (ro.disconnect(), io.disconnect());
  }, []);
  const view = resolveView(project, 'edit');
  const s = w / view.output.width;
  return (
    <div ref={ref} className="ms-thumb" style={{ aspectRatio: `${view.output.width} / ${view.output.height}` }} data-testid="thumb">
      {visible && w > 0 ? (
        <div style={{ transform: `scale(${s})`, transformOrigin: '0 0', width: view.output.width, height: view.output.height, pointerEvents: 'none' }} aria-hidden>
          <DashboardRenderer project={project} view={view} mode="export" />
        </div>
      ) : null}
    </div>
  );
}

export function ago(t: number) {
  const d = (Date.now() - t) / 1000;
  if (d < 45) return '방금';
  if (d < 3600) return `${Math.round(d / 60)}분 전`;
  if (d < 86400) return `${Math.round(d / 3600)}시간 전`;
  if (d < 86400 * 7) return `${Math.round(d / 86400)}일 전`;
  const x = new Date(t);
  return `${x.getFullYear()}.${String(x.getMonth() + 1).padStart(2, '0')}.${String(x.getDate()).padStart(2, '0')}`;
}
