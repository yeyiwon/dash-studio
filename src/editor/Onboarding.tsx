'use client';
// 시작 안내 — 강제 팝업이 아니라 캔버스 구석의 작은 체크리스트. 사용자가 실제로 한 일을 보고 스스로 체크된다.
// 상태는 이 브라우저(localStorage)에만 남는다. 닫으면 다시 나타나지 않는다.
import { useEffect, useState } from 'react';
import { useProjectStore } from '@/project-store/store';

type Step = 'add' | 'layout' | 'data' | 'design' | 'export';
const STEPS: { id: Step; label: string; hint: string }[] = [
  { id: 'add', label: '위젯 추가', hint: '왼쪽 목록에서 카드를 누르거나 아래 + 로 추가' },
  { id: 'layout', label: '자동 배치 확인', hint: '위젯이 3개 이상이면 빈 곳 없이 다시 배치됩니다' },
  { id: 'data', label: '데이터 편집', hint: '위젯을 선택하고 오른쪽 패널이나 데이터 스튜디오에서' },
  { id: 'design', label: '디자인 바꾸기', hint: '위젯 디자인·컬렉션·테마 중 하나를 바꿔 보세요' },
  { id: 'export', label: '저장하고 이미지로 출력', hint: '자동 저장됩니다. PNG를 눌러 실제 파일로' },
];
const KEY = 'ds:onboard';

function load(): { done: Step[]; hidden: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (Array.isArray(v.done)) return { done: v.done.filter((x: string) => STEPS.some((s) => s.id === x)), hidden: !!v.hidden };
  } catch {}
  return { done: [], hidden: false };
}
function save(v: { done: Step[]; hidden: boolean }) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}

export function Onboarding() {
  const [state, setState] = useState<{ done: Step[]; hidden: boolean } | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const init = load();
    setState(init);
    // 빈 캔버스에서 시작할 때만 펼친다. 위젯이 있는 화면은 작은 버튼으로만 두어 위젯을 가리지 않는다
    // 스스로 펼쳐지지 않는다 (위젯·빈 화면 안내를 가리지 않게). 진행률만 작은 버튼에 보인다
    setOpen(false);
    const mark = (id: Step) =>
      setState((s) => {
        if (!s || s.done.includes(id)) return s;
        const next = { ...s, done: [...s.done, id] };
        save(next);
        return next;
      });
    // 이미 위젯이 있는 프로젝트(템플릿)면 앞 단계는 끝난 것으로 본다
    const now = useProjectStore.getState().project;
    if (now.widgets.length) mark('add');
    if (now.widgets.length >= 3) mark('layout');
    const unsub = useProjectStore.subscribe((s, prev) => {
      if (s.dataStudio.open && !prev.dataStudio.open) mark('data');
      const p = s.project;
      const q = prev.project;
      if (p === q || p.id !== q.id) return;
      if (p.widgets.length > q.widgets.length) mark('add');
      if (p.widgets.length >= 3) mark('layout');
      if (p.dashboard.style !== q.dashboard.style) mark('design');
      if (p.dataSources !== q.dataSources) mark('data');
      const before = new Map(q.widgets.map((w) => [w.id, w]));
      for (const w of p.widgets) {
        const o = before.get(w.id);
        if (!o) continue;
        if (o.data !== w.data || o.binding !== w.binding) mark('data');
        if (o.variant !== w.variant || o.style !== w.style) mark('design');
      }
    });
    const onExport = () => mark('export');
    window.addEventListener('ds:exported', onExport);
    return () => {
      unsub();
      window.removeEventListener('ds:exported', onExport);
    };
  }, []);

  if (!state || state.hidden) return null;
  const count = state.done.length;
  const hide = () => {
    const next = { ...state, hidden: true };
    save(next);
    setState(next);
  };
  if (count === STEPS.length && !open) return null;

  return (
    <div className={`ds-onboard ${open ? 'open' : ''}`} data-testid="onboarding" data-editor-only="">
      <button className="ds-onboard-pill" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="onboarding-toggle">
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
          <circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.5" />
          <circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(count / STEPS.length) * 56.5} 56.5`} transform="rotate(-90 11 11)" />
        </svg>
        <span>시작하기</span>
        <b>
          {count}/{STEPS.length}
        </b>
      </button>
      {open ? (
        <div className="ds-onboard-card" role="region" aria-label="시작 안내">
          <ol>
            {STEPS.map((s) => {
              const done = state.done.includes(s.id);
              return (
                <li key={s.id} className={done ? 'done' : ''} data-step={s.id} data-done={done}>
                  <i aria-hidden="true">{done ? '✓' : ''}</i>
                  <div>
                    <b>{s.label}</b>
                    {!done ? <span>{s.hint}</span> : null}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="foot">
            <a href="/templates">템플릿 보기</a>
            <button onClick={hide} data-testid="onboarding-hide">
              안내 닫기
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
