'use client';
// 디자인 검사 — 프로젝트 규칙 검사(audit.ts) + 실제로 그려진 캔버스 측정(글자 크기·명암·잘림).
// 아무것도 자동으로 고치지 않는다. 사용자가 '수정'을 누른 항목만 한 번의 실행 취소 단위로 적용한다.
import { useCallback, useEffect, useState } from 'react';
import { useProjectStore } from '@/project-store/store';
import { auditProject, type Issue } from '@/design-system/audit';
import { DENSITIES, currentStyle } from '@/theme-engine';
import { IconClose } from './icons';

/** 화면에서 실제로 보이는 크기(편집 확대율 제외)의 글자 크기 */
const MIN_TEXT = 10.5;

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
function bgOf(el: Element, stop: Element): number[] | null {
  for (let e: Element | null = el; e && e !== stop.parentElement; e = e.parentElement) {
    const v = parse(getComputedStyle(e).backgroundColor);
    if (v.length >= 3 && (v[3] ?? 1) > 0.85) return v.slice(0, 3);
    if (getComputedStyle(e).backgroundImage !== 'none') return null; // 그라디언트·이미지 위 글자는 판단하지 않는다
  }
  return null;
}

/** 캔버스 DOM을 측정해 화면에서만 알 수 있는 문제를 찾는다 */
export function measureCanvas(): Issue[] {
  const sheet = document.querySelector('[data-testid=canvas-sheet] .ds-sheet-scale') as HTMLElement | null;
  if (!sheet) return [];
  const scale = sheet.getBoundingClientRect().width / sheet.offsetWidth || 1;
  const small: Map<string, number> = new Map();
  const low: Map<string, number> = new Map();
  const cut: Map<string, number> = new Map();
  const titles = new Map<string, string>();
  useProjectStore.getState().project.widgets.forEach((w) => titles.set(w.id, w.title));
  sheet.querySelectorAll<HTMLElement>('[data-widget-id]').forEach((root) => {
    const id = root.dataset.widgetId!;
    if (root.closest('[data-editor-only]')) return;
    const optical = !!root.querySelector('canvas[data-optics]');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || seen.has(el) || !n.textContent?.trim() || el.closest('[data-editor-only]')) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      // 실제 보이는 글자 크기 = 계산된 크기 × (요소에 걸린 변환 배율) ÷ 편집 확대율
      const box = el.getBoundingClientRect();
      if (!box.width) continue;
      const k = el instanceof SVGElement ? 1 : box.width / Math.max(1, (el as HTMLElement).offsetWidth || box.width);
      const px = parseFloat(cs.fontSize) * (el instanceof SVGElement ? (box.height / scale) / Math.max(1, parseFloat(cs.fontSize) * 1.2) : k / scale);
      if (px < MIN_TEXT) small.set(id, (small.get(id) ?? 0) + 1);
      if (!optical && !(el instanceof SVGElement)) {
        const fg = parse(cs.color);
        const bg = bgOf(el, root);
        if (fg.length >= 3 && bg && (fg[3] ?? 1) > 0.5) {
          const a = luminance(fg.slice(0, 3));
          const b = luminance(bg);
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (ratio < 3) low.set(id, (low.get(id) ?? 0) + 1);
        }
      }
      if (!(el instanceof SVGElement) && cs.textOverflow === 'ellipsis' && (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1) cut.set(id, (cut.get(id) ?? 0) + 1);
    }
  });
  const out: Issue[] = [];
  const list = (m: Map<string, number>) => [...m.keys()];
  const names = (m: Map<string, number>) => list(m).slice(0, 3).map((id) => `‘${titles.get(id)}’`).join(', ') + (m.size > 3 ? ` 외 ${m.size - 3}개` : '');
  if (small.size) out.push({ id: 'small-text', severity: 'medium', title: '글자가 너무 작습니다', detail: `${names(small)}에 출력 크기 기준 ${MIN_TEXT}px보다 작은 글자가 있습니다. 위젯을 키우거나 밀도를 ‘여유’로 바꾸세요.`, widgets: list(small), fix: { kind: 'density', density: 'spacious', label: '여유 있게' } });
  if (low.size) out.push({ id: 'contrast', severity: 'high', title: '명암 대비가 낮은 글자', detail: `${names(low)}에 배경과 대비가 3:1보다 낮은 글자가 있습니다. 강조색이나 재질을 바꾸세요. 유리 재질은 배경에 따라 달라져 검사에서 뺐습니다.`, widgets: list(low) });
  if (cut.size) out.push({ id: 'truncated', severity: 'medium', title: '잘린 글자 · 범례', detail: `${names(cut)}에서 라벨이 말줄임표로 잘렸습니다. 위젯을 넓히거나 항목 이름을 줄이세요.`, widgets: list(cut) });
  return out;
}

