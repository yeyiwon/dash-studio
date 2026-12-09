'use client';
import { useEffect } from 'react';
import { useWorkspace } from '@/persistence/workspace';
import { Editor } from '@/editor/Editor';
import { MyStudio } from './MyStudio';
import { StartScreen } from './StartScreen';

export function App() {
  const screen = useWorkspace((s) => s.screen);
  useEffect(() => {
    void useWorkspace.getState().boot();
    // 탭을 닫거나 숨길 때 남은 변경을 바로 저장
    const flush = () => useWorkspace.getState().flushSync();
    const onVis = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    const onHash = () => {
      const m = window.location.hash.match(/^#\/p\/(.+)$/);
      if (window.location.hash === '#/studio') useWorkspace.getState().goStudio();
      else if (m) void useWorkspace.getState().open(decodeURIComponent(m[1]));
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);
  if (screen === 'start') return <StartScreen />;
  if (screen === 'studio') return <MyStudio />;
  if (screen === 'editor') return <Editor />;
  return <div className="ds-boot" aria-busy="true" />;
}
