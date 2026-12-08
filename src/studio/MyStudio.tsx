'use client';
// My Studio — 내 프로젝트와 내 템플릿. 모든 내용은 이 브라우저(IndexedDB)에만 저장된다.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '@/shared-types';
import { TEMPLATES, blankWith } from '@/project-store/templates';
import { DESIGN_PRESETS } from '@/theme-engine';
import { cloneProject, deleteProject, deleteTemplate, download, listProjects, listTemplates, makeBackup, parseBackup, safeName, saveProject, saveTemplate, uid, type ProjectRecord, type TemplateRecord } from '@/persistence';
import { useWorkspace } from '@/persistence/workspace';
import { Thumb, ago } from './Thumb';
import { LogoMark } from '@/editor/icons';
import './studio.css';

const STARTERS = TEMPLATES.filter((t) => !t.group);

export function MyStudio() {
  const [projects, setProjects] = useState<ProjectRecord[] | null>(null);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'project' | 'template'; id: string; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { open, create } = useWorkspace.getState();

  const reload = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([listProjects(), listTemplates()]);
      setProjects(p);
      setTemplates(t);
    } catch (e) {
      setError(`로컬 저장소를 읽을 수 없습니다 — ${e instanceof Error ? e.message : String(e)}`);
      setProjects([]);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 3600);
    return () => clearTimeout(t);
  }, [flash]);

  const guard = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) setFlash(ok);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const rename = (rec: ProjectRecord, name: string) => {
    if (!name.trim() || name === rec.project.name) return;
    void guard(() => saveProject({ ...rec.project, name: name.trim() }));
  };

  const restore = async (file: File) => {
    await guard(async () => {
      if (file.size > 200 * 1024 * 1024) throw new Error('백업 파일이 200MB를 넘어 복원할 수 없습니다.');
      const { projects: ps, templates: ts } = parseBackup(await file.text());
      for (const p of ps) await saveProject(p);
      for (const t of ts) await saveTemplate({ ...t.project, id: uid('p') }, t.name);
      setFlash(`복원 완료 — 프로젝트 ${ps.length}개${ts.length ? ` · 템플릿 ${ts.length}개` : ''} (기존 프로젝트는 그대로)`);
    });
  };

  const backupAll = async () => {
    const ps = await listProjects();
    const ts = await listTemplates();
    download(`dash-studio-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(makeBackup(ps.map((r) => r.project), ts.map((t) => ({ name: t.name, project: t.project })))));
    setFlash(`전체 백업 파일을 내려받았습니다 — 프로젝트 ${ps.length}개`);
  };

  const [featured, ...rest] = projects ?? [];

  return (
    <div className="ms" data-testid="my-studio">
      <header className="ms-top">
        <a className="ms-brand" href="/" aria-label="DASH STUDIO 소개 페이지">
          <LogoMark />
          <b>DASH STUDIO</b>
        </a>
        <span className="ms-local">
          이 브라우저에만 저장됩니다. 브라우저 데이터를 지우면 함께 사라지니 백업해 두세요.{' '}
          <a href="/privacy">데이터 처리 안내</a>
        </span>
        <span className="spacer" />
        <button className="ms-link" onClick={() => fileRef.current?.click()} data-testid="restore-backup">
          백업 불러오기
        </button>
        <button className="ms-link" onClick={backupAll} data-testid="backup-all">
          전체 백업
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden data-testid="restore-input" onChange={(e) => (e.target.files?.[0] && restore(e.target.files[0]), (e.target.value = ''))} />
      </header>

      <main className="ms-main">
        <section className="ms-hero">
          <h1>
            My Studio<sup>{projects?.length ?? '–'}</sup>
          </h1>
          <div className="ms-starters" aria-label="새로 시작">
            {STARTERS.map((t) => (
              <button key={t.id} className="ms-starter" onClick={() => create({ ...t.make(), id: uid('p') })} data-testid={`start-${t.id}`}>
                <span className={`ms-starter-sheet ${t.id === 'blank' ? 'blank' : ''}`}>{t.id === 'blank' ? <i>+</i> : <Thumb project={t.make()} eager />}</span>
                <b>{t.id === 'blank' ? '빈 캔버스' : t.label}</b>
              </button>
            ))}
          </div>
          <div className="ms-designs" role="group" aria-label="빈 캔버스를 목적별 디자인으로 시작">
            <span>빈 캔버스 디자인</span>
            {DESIGN_PRESETS.map((d) => (
              <button key={d.id} onClick={() => create({ ...blankWith(d.id), id: uid('p') })} title={d.description} data-testid={`start-design-${d.id}`}>
                <i className={`sw sw-${d.id}`} aria-hidden />
                <b>{d.purpose}</b>
                <small>{d.label}</small>
              </button>
            ))}
          </div>
        </section>

        {error ? (
          <div className="ms-error" role="alert" data-testid="studio-error">
            {error}
            <button onClick={() => setError(null)}>닫기</button>
          </div>
        ) : null}

        {featured ? (
          <section className="ms-projects">
            <h2>프로젝트</h2>
            <div className="ms-grid">
              {[featured, ...rest].map((rec, i) => (
                <ProjectCard
                  key={rec.id}
                  rec={rec}
                  big={i === 0}
                  onOpen={() => open(rec.id)}
                  onRename={(n) => rename(rec, n)}
                  onDuplicate={() => guard(() => saveProject(cloneProject(rec.project)), `‘${rec.project.name}’를 복제했습니다`)}
                  onBackup={() => download(`${safeName(rec.project.name)}.dashstudio.json`, JSON.stringify(makeBackup([rec.project])))}
                  onTemplate={() => guard(() => saveTemplate(rec.project, rec.project.name), '내 템플릿에 저장했습니다')}
                  onDelete={() => setConfirm({ kind: 'project', id: rec.id, name: rec.project.name })}
                />
              ))}
            </div>
          </section>
        ) : projects ? (
          <p className="ms-empty">아직 프로젝트가 없습니다. 위에서 빈 캔버스나 템플릿으로 시작하세요.</p>
        ) : null}

        <section className="ms-projects">
          <h2>내 템플릿</h2>
          {templates.length ? (
            <div className="ms-grid small">
              {templates.map((t) => (
                <article key={t.id} className="ms-card" data-testid="user-template">
                  <button className="ms-card-hit" onClick={() => create(cloneProject(t.project, t.name))} aria-label={`${t.name}으로 새 프로젝트`}>
                    <Thumb project={t.project} />
                  </button>
                  <div className="ms-card-meta">
                    <b>{t.name}</b>
                    <span>
                      {ago(t.createdAt)} 저장 · 위젯 {t.project.widgets.length}
                    </span>
                  </div>
                  <div className="ms-card-actions">
                    <button onClick={() => create(cloneProject(t.project, t.name))} data-testid="use-template">
                      새 프로젝트로 사용
                    </button>
                    <button onClick={() => setConfirm({ kind: 'template', id: t.id, name: t.name })}>삭제</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="ms-empty">편집기의 ‘템플릿으로 저장’이나 프로젝트 카드의 ‘템플릿으로’를 누르면 여기에 모입니다. 템플릿을 쓰면 언제나 새 프로젝트가 만들어지고 원본은 바뀌지 않습니다.</p>
          )}
        </section>
      </main>

      {confirm ? (
        <div className="ms-dialog-back" onPointerDown={(e) => e.target === e.currentTarget && setConfirm(null)}>
          <div className="ms-dialog" role="alertdialog" aria-labelledby="ms-del">
            <h3 id="ms-del">‘{confirm.name}’ 삭제</h3>
            <p>{confirm.kind === 'project' ? '이 프로젝트와 데이터가 이 브라우저에서 영구히 삭제됩니다. 필요하면 먼저 백업하세요.' : '이 템플릿이 삭제됩니다. 이 템플릿으로 만든 프로젝트는 그대로 남습니다.'}</p>
            <div>
              <button onClick={() => setConfirm(null)}>취소</button>
              <button
                className="danger"
                data-testid="confirm-delete"
                onClick={() => {
                  const c = confirm;
                  setConfirm(null);
                  void guard(() => (c.kind === 'project' ? deleteProject(c.id) : deleteTemplate(c.id)), '삭제했습니다');
                }}
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {flash ? (
        <div className="ms-flash" role="status" data-testid="studio-flash">
          {flash}
        </div>
      ) : null}
    </div>
  );
}

function ProjectCard({
  rec,
  big,
  onOpen,
  onRename,
  onDuplicate,
  onBackup,
  onTemplate,
  onDelete,
}: {
  rec: ProjectRecord;
  big: boolean;
  onOpen(): void;
  onRename(n: string): void;
  onDuplicate(): void;
  onBackup(): void;
  onTemplate(): void;
  onDelete(): void;
}) {
  const p: Project = rec.project;
  const [name, setName] = useState(p.name);
  useEffect(() => setName(p.name), [p.name]);
  const sources = p.dataSources?.length ?? 0;
  return (
    <article className={`ms-card ${big ? 'big' : ''}`} data-testid="project-card" data-project-id={p.id}>
      <button className="ms-card-hit" onClick={onOpen} aria-label={`${p.name} 열기`} data-testid="open-project">
        <Thumb project={p} eager={big} />
      </button>
      <div className="ms-card-meta">
        <input
          value={name}
          aria-label="프로젝트 이름"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => onRename(name)}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
          data-testid="project-card-name"
        />
        <span>
          {ago(rec.updatedAt)} 수정 · 위젯 {p.widgets.length}
          {sources ? ` · 데이터 ${sources}` : ''}
        </span>
      </div>
      <div className="ms-card-actions">
        <button onClick={onDuplicate} data-testid="duplicate-project">
          복제
        </button>
        <button onClick={onTemplate}>템플릿으로</button>
        <button onClick={onBackup}>백업</button>
        <button onClick={onDelete} data-testid="delete-project">
          삭제
        </button>
      </div>
    </article>
  );
}
