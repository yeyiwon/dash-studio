'use client';
// 3D 오브젝트 위젯 (선택형). 화면에 보일 때만, 값·설정이 바뀔 때만 한 번 그린다.
// three.js는 이 위젯이 처음 보일 때 동적으로 불러온다 → 3D 위젯이 없는 대시보드는 비용이 없다.
import { useContext, useEffect, useRef, useState } from 'react';
import type { WidgetInstance } from '@/shared-types';
import { OpticsScale } from '@/design-system/MaterialLayer';
import { PAD, TITLE_H, WidgetFrame, tabular, type WidgetRenderProps } from '../shared';

const pctText = (v: number) => v.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function Object3DWidget({ widget, width, height, theme }: WidgetRenderProps<WidgetInstance<'object3d'>>) {
  const d = widget.data;
  const ref = useRef<HTMLCanvasElement>(null);
  const exportScale = useContext(OpticsScale);
  const [visible, setVisible] = useState(exportScale !== null);
  const [state, setState] = useState<'idle' | 'ok' | 'error' | 'nogl'>('idle');
  const accent = theme.palette[widget.style.color].solid;
  const dark = (() => {
    const m = /^#([0-9a-f]{6})$/i.exec(theme.color.ink);
    if (!m) return false;
    const n = parseInt(m[1], 16);
    return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3 > 160;
  })();
  const data = d.mode === 'data' && d.shape !== 'glb';
  const bodyW = width - PAD * 2;
  const bodyH = height - PAD * 2 - TITLE_H;
  const cw = Math.max(40, data ? bodyW * 0.62 : bodyW);
  const ch = Math.max(40, bodyH);

  // 가시 영역에 들어왔을 때 처음 그린다 (출력 스테이지에서는 바로)
  useEffect(() => {
    if (visible || exportScale !== null) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setVisible(true);
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (setVisible(true), io.disconnect()), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [visible, exportScale]);

  const key = JSON.stringify([d.shape, d.mode, d.value, d.target, d.material, d.rotY, d.tilt, d.zoom, d.light, d.glb?.length, d.glb?.slice(-64), accent, dark, cw, ch, exportScale]);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    const c = ref.current;
    if (!c) return;
    c.dataset.rendered = '0';
    (async () => {
      const eng = await import('./engine');
      if (!eng.supported()) {
        // WebGL이 없으면 안내 문구를 보여 주고, 출력이 기다리지 않도록 '그려짐'으로 표시한다
        c.dataset.rendered = '1';
        c.dataset.nogl = '1';
        return live && setState('nogl');
      }
      const pr = Math.max(exportScale ?? 1, typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1);
      await eng.renderObject({ ...d, accent, dark }, cw, ch, pr, (src, w, h) => {
        if (!live) return;
        c.width = w;
        c.height = h;
        const g = c.getContext('2d')!;
        g.clearRect(0, 0, w, h);
        // 바닥 그림자: 오브젝트 아래 옅은 타원 (WebGL 그림자 대신 2D로 — 가볍고 출력과 같다)
        const sh = g.createRadialGradient(w / 2, h * 0.86, 0, w / 2, h * 0.86, w * 0.3);
        sh.addColorStop(0, dark ? 'rgba(0,0,0,0.45)' : 'rgba(20,28,60,0.18)');
        sh.addColorStop(1, 'rgba(0,0,0,0)');
        g.save();
        g.translate(w / 2, h * 0.86);
        g.scale(1, 0.22);
        g.translate(-w / 2, -h * 0.86);
        g.fillStyle = sh;
        g.fillRect(0, 0, w, h);
        g.restore();
        g.drawImage(src, 0, 0, w, h);
      });
      if (!live) return;
      setState('ok');
      c.dataset.rendered = '1';
    })().catch(() => {
      if (!live) return;
      setState('error');
      c.dataset.rendered = '1';
    });
    return () => {
      live = false;
    };
  }, [key, visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const pct = d.target > 0 ? (d.value / d.target) * 100 : 0;
  return (
    <WidgetFrame theme={theme} title={widget.title}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ position: 'relative', width: cw, height: ch, flex: 'none' }}>
          <canvas ref={ref} data-object3d={d.shape} data-mode={d.mode} style={{ width: cw, height: ch, display: 'block' }} aria-hidden />
          {state === 'nogl' || state === 'error' ? (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', fontSize: 13, color: theme.color.muted, padding: 12 }}>
              {state === 'nogl' ? '이 브라우저는 3D(WebGL)를 지원하지 않습니다' : d.shape === 'glb' ? 'GLB 파일을 읽지 못했습니다' : '3D 장면을 그리지 못했습니다'}
            </div>
          ) : null}
          {d.shape === 'glb' && !d.glb ? <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 13, color: theme.color.muted }}>오른쪽 속성에서 GLB 파일을 가져오세요</div> : null}
        </div>
        {data ? (
          <div style={{ minWidth: 0, ...tabular }}>
            <div style={{ fontSize: Math.max(26, Math.min(64, bodyH * 0.2)), fontWeight: theme.numberWeight, letterSpacing: theme.numberTracking, color: theme.color.ink, lineHeight: 1 }}>
              {pctText(pct)}
              <span style={{ fontSize: '0.4em', color: theme.color.muted, marginLeft: 2 }}>%</span>
            </div>
            <div style={{ marginTop: 10, fontSize: 14, color: theme.color.inkSoft }}>
              {d.value.toLocaleString('ko-KR')}
              {d.unitLabel} / {d.target.toLocaleString('ko-KR')}
              {d.unitLabel}
            </div>
            {d.caption ? <div style={{ marginTop: 4, fontSize: 13, color: theme.color.muted }}>{d.caption}</div> : null}
          </div>
        ) : d.caption ? (
          <div style={{ position: 'absolute', left: 0, bottom: 0, fontSize: 13, color: theme.color.muted }}>{d.caption}</div>
        ) : null}
      </div>
    </WidgetFrame>
  );
}
