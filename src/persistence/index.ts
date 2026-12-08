// Persistence — 프로젝트·사용자 템플릿을 브라우저 IndexedDB에 저장한다. 외부 서버로 보내지 않는다.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Project } from '@/shared-types';
import { getDefinition } from '@/widgets/registry';

export interface ProjectRecord {
  id: string;
  project: Project;
  updatedAt: number;
  createdAt: number;
}
export interface TemplateRecord {
  id: string;
  name: string;
  project: Project;
  createdAt: number;
}

interface Schema extends DBSchema {
  projects: { key: string; value: ProjectRecord; indexes: { updatedAt: number } };
  templates: { key: string; value: TemplateRecord; indexes: { createdAt: number } };
}

const DB_NAME = 'dash-studio';
let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('이 브라우저는 로컬 저장소(IndexedDB)를 지원하지 않습니다.'));
  dbp ??= openDB<Schema>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('projects', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
      d.createObjectStore('templates', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
    },
  }).catch((e) => {
    dbp = null;
    throw e;
  });
  return dbp;
}

export const uid = (p = 'p') => `${p}-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)}`;

export async function listProjects(): Promise<ProjectRecord[]> {
  const all = await (await db()).getAll('projects');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string) {
  return (await db()).get('projects', id);
}

export async function saveProject(project: Project): Promise<ProjectRecord> {
  const d = await db();
  const prev = await d.get('projects', project.id);
  const now = Date.now();
  const rec: ProjectRecord = { id: project.id, project: { ...project, updatedAt: now }, updatedAt: now, createdAt: prev?.createdAt ?? now };
  await d.put('projects', rec);
  return rec;
}

export async function deleteProject(id: string) {
  await (await db()).delete('projects', id);
}

/** 깊은 복사 + 새 id. 원본과 데이터를 공유하지 않는다 */
export function cloneProject(p: Project, name?: string): Project {
  const c = structuredClone(p);
  return { ...c, id: uid('p'), name: name ?? `${p.name} 사본` };
}

export async function listTemplates(): Promise<TemplateRecord[]> {
  const all = await (await db()).getAll('templates');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveTemplate(project: Project, name: string): Promise<TemplateRecord> {
  const rec: TemplateRecord = { id: uid('t'), name, project: structuredClone({ ...project, name }), createdAt: Date.now() };
  await (await db()).put('templates', rec);
  return rec;
}

export async function deleteTemplate(id: string) {
  await (await db()).delete('templates', id);
}

// ── 백업 / 복원 ──────────────────────────────────────────
export const BACKUP_FORMAT = 'dash-studio-backup';
export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  projects: Project[];
  templates?: { name: string; project: Project }[];
}

export function makeBackup(projects: Project[], templates: { name: string; project: Project }[] = []): Backup {
  return { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), projects, templates };
}

/** 프로젝트 구조를 검사한다. 문제가 있으면 이유를 돌려준다 */
export function validateProject(p: unknown): string | null {
  if (!p || typeof p !== 'object') return '프로젝트 형식이 아닙니다.';
  const o = p as Partial<Project>;
  if (o.schemaVersion !== 1) return `지원하지 않는 프로젝트 버전입니다 (${String(o.schemaVersion)}).`;
  if (typeof o.name !== 'string' || !o.dashboard || !Array.isArray(o.widgets) || !o.layout || !o.capture) return '필수 항목(이름·위젯·배치·출력 설정)이 없습니다.';
  for (const w of o.widgets) {
    try {
      getDefinition(w.type);
    } catch {
      return `알 수 없는 위젯 유형이 있습니다: ${String(w.type)}`;
    }
  }
  if (o.dataSources && !Array.isArray(o.dataSources)) return '데이터 소스 형식이 잘못되었습니다.';
  return null;
}

const SAFE_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
/**
 * 외부에서 들어온 프로젝트를 정리한다: 이미지·로고는 브라우저에서 만든 data URL만 허용한다
 * (원격 주소·javascript: 등은 지운다 → 복원한 파일이 외부로 요청을 보내거나 스크립트를 실행하지 못한다).
 */
export function sanitizeProject(p: Project): Project {
  const img = (v: unknown) => (typeof v === 'string' && SAFE_IMAGE.test(v) ? v : '');
  const rep = p.dashboard.report;
  return {
    ...p,
    dashboard: rep?.logo !== undefined ? { ...p.dashboard, report: { ...rep, logo: img(rep.logo) } } : p.dashboard,
    widgets: p.widgets.map((w) => (w.type === 'image' && w.data && typeof w.data === 'object' ? ({ ...w, data: { ...w.data, src: img((w.data as { src?: unknown }).src) } } as typeof w) : w)),
  };
}

/** 백업 파일(또는 단일 프로젝트 JSON)을 읽는다. 복원은 항상 새 id로 만들어 기존 프로젝트를 덮어쓰지 않는다 */
export function parseBackup(text: string): { projects: Project[]; templates: { name: string; project: Project }[] } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('JSON 파일을 읽을 수 없습니다. DASH STUDIO 백업 파일인지 확인해 주세요.');
  }
  const o = json as Partial<Backup> & Partial<Project>;
  const projects = o.format === BACKUP_FORMAT ? (o.projects ?? []) : [o as Project];
  const templates = o.format === BACKUP_FORMAT ? (o.templates ?? []) : [];
  if (!Array.isArray(projects) || !Array.isArray(templates)) throw new Error('백업 파일 형식이 잘못되었습니다.');
  projects.forEach((p, i) => {
    const err = validateProject(p);
    if (err) throw new Error(projects.length > 1 ? `${i + 1}번째 프로젝트: ${err}` : err);
  });
  templates.forEach((t, i) => {
    const err = !t || typeof t.name !== 'string' ? '이름이 없습니다.' : validateProject(t.project);
    if (err) throw new Error(`${i + 1}번째 템플릿: ${err}`);
  });
  return {
    projects: projects.map((p) => sanitizeProject({ ...structuredClone(p), id: uid('p') })),
    templates: templates.map((t) => ({ name: t.name.slice(0, 120), project: sanitizeProject(structuredClone(t.project)) })),
  };
}

export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const safeName = (s: string) => s.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().replace(/\s+/g, ' ') || 'dashboard';
