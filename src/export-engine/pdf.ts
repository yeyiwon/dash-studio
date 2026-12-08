// 최소 PDF 작성기 — 각 쪽에 JPEG 이미지 한 장(DCTDecode). 외부 라이브러리·서버 없이 브라우저에서 만든다.
// 쪽 크기: A4 비율이면 A4(595.28×841.89pt), 그 밖에는 이미지 비율 그대로(긴 변 842pt).

export interface PdfPage {
  jpeg: Uint8Array;
  /** 이미지 픽셀 크기 */
  width: number;
  height: number;
}

const A4 = { short: 595.28, long: 841.89 };

export function pageSize(width: number, height: number, a4: boolean): { w: number; h: number } {
  if (a4) return width >= height ? { w: A4.long, h: A4.short } : { w: A4.short, h: A4.long };
  const k = A4.long / Math.max(width, height);
  return { w: +(width * k).toFixed(2), h: +(height * k).toFixed(2) };
}

export function buildPdf(pages: PdfPage[], opts: { a4: boolean; title?: string }): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (b: Uint8Array | string) => {
    const u = typeof b === 'string' ? enc.encode(b) : b;
    chunks.push(u);
    pos += u.length;
  };
  // 객체 번호: 1 카탈로그, 2 쪽 트리, 3 정보, 그 뒤 쪽마다 [쪽, 내용, 이미지]
  const n = pages.length;
  const pageObj = (i: number) => 4 + i * 3;
  const obj = (num: number, body: string | (() => void)) => {
    offsets[num] = pos;
    push(`${num} 0 obj\n`);
    if (typeof body === 'string') push(body);
    else body();
    push('\nendobj\n');
  };
  push('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')}] >>`);
  const title = (opts.title ?? 'DASH STUDIO').replace(/[^\x20-\x7e]/g, '');
  obj(3, `<< /Producer (DASH STUDIO) /Title (${title.replace(/[()\\]/g, '')}) >>`);
  pages.forEach((p, i) => {
    const sz = pageSize(p.width, p.height, opts.a4);
    // 이미지를 쪽 안에 비율을 지켜 가운데 맞춤
    const k = Math.min(sz.w / p.width, sz.h / p.height);
    const dw = +(p.width * k).toFixed(2);
    const dh = +(p.height * k).toFixed(2);
    const dx = +((sz.w - dw) / 2).toFixed(2);
    const dy = +((sz.h - dh) / 2).toFixed(2);
    const content = `q ${dw} 0 0 ${dh} ${dx} ${dy} cm /Im${i} Do Q`;
    obj(pageObj(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${sz.w} ${sz.h}] /Resources << /XObject << /Im${i} ${pageObj(i) + 2} 0 R >> >> /Contents ${pageObj(i) + 1} 0 R >>`);
    obj(pageObj(i) + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    obj(pageObj(i) + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
      push(p.jpeg);
      push('\nendstream');
    });
  });
  const total = 4 + n * 3;
  const xref = pos;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