const SEV = { high: '중요', medium: '보통', low: '참고' } as const;

export function DesignCheck({ onClose }: { onClose(): void }) {
  const project = useProjectStore((s) => s.project);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const run = useCallback(() => {
    const p = useProjectStore.getState().project;
    const order = { high: 0, medium: 1, low: 2 };
    setIssues([...auditProject(p), ...measureCanvas()].sort((a, b) => order[a.severity] - order[b.severity]));
  }, []);
  // 프로젝트가 바뀌면(수정 적용 포함) 렌더가 끝난 뒤 다시 검사
  useEffect(() => {
    const t = setTimeout(run, 350);
    return () => clearTimeout(t);
  }, [project, run]);

  const apply = (i: Issue) => {
    const st = useProjectStore.getState();
    const f = i.fix;
    if (!f) return;
    if (f.kind === 'arrange') st.autoArrange();
    else if (f.kind === 'color') st.applyStyle(f.ids, { style: { color: f.color } });
    else if (f.kind === 'unit') st.applyStyle(f.ids, { style: { currencyUnit: f.unit } });
    else if (f.kind === 'type') st.replaceType(f.id, f.type);
    else if (f.kind === 'limit') {
      const w = st.project.widgets.find((x) => x.id === f.id);
      if (w?.binding) st.setBinding(f.id, { ...w.binding, limit: f.limit });
    } else if (f.kind === 'density') {
      const d = DENSITIES.find((x) => x.id === f.density)!;
      const style = currentStyle(st.project.dashboard);
      st.applyTheme({ gap: d.gap, density: d.id, material: style.material, collection: style.collection ?? 'corporate' }, false);
    }
  };

  return (
    <aside className="ds-check-panel" role="dialog" aria-label="디자인 검사" data-testid="design-check">
      <header>
        <b>디자인 검사</b>
        <span>{issues === null ? '검사 중…' : issues.length ? `${issues.length}개 항목` : '문제 없음'}</span>
        <button className="ds-icon" onClick={onClose} aria-label="닫기" data-testid="design-check-close">
          <IconClose />
        </button>
      </header>
      {issues && !issues.length ? <p className="ok">작은 글자, 낮은 대비, 잘림, 단위·색 불일치, 배치 문제를 찾지 못했습니다.</p> : null}
      <ul>
        {issues?.map((i) => (
          <li key={i.id} data-severity={i.severity} data-testid={`issue-${i.id}`}>
            <div>
              <em>{SEV[i.severity]}</em>
              <b>{i.title}</b>
            </div>
            <p>{i.detail}</p>
            <div className="act">
              {i.widgets.length ? (
                <button onClick={() => useProjectStore.getState().select(i.widgets[0])} data-testid={`issue-show-${i.id}`}>
                  위젯 보기
                </button>
              ) : null}
              {i.fix ? (
                <button className="fix" onClick={() => apply(i)} data-testid={`issue-fix-${i.id}`}>
                  {i.fix.label}
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <footer>고치기는 누른 항목만 적용되며 실행 취소할 수 있습니다.</footer>
    </aside>
  );
}
