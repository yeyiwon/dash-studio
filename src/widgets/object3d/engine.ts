// 3D 오브젝트 렌더러 — 이 모듈은 3D 위젯이 화면에 있을 때만 동적으로 불러온다(three.js 지연 로딩).
//
// 공유 렌더러: WebGL 컨텍스트는 하나만 만든다(브라우저마다 컨텍스트 수 제한이 있다). 위젯마다 장면을 그린 뒤
// 결과를 각 위젯의 2D 캔버스로 복사한다 → 위젯은 평범한 비트맵이므로 PNG·JPG·PDF·PPTX 출력에 그대로 들어간다.
// 지속 렌더링 없음: 값·설정이 바뀔 때만 한 번 그린다. 해상도는 긴 변 2048px로 제한한다.
// 환경광은 코드로 만든 방(RoomEnvironment) — 외부 HDR·유료 에셋 없음.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Object3DData } from '@/shared-types';

export interface RenderParams extends Object3DData {
  accent: string;
  /** 어두운 면 위인가 (재질 밝기 조정) */
  dark: boolean;
}

let renderer: THREE.WebGLRenderer | null = null;
let env: THREE.Texture | null = null;
let queue: Promise<unknown> = Promise.resolve();
const glbCache = new Map<string, Promise<THREE.Object3D>>();

const MAX_PX = 2048;

function setup() {
  if (renderer) return renderer;
  const canvas = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  // 컨텍스트를 잃으면(GPU 재설정·메모리 부족) 다음 렌더에서 새로 만든다
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer = null;
    env = null;
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return renderer;
}

/** 렌더러가 만들어질 수 있는가 (WebGL 미지원 환경 대비). 한 번만 검사하고, 검사용 컨텍스트는 바로 반납한다 */
let glOk: boolean | null = null;
export function supported() {
  if (glOk !== null) return glOk;
  if (renderer) return (glOk = true);
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    glOk = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    glOk = false;
  }
  return glOk;
}

function shellMaterial(kind: Object3DData['material'], dark: boolean): THREE.Material {
  switch (kind) {
    case 'glass':
      return new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.05, transmission: 1, thickness: 0.35, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.25, side: THREE.DoubleSide, transparent: true });
    case 'metal':
      return new THREE.MeshStandardMaterial({ color: dark ? 0xb9bec8 : 0xd8dbe2, metalness: 1, roughness: 0.22 });
    case 'pearl':
      return new THREE.MeshPhysicalMaterial({ color: 0xf5f1fb, roughness: 0.22, metalness: 0.05, iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 620, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.6, sheenColor: new THREE.Color(0xd8c8ff) });
    default:
      return new THREE.MeshStandardMaterial({ color: dark ? 0x5a5f6b : 0xe8ebf1, roughness: 0.82, metalness: 0 });
  }
}

function accentMaterial(accent: string, glow = 0.15, clip?: THREE.Plane[]) {
  const c = new THREE.Color(accent);
  return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, metalness: 0, transmission: 0.25, thickness: 0.8, clearcoat: 1, clearcoatRoughness: 0.1, emissive: c, emissiveIntensity: glow, ...(clip ? { clippingPlanes: clip } : {}), side: clip ? THREE.DoubleSide : THREE.FrontSide });
}

const frac = (p: RenderParams) => (p.target > 0 ? Math.min(1, Math.max(0, p.value / p.target)) : 0);

async function loadGlb(dataUrl: string): Promise<THREE.Object3D> {
  let hit = glbCache.get(dataUrl);
  if (!hit) {
    hit = (async () => {
      const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const gltf = await new GLTFLoader().parseAsync(bin.buffer, '');
      return gltf.scene;
    })();
    glbCache.set(dataUrl, hit);
  }
  return (await hit).clone(true);
}

