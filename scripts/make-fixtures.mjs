// 테스트·시연용 샘플 데이터 (가상의 온라인 스토어 월별 실적). 실제 회사 자료가 아니다.
import writeXlsxFile from 'write-excel-file/node';
import fs from 'node:fs';
const months = ['2026-01','2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12'];
const regions = ['서울', '부산'];
const rows = [];
months.forEach((m, i) => regions.forEach((r, k) => {
  const sales = Math.round((k ? 0.6 : 1) * (42000000 + i * 3100000 + (i % 3) * 1800000));
  const orders = Math.round(sales / 38000);
  rows.push({ m, r, sales, cost: Math.round(sales * (0.58 + (i % 4) * 0.01)), orders, conv: +(2.1 + i * 0.07 + k * 0.3).toFixed(2) });
}));
const header = ['월', '지역', '매출', '비용', '주문수', '전환율'];
const csv = [header.join(','), ...rows.map((x) => [x.m, x.r, `"${x.sales.toLocaleString('en-US')}"`, x.cost, x.orders, `${x.conv}%`].join(','))].join('\n');
fs.writeFileSync('e2e/fixtures/sample-sales.csv', '﻿' + csv);
const data = [header.map((h) => ({ value: h, fontWeight: 'bold' })), ...rows.map((x) => [
  { type: Date, value: new Date(Date.UTC(Number(x.m.slice(0, 4)), Number(x.m.slice(5)) - 1, 1)), format: 'yyyy-mm-dd' },
  { value: x.r }, { type: Number, value: x.sales }, { type: Number, value: x.cost }, { type: Number, value: x.orders }, { type: Number, value: x.conv / 100, format: '0.00%' },
])];
await writeXlsxFile(data, { sheet: '월별 실적' }).toFile('e2e/fixtures/sample-sales.xlsx');
console.log('ok', rows.length);
