// PowerPoint 출력 (PptxGenJS, MIT). 브라우저 안에서 만들며 서버로 보내지 않는다.
//
// image    : 쪽마다 고해상도 PNG 한 장 — 화면과 완전히 같다(광학 재질·특수 그래픽 포함). 편집은 불가.
// editable : 제목·KPI 숫자·표·기본 차트(막대·선·영역·도넛·누적·복합)를 PowerPoint 고유 요소로 만든다.
//            광학 재질(유리·진주·금속), 히트맵·트리맵·폭포·게이지·버블·진행률·캘린더 등 특수 그래픽은
//            같은 자리에 이미지로 넣는다(편집 불가) — 어떤 위젯이 이미지인지 슬라이드 노트에 적는다.
import { supportsDepth } from '@/widgets/dimensional';
import type { Project, WidgetInstance } from '@/shared-types';
import type { RenderView } from '@/canvas';
import { frameFor } from '@/canvas';
import { cellRect } from '@/layout-engine';
import { resolveTheme } from '@/theme-engine';
import { widgetTheme, MATERIALS, collectionOf, materialOf } from '@/design-system';
import { boundWidget } from '@/data-engine';
import { formatShort, formatValue, unitDivisor, unitLabel, deltaOf, fmtDelta, BASIS_LABEL } from '@/widgets/format';
import { reportRows } from '@/widgets/enterprise';
import { varianceRows } from '@/widgets/report';
import { getDefinition } from '@/widgets/registry';

export interface PptxPage {
  view: RenderView;
  /** 같은 쪽을 렌더한 PNG (image 모드·이미지 대체용) */
  png: Blob;
  width: number;
  height: number;
}

const hex = (c: string) => {
  const m = c.match(/^#([0-9a-f]{6})/i);
  if (m) return m[1].toUpperCase();
  const r = c.match(/rgba?\(([^)]+)\)/);
  if (r) return r[1].split(',').slice(0, 3).map((v) => Math.round(parseFloat(v)).toString(16).padStart(2, '0')).join('').toUpperCase();
  return '151823';
};

async function blobToDataUrl(b: Blob) {
  return new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(b);
  });
}

async function crop(png: Blob, sx: number, sy: number, sw: number, sh: number): Promise<string> {
  const bmp = await createImageBitmap(png);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw));
  c.height = Math.max(1, Math.round(sh));
  c.getContext('2d')!.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

/** 편집 가능 모드에서 고유 요소로 만들 수 있는 위젯인가 */
export function editableKind(w: WidgetInstance, opticMaterial: boolean): 'kpi' | 'table' | 'chart' | 'text' | 'image' {
  if (opticMaterial) return 'image';
  // Dimensional 그래픽(도트 숫자·광학 막대·레이어 스택 등)과 3D 오브젝트는 모양이 핵심이라 이미지로 넣는다
  if (supportsDepth(w) || w.type === 'object3d') return 'image';
  if (w.type === 'kpi' || w.type === 'kpigroup') return 'kpi';
  if (w.type === 'table' || w.type === 'fintable' || w.type === 'variance') return 'table';
  if (['bar', 'line', 'area', 'donut', 'stacked', 'combo'].includes(w.type)) return 'chart';
  if (w.type === 'text' || w.type === 'insight') return 'text';
  return 'image';
}

