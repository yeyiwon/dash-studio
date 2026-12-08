// Export Engine — 화면에 보이는 편집 캔버스가 아니라, 화면 밖에 원래 크기(1920×1080)로
// 다시 렌더링한 Export Stage를 캡처한다. 따라서 viewport·DPR·미리보기 확대율과 무관하다.
const FONT_FACES = ['400 16px "Pretendard Variable"', '600 16px "Pretendard Variable"', '700 16px "Pretendard Variable"'];

export class ExportError extends Error {
  constructor(
    message: string,
    public readonly stage: 'fonts' | 'render' | 'capture' | 'verify',
  ) {
    super(message);
  }
}

export interface PngResult {
  blob: Blob;
  width: number;
  height: number;
  bytes: number;
  ms: number;
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export async function waitForFonts(): Promise<void> {
  try {
    await Promise.all(FONT_FACES.map((f) => document.fonts.load(f, '가₩0')));
    await document.fonts.ready;
  } catch (e) {
    throw new ExportError(`폰트를 불러오지 못했습니다: ${(e as Error).message}`, 'fonts');
  }
  if (!FONT_FACES.every((f) => document.fonts.check(f, '가₩0'))) {
    throw new ExportError('Pretendard 폰트가 준비되지 않아 출력을 중단했습니다. 대체 폰트로 출력되는 것을 막기 위한 조치입니다.', 'fonts');
  }
}

export async function renderPng(el: HTMLElement, expected: { width: number; height: number }): Promise<PngResult> {
  return renderImage(el, expected, { scale: 1, format: 'png' });
}

/**
 * 출력 이미지. scale은 해상도 배율(4K 등) — 화면 밖 Export Stage를 원래 크기로 그린 뒤 배율을 곱해 캡처한다.
 * 실제 파일을 다시 디코딩해 픽셀 크기가 정확히 round(크기×배율)인지 확인한다.
 */
export async function renderImage(el: HTMLElement, expected: { width: number; height: number }, opts: { scale: number; format: 'png' | 'jpeg'; quality?: number }): Promise<PngResult> {
  const target = { width: Math.round(expected.width * opts.scale), height: Math.round(expected.height * opts.scale) };
  const t0 = performance.now();
  await waitForFonts();
  // 레이아웃·페인트가 끝난 뒤 캡처
  await nextFrame();
  await nextFrame();
  const rect = el.getBoundingClientRect();
  if (Math.round(rect.width) !== expected.width || Math.round(rect.height) !== expected.height) {
    throw new ExportError(`출력 영역 크기가 ${Math.round(rect.width)}×${Math.round(rect.height)}로 예상(${expected.width}×${expected.height})과 다릅니다.`, 'render');
  }
  let blob: Blob;
  try {
    const { snapdom } = await import('@zumer/snapdom');
    const capture = await snapdom(el, { dpr: 1, scale: 1, embedFonts: true, cache: 'disabled' });
    blob =
      opts.scale === 1 && opts.format === 'png'
        ? await capture.toBlob({ format: 'png', dpr: 1, scale: 1 })
        : await capture.toBlob({ format: opts.format === 'jpeg' ? 'jpeg' : 'png', dpr: 1, width: target.width, height: target.height, quality: opts.quality ?? 0.93, backgroundColor: '#ffffff' } as never);
  } catch (e) {
    throw new ExportError(`캡처에 실패했습니다: ${(e as Error).message}`, 'capture');
  }
  // 실제 파일을 다시 디코딩해 해상도를 확인한다
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(blob);
  } catch {
    throw new ExportError('생성된 이미지를 디코딩할 수 없습니다.', 'verify');
  }
  const { width, height } = bmp;
  bmp.close();
  if (Math.abs(width - target.width) > 1 || Math.abs(height - target.height) > 1) {
    throw new ExportError(`이미지 해상도가 ${width}×${height}입니다. ${target.width}×${target.height}가 아니므로 저장하지 않았습니다.`, 'verify');
  }
  return { blob, width, height, bytes: blob.size, ms: Math.round(performance.now() - t0) };
}

export function safeFileName(name: string, width: number, height: number, date = new Date(), ext = 'png', page?: number): string {
  const base = name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/\s+/g, ' ') || 'dashboard';
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  return `${base}_${width}x${height}_${ymd}${page ? `_p${page}` : ''}.${ext}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.rel = 'noopener';
  a.click();
  setTimeout(() => (a.remove(), URL.revokeObjectURL(url)), 4000);
}