async function buildObject(p: RenderParams): Promise<THREE.Object3D> {
  const g = new THREE.Group();
  const data = p.mode === 'data';
  const f = frac(p);
  const shell = shellMaterial(p.material, p.dark);
  switch (p.shape) {
    case 'capsule':
    case 'sphere':
    case 'vessel': {
      let outer: THREE.BufferGeometry;
      let inner: THREE.BufferGeometry;
      let lo = -1;
      let hi = 1;
      if (p.shape === 'capsule') {
        outer = new THREE.CapsuleGeometry(0.46, 1.2, 24, 64);
        inner = new THREE.CapsuleGeometry(0.38, 1.2, 24, 64);
        lo = -0.98;
        hi = 0.98;
      } else if (p.shape === 'sphere') {
        outer = new THREE.SphereGeometry(0.86, 96, 64);
        inner = new THREE.SphereGeometry(0.76, 96, 64);
        lo = -0.76;
        hi = 0.76;
      } else {
        // 실험용 비커 모양: 둥근 바닥 + 곧은 벽 + 살짝 벌어진 입구
        const prof = (s: number) => [
          new THREE.Vector2(0, -0.95),
          new THREE.Vector2(0.5 * s, -0.95),
          new THREE.Vector2(0.66 * s, -0.86),
          new THREE.Vector2(0.7 * s, -0.7),
          new THREE.Vector2(0.7 * s, 0.78),
          new THREE.Vector2(0.76 * s, 0.92),
        ];
        outer = new THREE.LatheGeometry(prof(1), 96);
        inner = new THREE.LatheGeometry(prof(0.9).map((v) => new THREE.Vector2(v.x, v.y + 0.04)), 96);
        lo = -0.9;
        hi = 0.8;
      }
      const o = new THREE.Mesh(outer, shell);
      o.renderOrder = 2;
      g.add(o);
      if (data && f > 0) {
        const level = lo + (hi - lo) * f;
        const liquid = new THREE.Mesh(inner, accentMaterial(p.accent, 0.12, [new THREE.Plane(new THREE.Vector3(0, -1, 0), level)]));
        liquid.renderOrder = 1;
        g.add(liquid);
        // 액면: 원판 하나로 표면을 닫는다
        const rAt = p.shape === 'sphere' ? Math.sqrt(Math.max(0, 0.76 * 0.76 - level * level)) : p.shape === 'capsule' ? (Math.abs(level) > 0.6 ? Math.sqrt(Math.max(0, 0.38 * 0.38 - (Math.abs(level) - 0.6) ** 2)) : 0.38) : 0.62;
        if (rAt > 0.01) {
          const top = new THREE.Mesh(new THREE.CircleGeometry(rAt, 64), accentMaterial(p.accent, 0.3));
          top.rotation.x = -Math.PI / 2;
          top.position.y = level;
          g.add(top);
        }
      }
      break;
    }
    case 'ring': {
      const track = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.1, 32, 180), shell);
      g.add(track);
      const arcLen = data ? Math.max(0.001, f) * Math.PI * 2 : Math.PI * 1.4;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.112, 32, 180, arcLen), accentMaterial(p.accent, 0.35));
      arc.rotation.z = Math.PI / 2 - arcLen; // 12시에서 시계 방향
      g.add(arc);
      g.rotation.x = -0.25;
      break;
    }
    case 'segments': {
      const N = 16;
      const lit = data ? Math.round(f * N) : N;
      for (let i = 0; i < N; i++) {
        const a = Math.PI / 2 - (i / N) * Math.PI * 2;
        const m = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.34, 0.16, 3, 0.05), i < lit ? accentMaterial(p.accent, 0.3) : shell);
        m.position.set(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0);
        m.rotation.z = a - Math.PI / 2;
        g.add(m);
      }
      g.rotation.x = -0.25;
      break;
    }
    case 'blocks': {
      const N = 8;
      const lit = data ? Math.round(f * N) : N;
      for (let i = 0; i < N; i++) {
        const m = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.17, 0.78, 3, 0.05), i < lit ? accentMaterial(p.accent, 0.18) : shell);
        m.position.y = -0.82 + i * 0.205;
        m.rotation.y = (i % 2 ? 0.035 : -0.035) * (1 - i / N);
        g.add(m);
      }
      break;
    }
    case 'glb': {
      if (!p.glb) break;
      const obj = await loadGlb(p.glb);
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const s = 1.8 / Math.max(size.x, size.y, size.z, 1e-6);
      obj.position.sub(center.multiplyScalar(s));
      obj.scale.setScalar(s);
      g.add(obj);
      break;
    }
  }
  return g;
}

function lights(scene: THREE.Scene, kind: RenderParams['light']) {
  scene.environment = env;
  if (kind === 'studio') {
    scene.environmentIntensity = 1;
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(2.5, 3, 3);
    scene.add(key);
  } else if (kind === 'soft') {
    scene.environmentIntensity = 0.85;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd6e6, 0.9));
  } else {
    scene.environmentIntensity = 0.6;
    const rim = new THREE.DirectionalLight(0xffffff, 3);
    rim.position.set(-2, 1.5, -3);
    scene.add(rim);
    const key = new THREE.DirectionalLight(0xffffff, 0.6);
    key.position.set(2, 2, 3);
    scene.add(key);
  }
}

function dispose(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((y) => y.dispose());
    else mat?.dispose();
  });
}

/**
 * 한 위젯의 장면을 그려 draw 콜백으로 넘긴다(렌더러를 공유하므로 차례대로 처리).
 * pixelRatio는 화면 배율·출력 배율. 긴 변이 MAX_PX를 넘지 않게 줄인다.
 */
export function renderObject(p: RenderParams, width: number, height: number, pixelRatio: number, draw: (src: HTMLCanvasElement, w: number, h: number) => void): Promise<void> {
  const job = queue.then(async () => {
    const t0 = performance.now();
    const r = setup();
    const pr = Math.min(pixelRatio, MAX_PX / Math.max(width, height, 1));
    const w = Math.max(1, Math.round(width * pr));
    const h = Math.max(1, Math.round(height * pr));
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    const scene = new THREE.Scene();
    lights(scene, p.light);
    const obj = await buildObject(p);
    obj.rotation.y += (p.rotY * Math.PI) / 180;
    scene.add(obj);
    const cam = new THREE.PerspectiveCamera(28, w / h, 0.1, 50);
    const dist = 4.6 / Math.max(0.4, Math.min(2, p.zoom || 1));
    const t = (Math.max(-60, Math.min(75, p.tilt)) * Math.PI) / 180;
    cam.position.set(0, Math.sin(t) * dist, Math.cos(t) * dist);
    cam.lookAt(0, 0, 0);
    r.render(scene, cam);
    if (r.getContext().isContextLost()) {
      // 한 번 더: 새 렌더러로
      renderer = null;
      const r2 = setup();
      r2.setSize(w, h, false);
      lights(scene, p.light);
      r2.render(scene, cam);
      draw(r2.domElement, w, h);
    } else draw(r.domElement, w, h);
    // 성능 확인용 기록(최근 50회): 장면 구성 + 렌더 + 복사 시간
    const log = ((globalThis as { __ds3d?: number[] }).__ds3d ??= []);
    log.push(Math.round(performance.now() - t0));
    if (log.length > 50) log.shift();
    // 가져온 GLB는 캐시와 지오메트리를 공유하므로 버리지 않는다
    if (p.shape !== 'glb') dispose(obj);
  });
  queue = job.catch(() => undefined);
  return job;
}