export async function buildPptx(project: Project, pages: PptxPage[], mode: 'image' | 'editable'): Promise<{ blob: Blob; imageWidgets: string[] }> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  const out0 = pages[0].view.output;
  const SW = 13.333;
  const SH = (SW * out0.height) / out0.width;
  pptx.defineLayout({ name: 'DASH', width: SW, height: SH });
  pptx.layout = 'DASH';
  pptx.title = project.name;
  pptx.company = project.dashboard.report?.company ?? '';
  const imageWidgets: string[] = [];

  for (const page of pages) {
    const slide = pptx.addSlide();
    const { view } = page;
    const k = SW / view.output.width; // px → inch
    const sx = page.width / view.output.width; // 렌더 배율 (출력 PNG 픽셀 / 레이아웃 px)
    const full = await blobToDataUrl(page.png);
    if (mode === 'image') {
      slide.addImage({ data: full, x: 0, y: 0, w: SW, h: SH });
      slide.addNotes(`${project.dashboard.title} — DASH STUDIO 이미지 슬라이드(편집 불가). 원본은 DASH STUDIO 프로젝트 '${project.name}'.`);
      continue;
    }
    const theme = resolveTheme(project.dashboard);
    const frame = frameFor(theme, view.canvas, view.layout);
    // 배경·머리글
    const bgFlat = /gradient/.test(theme.color.backgroundGlow) && !/transparent, transparent/.test(theme.color.backgroundGlow);
    if (bgFlat) slide.addImage({ data: await crop(page.png, 0, 0, page.width, page.height), x: 0, y: 0, w: SW, h: SH });
    else slide.background = { color: hex(theme.color.background) };
    const ink = hex(theme.color.ink);
    const muted = hex(theme.color.muted);
    // 그라디언트 배경은 머리글까지 그려진 페이지 이미지를 깔므로 글자를 다시 얹지 않는다(제목이 두 번 보이는 문제)
    if (!bgFlat) slide.addText(project.dashboard.title || project.name, { x: theme.space.padX * k, y: (theme.space.padTop + 4) * k, w: SW * 0.6, h: 0.5, fontFace: 'Pretendard', fontSize: 24, bold: true, color: ink, margin: 0 });
    if (!bgFlat && project.dashboard.period) slide.addText(project.dashboard.period, { x: SW * 0.6, y: (theme.space.padTop + 10) * k, w: SW * 0.4 - theme.space.padX * k, h: 0.35, align: 'right', fontFace: 'Pretendard', fontSize: 12, color: muted, margin: 0 });
    if (!bgFlat && project.dashboard.subtitle) slide.addText(project.dashboard.subtitle, { x: theme.space.padX * k, y: (theme.space.padTop - 16) * k, w: SW * 0.5, h: 0.25, fontFace: 'Pretendard', fontSize: 10, color: muted, margin: 0 });

    const collection = project.dashboard.style?.collection ?? 'pearl';
    const notes: string[] = bgFlat ? ['· 머리글(제목·기간) — 그라디언트 배경 이미지에 포함'] : [];
    for (const [idx, it] of view.layout.items.entries()) {
      const raw = project.widgets.find((w) => w.id === it.widgetId);
      if (!raw) continue;
      const w = boundWidget(raw, project.dataSources);
      const r = cellRect(frame, it);
      const box = { x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k };
      const wt = widgetTheme(theme, w, collection, idx);
      const mat = materialOf(w, collectionOf(w, collection), theme.surface?.material);
      const optic = MATERIALS.find((m) => m.id === mat)?.engine === 'optics' || /gradient/.test(wt.frame.background) || mat === 'solid' || mat === 'dark';
      const kind = editableKind(w, optic);
      if (kind === 'image') {
        slide.addImage({ data: await crop(page.png, r.left * sx, r.top * sx, r.width * sx, r.height * sx), ...box });
        imageWidgets.push(w.title);
        notes.push(`· ${w.title} (${getDefinition(w.type).label}) — 이미지로 넣음`);
        continue;
      }
      // 위젯 바탕: 모서리 둥근 사각형 (평면 재질만 — 그 밖은 이미지 처리됨)
      slide.addShape(pptx.ShapeType.roundRect, { ...box, fill: { color: hex(wt.color.surface) }, line: { color: hex(wt.color.hairline), width: 0.75 }, rectRadius: Math.min(0.5, (wt.radius.widget * k) / Math.min(box.w, box.h)) });
      const pad = 22 * k;
      const inner = { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h - pad * 2 };
      const titleH = 0.28;
      slide.addText(w.title, { x: inner.x, y: inner.y, w: inner.w, h: titleH, fontFace: 'Pretendard', fontSize: 11, bold: true, color: hex(wt.frame.titleColor), margin: 0 });
      const body = { x: inner.x, y: inner.y + titleH + 0.06, w: inner.w, h: inner.h - titleH - 0.06 };
      const unit = w.style.currencyUnit;
      const accent = hex(wt.palette[w.style.color]?.solid ?? '#2F62D8');
      const cats = [accent, ...wt.categorical.slice(1).map(hex)];

      if (kind === 'kpi' && w.type === 'kpi') {
        const d = w.data as WidgetInstance<'kpi'>['data'];
        const f = formatValue(d.value, d.kind, unit, d.countSuffix);
        slide.addText(`${f.prefix}${f.number}${f.suffix}`, { ...body, h: body.h * 0.62, fontFace: 'Pretendard', fontSize: Math.max(18, Math.min(54, body.h * 40)), bold: true, color: ink, valign: 'middle', margin: 0 });
        const dl = deltaOf(d.value, d.previous, d.kind);
        if (dl) slide.addText(`${BASIS_LABEL[d.basis ?? 'mom']} 대비 ${dl.amount >= 0 ? '▲' : '▼'} ${fmtDelta(dl)}`, { x: body.x, y: body.y + body.h * 0.66, w: body.w, h: Math.min(0.32, body.h * 0.3), fontFace: 'Pretendard', fontSize: 11, color: muted, margin: 0 });
      } else if (kind === 'kpi' && w.type === 'kpigroup') {
        const d = w.data as WidgetInstance<'kpigroup'>['data'];
        const rows = [['지표', '이번', '전월 대비', '전년 대비'], ...d.items.map((i) => [i.label, formatShort(i.value, i.kind, unit, i.countSuffix), ((x) => (x ? `${x.amount >= 0 ? '▲' : '▼'} ${fmtDelta(x)}` : '—'))(deltaOf(i.value, i.previous, i.kind)), ((x) => (x ? `${x.amount >= 0 ? '▲' : '▼'} ${fmtDelta(x)}` : '—'))(deltaOf(i.value, i.yoy ?? null, i.kind))])];
        slide.addTable(rows.map((row, ri) => row.map((c, ci) => ({ text: c, options: { bold: ri === 0 || ci === 1, color: ri === 0 ? muted : ink, align: ci === 0 ? 'left' : 'right' } }))) as never, { ...body, fontFace: 'Pretendard', fontSize: 11, border: { type: 'none' } as never, rowH: Math.min(0.36, body.h / rows.length) });
      } else if (kind === 'table') {
        let rows: string[][] = [];
        if (w.type === 'table') {
          const d = w.data as WidgetInstance<'table'>['data'];
          rows = [d.columns, ...d.rows];
        } else if (w.type === 'variance') {
          const d = w.data as WidgetInstance<'variance'>['data'];
          const vr = varianceRows(d.items, d.polarity);
          const f = (v: number | null) => (v === null ? '—' : formatShort(v, d.kind, unit, d.countSuffix));
          rows = [['항목', '실적', d.planLabel || '계획', '차이', '달성률'], ...vr.map((v) => [v.label, f(v.actual), f(v.plan), v.diff === null ? '—' : `${v.diff >= 0 ? '+' : '−'}${f(Math.abs(v.diff))}`, v.rate === null ? '—' : `${v.rate.toFixed(1)}%`])];
        } else {
          const d = w.data as WidgetInstance<'fintable'>['data'];
          const rr = reportRows(d.rows, d.total !== false, d.totalLabel || '합계');
          const vr = varianceRows(rr.map((x) => ({ label: x.label, actual: x.actual, plan: x.plan })), d.polarity);
          const f = (v: number | null) => (v === null ? '—' : formatShort(v, d.kind, unit, d.countSuffix));
          rows = [['항목', '실적', d.planLabel || '계획', '차이', '달성률'], ...rr.map((x, i) => [`${x.level ? '   ' : ''}${x.role === 'group' && w.variant !== 'flat' ? `${x.label} 소계` : x.label}`, f(x.actual), f(x.plan), vr[i].diff === null ? '—' : `${vr[i].diff! >= 0 ? '+' : '−'}${f(Math.abs(vr[i].diff!))}`, vr[i].rate === null ? '—' : `${vr[i].rate!.toFixed(1)}%`])];
        }
        const maxRows = Math.max(2, Math.floor(body.h / 0.2));
        const shown = rows.slice(0, maxRows);
        const rowH = Math.min(0.3, body.h / shown.length);
        // 표는 글자 높이만큼 늘어나므로 줄 높이에 맞춰 글자 크기를 정한다 (위젯 칸 밖으로 넘치지 않게)
        const fs = Math.max(7, Math.min(11, rowH * 72 * 0.46));
        slide.addTable(shown.map((row, ri) => row.map((c, ci) => ({ text: String(c), options: { bold: ri === 0, color: ri === 0 ? muted : ink, align: ci === 0 ? 'left' : 'right', border: [{ type: 'none' }, { type: 'none' }, { type: 'solid', color: 'E3E6EC', pt: 0.5 }, { type: 'none' }] } }))) as never, { ...body, fontFace: 'Pretendard', fontSize: fs, rowH, margin: [0.01, 0.04, 0.01, 0.04] } as never);
      } else if (kind === 'text') {
        const text = w.type === 'insight' ? (w.data as WidgetInstance<'insight'>['data']).items.map((i) => `${i.level === 'risk' ? '● 위험' : i.level === 'warn' ? '▲ 주의' : i.level === 'good' ? '● 긍정' : '· 참고'}  ${i.text}`).join('\n') : (w.data as WidgetInstance<'text'>['data']).text;
        slide.addText(text, { ...body, fontFace: 'Pretendard', fontSize: 12, color: ink, valign: 'top', margin: 0, paraSpaceAfter: 4 });
      } else {
        // 차트: 표시 단위로 나눈 값 (축에 단위 표기)
        const d = w.data as unknown as { kind: 'currency' | 'count' | 'percent'; series?: { label: string; value: number }[]; columns?: string[]; rows?: { label: string; values: number[] }[]; segments?: { label: string; value: number }[]; countSuffix?: string; lineKind?: string };
        const div = unitDivisor(d.kind, unit);
        const ul = unitLabel(d.kind, unit, d.countSuffix);
        const base = { ...body, fontFace: 'Pretendard', chartColors: cats, catAxisLabelFontSize: 9, valAxisLabelFontSize: 9, legendFontSize: 9, dataLabelFontSize: 8, valGridLine: { color: 'E6E8EE', size: 0.5 }, catGridLine: { style: 'none' }, valAxisTitle: ul, showValAxisTitle: !!ul, valAxisTitleFontSize: 8 } as Record<string, unknown>;
        if (w.type === 'donut' && d.segments) {
          slide.addChart(pptx.ChartType.doughnut, [{ name: w.title, labels: d.segments.map((s) => s.label), values: d.segments.map((s) => s.value / div) }], { ...base, holeSize: 62, showLegend: true, legendPos: 'r', showPercent: true, showValue: false } as never);
        } else if ((w.type === 'bar' || w.type === 'area') && d.series) {
          slide.addChart(w.type === 'bar' ? pptx.ChartType.bar : pptx.ChartType.area, [{ name: w.title, labels: d.series.map((s) => s.label), values: d.series.map((s) => s.value / div) }], { ...base, valAxisMinVal: 0, barDir: w.variant === 'horizontal' || w.variant === 'ranking' ? 'bar' : 'col', showLegend: false, showValue: w.type === 'bar', dataLabelFormatCode: '#,##0.0' } as never);
        } else if (w.type === 'combo' && d.columns && d.rows && d.rows.length >= 2) {
          const ld = d.lineKind === 'percent' ? 1 : div;
          slide.addChart(
            [
              { type: pptx.ChartType.bar, data: [{ name: d.rows[0].label, labels: d.columns, values: d.rows[0].values.map((v) => v / div) }], options: { chartColors: [cats[0]], barGapWidthPct: 60 } },
              { type: pptx.ChartType.line, data: [{ name: d.rows[1].label, labels: d.columns, values: d.rows[1].values.map((v) => v / ld) }], options: { chartColors: [ink], secondaryValAxis: true, secondaryCatAxis: true, lineDataSymbol: 'circle' } },
            ] as never,
            { ...base, showLegend: true, legendPos: 't', valAxes: [{ showValAxisTitle: true, valAxisTitle: ul, valAxisMinVal: 0 }, { showValAxisTitle: true, valAxisTitle: d.lineKind === 'percent' ? '%' : ul, valGridLine: { style: 'none' } }], catAxes: [{ catAxisTitle: '' }, { catAxisHidden: true }] } as never,
          );
        } else if ((w.type === 'line' || w.type === 'stacked') && d.columns && d.rows) {
          slide.addChart(w.type === 'line' ? pptx.ChartType.line : pptx.ChartType.bar, d.rows.map((r) => ({ name: r.label, labels: d.columns!, values: r.values.map((v) => v / div) })), { ...base, showLegend: d.rows.length > 1, legendPos: 't', barGrouping: w.variant === 'grouped' ? 'clustered' : 'stacked', ...(w.type === 'stacked' ? { valAxisMinVal: 0 } : {}), lineSize: 2, lineDataSymbolSize: 5 } as never);
        } else {
          slide.addImage({ data: await crop(page.png, r.left * sx, r.top * sx, r.width * sx, r.height * sx), ...box });
          imageWidgets.push(w.title);
          notes.push(`· ${w.title} — 이미지로 넣음`);
        }
      }
    }
    slide.addNotes(
      ['DASH STUDIO 편집 가능 슬라이드.', '제목·숫자·표·막대/선/영역/도넛/누적/복합 차트는 PowerPoint에서 고칠 수 있습니다.', notes.length ? '이미지로 넣은 위젯(편집 불가):' : '모든 위젯을 편집 가능한 요소로 만들었습니다.', ...notes].join('\n'),
    );
  }
  const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
  return { blob, imageWidgets };
}

export const PPTX_EDITABLE_NOTE = '편집 가능: 제목·KPI 숫자·표(소계·합계 포함)·막대·선·영역·도넛·누적·복합 차트 / 이미지로 들어감: 광학 재질(유리·진주·금속)·컬러 면 위젯, 히트맵·트리맵·폭포·게이지·버블·진행률·캘린더·시계·이미지';
