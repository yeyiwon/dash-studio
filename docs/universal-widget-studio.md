# DASH STUDIO — Universal Widget Studio 전환 설계 (v0.2)

> 범위: 재무 대시보드 생성기 → 누구나 위젯을 조합해 화면을 만들고(Studio), 쓰고(Workspace), 출력하는(Capture) 범용 위젯 디자인 스튜디오.
> 이 문서는 현재 구현과 목표의 차이, 확정한 구조, 단계별 계획을 기록한다. 코드와 함께 갱신한다.

## 1. 현재 구현 진단 — 무엇이 범용이고 무엇이 재무에 묶여 있나

| 영역 | 상태 | 판단 |
|---|---|---|
| Dashboard Renderer (편집·캡처·출력 공용) | 범용 | 유지. 이번에 `view`(캔버스·배치) 주입식으로 바꿔 어떤 비율도 그린다 |
| Widget Registry (정의 1개 = 라이브러리·인스펙터·렌더러 연결) | 범용 구조 | 유지·확장. 카테고리 타입이 `'지표'|'차트'|'진행'`으로 닫혀 있음 → 확장 필요 |
| 데이터·스타일·배치 분리 (schema v1) | 범용 | 유지. `placement`(크기·고정·수동 크기) 필드를 추가해 배치 의사도 분리 |
| Undo/Redo, PNG Export, 검증된 해상도 | 범용 | 유지 |
| 레이아웃 엔진 v0.1 | **재무 보고서 전용 규칙** | 교체. "상단 지표 띠 → 차트 → 하단 진행"이라는 재무 리포트 구조가 하드코딩되어 있었고, 12×8 고정 그리드라 비율·개수·수동 편집을 다룰 수 없었다 |
| 위젯 데이터 모델 | 부분적으로 재무 | `currencyUnit`(억·백만원), `polarity`(증가가 좋은가) 등은 재무 맥락. 숫자 위젯 공통 속성으로 일반화 가능(통화/단위 포맷터) — 다음 단계 |
| 데모 데이터·카피 | 재무 | 템플릿 하나로 격하. 빈 화면·다른 템플릿 필요 |
| 테마 | Pearl 하나, 색상만 | 테마 엔진이 색·간격·반경만 다룬다. 그래프 표현·재질·타이포 변화는 미지원 |

## 2. 이번(v0.2)에 구현한 것

### 2.1 Layout Engine v0.2 — 개수·비율 적응형 Bento
- **방식**: 출력 영역을 길로틴 분할(가로/세로로 계속 자르기)하고, *사용자 순서대로 이어진 위젯 묶음*을 조각에 넣는 모든 경우를 동적 계획법으로 비교해 비용 최소 배치를 고른다.
- **비용** = 위젯별 (권장 비율 이탈) + (중요도 대비 면적 배분 오차) + (편안한 최소 크기 미달) + (직접 조절한 크기와의 차이). 빈 칸은 비싸게 매겨 거의 쓰이지 않는다.
- **크기 기준은 픽셀**: `comfort`(편안한 최소) / `floor`(압축 밀도 최소) / `aspect` 범위 / `weight`. 그래서 16:9·1:1·A4 어디서나 같은 기준.
- **부족할 때**: 편안한 크기 → 압축 밀도 → (편집 캔버스) 아래로 확장 → (고정 비율 출력) 넣지 못한 위젯을 보고. 잘라 넣거나 글자를 줄이지 않는다.
- **결정적**, 8개 ≈3ms · 12개 ≈7ms.
- 배치 모드: 균형 / 강조(Hero 위젯 가중치 ×3.5) / 밀집(가중치 평탄화 + 최소 크기 기준).

### 2.2 자동 배치 + 수동 편집 공존
| 사용자 행동 | 저장되는 의사 | 배치 엔진의 처리 |
|---|---|---|
| 위젯 드래그 → 다른 위젯 위에 놓기 | 순서 교환 (`widgets` 배열 순서) | 순서가 곧 우선순위 — 앞일수록 왼쪽 위 |
| 오른쪽 아래 핸들로 크기 조절 | `placement.span` (그리드 칸) | 비용 항으로 최대한 존중, 주변은 재배치 |
| 크기 등급 S/M/L/Wide/Tall | `placement.size` | 가중치·비율 범위를 바꿈 |
| 고정 | `placement.pin` (그리드 좌표+그리드 크기) | 장애물로 취급, 절대 이동하지 않음. 다른 그리드(다른 출력 비율)에서는 무시하고 보고 |
| 고정 위젯 드래그 | `pin` 좌표 이동 | 사실상 Freeform 배치의 출발점 |
| 자동 정렬 | 순서·수동 크기·고정 초기화 | 처음부터 자동 배치 |

### 2.3 Adaptive Widget (크기별 정보 밀도)
`densityOf(w,h)` → `compact`(핵심 값만) / `regular`(+비교·보조) / `expanded`(+추가 그래프·상세). 예: KPI는 expanded에서 6개월 추이(에디토리얼=막대, 추이선=영역)를 함께 보여주고, compact에서는 전월 텍스트를 숨긴다. 막대 그래프는 compact에서 축과 중간 라벨을 숨긴다.

### 2.4 Variant 확장
- Progress: 트랙 · 단계 · **원형 링 · 큰 숫자 · 액체**
- Bar: 세로 · **둥근 막대 · 분절 막대** · 가로
- 데이터는 그대로, 디자인만 교체.

### 2.5 Apple-style Widget Gallery
카드 클릭 → 갤러리 시트: 큰 실시간 미리보기 + 디자인 썸네일(실제 렌더러) + 크기 등급 선택 → 추가. 카드의 `+`는 바로 추가.

### 2.6 Capture 출력 비율
16:9 · 4:3 · 1:1 · 4:5 · A4 가로 · A4 세로 · 사용자 지정(800~4000px). 비율마다 같은 엔진으로 다시 배치하고 그 크기 그대로 PNG를 만든다. 편집 배치는 바뀌지 않는다.

## 3. 세 가지 모드의 관계

```
           ┌──────────── Project (widgets · placement · dashboard · capture) ────────────┐
           │                     하나의 데이터, 하나의 히스토리(Undo/Redo)                  │
           └───────────────┬───────────────────────┬───────────────────────┬────────────┘
                     resolveView('edit')      (Workspace, 예정)        resolveView('capture')
                           │                       │                       │
                  Studio Mode              Workspace Mode            Capture Mode
             편집 오버레이 + 렌더러     렌더러 + 위젯 상호작용        렌더러만, 비율별 재배치
                           └──────────────── DashboardRenderer ───────────────┘
```
- 렌더러는 하나. 모드는 "어떤 캔버스·배치로 그리고, 어떤 오버레이/상호작용을 얹느냐"만 다르다.
- Workspace Mode(다음 단계): 편집 오버레이 없음 + 위젯의 `interaction`(체크 토글, 메모 입력, 타이머)을 켠다. 실시간 위젯은 Capture 진입 시점 값으로 고정해 출력한다.

## 4. 확장 가능한 Widget Registry — 다음 단계 설계

```ts
interface WidgetDefinition<T> {
  type; label; category: WidgetCategory;            // 'data' | 'progress' | 'productivity' | 'time' | 'creative' | 'business'
  variants: { id; label; supports?: SizeClass[] }[]; // variant별 지원 크기
  layout: LayoutMeta;                               // comfort/floor/aspect/weight (px)
  dataSource: 'manual' | 'table' | 'computed' | 'interactive' | 'clock' | 'api' | 'media';
  interaction?: 'none' | 'toggle' | 'edit' | 'timer';
  fields; create(); Component;                      // Component는 density를 받아 정보 구성 변경
  snapshot?(data, now): data;                       // Capture 시점 고정(시계·타이머 등)
}
```
- 새 위젯 추가 = 정의 1개 + 컴포넌트 1개. 배치·갤러리·인스펙터·캡처는 자동 연결(현재 구조 그대로).
- 우선 추가 후보(직접 입력형, 외부 API 불필요): Line, Stacked Bar, Heatmap, Table, Checklist, Memo/Text, Clock, Calendar, Timeline, Image.

## 5. 단계별 계획 (기존 기능 보존)

| 단계 | 내용 | 상태 |
|---|---|---|
| 02-A | 배치 엔진 v0.2, 수동 편집, 크기 등급, 갤러리, Variant 확장, 크기별 반응형, Capture 비율 | **완료(이번)** |
| 02-B | 카테고리 확장 + 생산성/시간/텍스트 위젯 4~6종(Checklist, Memo, Clock, Calendar, Table, Line) | 다음 |
| 02-C | Workspace Mode(상호작용), 빈 화면·템플릿 3종(재무·개인 업무·프로젝트) | |
| 02-D | 테마 엔진 확장: 테마가 그래프 표현·재질·타이포·반경·여백까지 바꾸게. 시안 2~3안 승인 후 구현 | 디자인 승인 필요 |
| 02-E | 저장(로컬), 페이지 분할 출력, JPG/PDF | |

## 6. 알려진 한계
- 길로틴 분할만 쓰므로 '바람개비'형 배치는 만들지 않는다(대신 항상 정렬된 격자).
- 고정 위젯이 여러 개 서로 맞물리면 분할 불가 → 해당 고정을 무시하고 보고한다.
- 드래그는 '다른 위젯 위에 놓아 순서 교환' 방식. 빈 칸에 자유 배치는 고정 위젯만 가능(Freeform 모드는 02-C 이후).
- 위젯 내부 디자인은 아직 Pearl 테마 한 가지 재질.

## Phase 04 — Data Studio & Project Persistence

### 데이터 모델
- `Project.dataSources: DataSource[]` — 열(`key`, `name`, `type: number|currency|percent|date|text`)과 행(`Cell[][]`). 해석하지 못한 값은 문자열로 남겨 오류로 표시하고 계산에서 뺀다.
- `WidgetInstance.binding?: DataBinding` — `sourceId`, 항목 열 `x`, 값 열 `y[]`, `agg(none|sum|avg|count|max|min)`, `filter`, `decimals`, `target`, `limit`.
- 렌더 시점에 `boundWidget()`이 연결된 값을 계산한다 → 편집·캡처·PNG가 같은 값을 그린다. `data`는 연결을 끊었을 때 남길 마지막 값.
- 배치·크기·디자인은 바인딩과 독립. 데이터 변경은 레이아웃을 다시 계산하지 않는다. 항목이 많으면 인스펙터가 ‘최근 N개만 / 넓게 키우기’를 제안한다.
- 열 key는 머리글 이름 기반 → 같은 머리글로 데이터를 교체하면 연결이 유지된다. 열 이름을 바꿔도 key는 그대로.
- 연결 가능: KPI·영역·막대·선·누적·히트맵·도넛·게이지·진행률·표. 시계·메모·이미지·체크리스트·달력·타임라인은 자체 데이터 유지.

### Data Studio
- 표 편집(유형 선택, 오류/빈 값 칸 표시, 다음 오류로 이동, 행·열 추가/삭제, 여러 칸 붙여넣기), CSV·TSV·Excel(.xlsx) 가져오기, 붙여넣기, 미리보기(머리글·열 선택·이름·유형·시트), 기존 소스 데이터 교체(끊길 연결 경고).
- 라이브러리: papaparse 5.5.3 (MIT), read-excel-file 9.3.25 (MIT, 지연 로드), idb 8.0.4 (ISC). write-excel-file은 테스트 샘플 생성용 dev 의존성.

### 저장
- IndexedDB `dash-studio` (projects, templates). 변경 후 450ms에 자동 저장, 화면 전환·탭 숨김 시 즉시 저장. 상단에 저장 상태, 실패 시 이유를 그대로 표시.
- My Studio(`#/studio`): 실제 렌더 썸네일, 열기·이름 변경·복제·삭제(확인)·백업·템플릿으로. 새로 시작(빈 캔버스·기본 템플릿).
- 새로 만들기·템플릿 사용·복원은 언제나 새 id → 기존 프로젝트를 덮어쓰지 않는다.
- 백업 형식: `{ format: 'dash-studio-backup', version: 1, projects, templates }`. 복원 시 구조 검사 후 새 id로 추가.
- 모든 처리는 브라우저 안에서 — 외부 서버·AI API로 보내지 않는다.

## Phase 05 — Professional Design, Workspace & Export Studio

- **정보 위계·의미 색**: KPI 비교 기준(전월·전년 동기·이전 기간·목표·예산), 퍼센트 지표는 %p, 증감은 지표 방향(증가가 좋음/감소가 좋음)으로 판정하고 색과 함께 `개선/악화/보합` 글자·화살표 모양으로 표시. 이전 값이 없거나 0이면 증감을 만들지 않는다.
- **Actual vs Plan 위젯** (`variance`): 항목·실적·계획(목표/예산/전기) 범용 구조. 목표 막대(불릿) · 요약표(실적·계획·차이·달성률·상태) · 차이율 막대. 상태는 원/삼각형/마름모 모양 + 달성·주의·미달(비용은 예산 내·주의·초과). 계획 0이면 비율을 계산하지 않음. 데이터 연결 지원(실적 열·비교 열).
- **Key Insights** (`insight`): 사용자가 쓴 문장만 상태(긍정·참고·주의·위험)와 함께 표시. 자동 생성 없음.
- **레이아웃 틀** (`src/layout-engine/presets.ts`): Executive Summary · Financial Intelligence · Editorial Report · Expressive Bento. 위젯 역할(지표·추세·구성·상세·해설)로 분할 트리를 만들고 최소 가독 크기를 지키지 못하면 다음 변형 → 그래도 안 되면 적용하지 않음. 위젯 추가 없음, 고정·크기 고정 위젯이 있으면 적용하지 않고 안내.
- **테마**는 틀과 독립: Pearl Intelligence · Monochrome Precision · Editorial Paper · Chromatic Bento · Command Center. 개별 디자인 덮어쓰기는 선택 사항이며 덮어쓸 개수를 미리 안내, ‘디자인 고정’ 위젯은 제외. 밀도(여유·표준·밀집)는 간격만 바꾸며 들어가지 않으면 적용하지 않음.
- **디자인 선택 화면**: 지금 프로젝트를 실제 렌더러로 그린 미리보기(틀·테마·밀도).
- **Workspace Mode**: 같은 상태·렌더러. 위젯을 누르면 실제 값 표(연결 데이터 포함), 체크리스트·메모 수정, 일정 목록, 데이터 갱신(Data Studio), 전체 화면, 캡처로 이동.
- **Capture & Export Studio**: 비율(편집 화면·16:9·4:3·1:1·4:5·A4 가로/세로·사용자) × 해상도(기본·4K·인쇄 300DPI·사용자 긴 변) × 형식(PNG·JPG·PDF). 출력 비율용 배치는 따로 계산(틀을 쓰는 프로젝트는 같은 틀). 들어가지 않으면 잘라내지 않고 다른 비율 또는 쪽 나누기 제안 — 사용자가 누를 때만 적용(최대 8쪽). PDF는 브라우저에서 직접 작성(쪽마다 JPEG 이미지, A4는 A4 용지 크기).
- **보고서 정보**: 회사명·로고·작성일·데이터 기준일·단위·출처·주석·기밀 표시·페이지 번호·브랜드 숨기기. 모두 선택 사항, 비우면 표시 안 함.

## Phase 05.1 — Graphic Design Refinement

- **곡선·영역** (area): Luminous Spline(그라데이션 선·발광·최고점 말풍선·평균 기준선) · Precision Line(데이터 범위 축, 지점별 값·세로 기준선, 최고/최저) · Dot & Line · Minimal Sparkline(큰 숫자 + 최저/최고) + 기존. 선(line): Dual Comparison(주 계열 발광·영역·차이 띠, 비교 계열 점선) · Layered Area(겹친 그라데이션, 끝 값 라벨). 곡선은 monotone 보간만 사용(값 밖으로 튀지 않음). 영역을 칠하는 그래프는 0 기준, 선만 그리는 Precision·Dot은 축 라벨을 명시한 데이터 범위 축.
- **막대**: Capsule Track · Floating Highlight(최고·최신 강조 + 평균선) · Segmented(맨 위 칸을 남은 높이만큼 → 전체 높이 = 값) · Dot Bar(점 1개 = 단위, 마지막 점 면적 = 나머지 비율) · Ranking(정렬·순위·비중) + 기존.
- **원형·진행**: Precision Radial(100칸 = 1%, 남은 %p) · Waffle(10×10, 마지막 칸 부분 채움) · Radial Bars(원호 각도 = 비율×360°) + 기존 Segmented Arc·Orbital·Semi·Dot Matrix·Liquid·Modular.
- **KPI**: Target Metric(비교 값 눈금·달성률) · Stacked Metric(비교·차이·증감 정렬, 높이에 맞춰 줄 생략) + 기존.
- **새 위젯**: Waterfall(누적 계산, 합계 자동) · Treemap(squarified, 면적=비율) · Combo(막대 왼쪽 축 + 선 오른쪽 축, 범례에 축 표기) · Status Summary(정상·주의·위험·중지, 모양+글자). 위젯 유형 22종.
- **디자인 선택**: 인스펙터의 ‘그래프 디자인’에서 같은 위젯·같은 데이터로 모든 Variant를 실제 렌더 미리보기.
- **편집 도구**: 맥락 도구막대를 한 그룹으로 정리(버튼 36px, 아이콘 18px·선 1.6, 삭제는 구분선 뒤 같은 크기·빨간 아이콘, 실제 폭을 재서 캔버스 경계 안으로 보정, 터치 42px). 뒤로가기는 작은 꺾쇠(36px), 실행 취소/다시 실행은 감기는 화살표로 구분. Capture 하단: 복귀 · 출력 비율/해상도/파일 형식 · 사양/다운로드 세 영역, 좁은 화면에서 두 줄 + 가로 스크롤.
- SVG gradient id는 렌더마다 고유(useId) — 미리보기와 캔버스가 같은 문서에 있어도 서로 간섭하지 않음.

## Phase 06 — Commercial Beta & Launch Preparation

- 라우트: `/` 랜딩(라이브 Hero), `/app` 편집기, `/templates`, `/collections`, `/pricing`, `/privacy`(초안), `/terms`(초안), `/api/entitlements`.
- 컬렉션 6종 모두 실제 구현: Soft Organic(재질 `soft`), Graphic Modernism(재질 `block`) 추가. `CollectionDef.pack`·`showcase`로 판매 단위 메타데이터 분리.
- 템플릿 8종(빈·월간 재무·경영 실적·매출/영업·마케팅·프로젝트·개인·학습): 위젯 구성·컬렉션·레이아웃 틀이 서로 다르다.
- 권한: `src/entitlements` — 무료 기능만 서버 응답 없이 허용, 그 밖은 서버 발급 권한(`source:'server'`)만 인정. 결제 미연결, 유료 요금제는 'planned'(구매 버튼 없음).
- 보안: CSP·nosniff·frame-ancestors none 등 헤더, 가져오기 한도(10MB·5만 행·200열·셀 2000자), 형식 제한, 백업 복원 시 이미지 data URL만 허용·템플릿 검증, 새로 고침 직전 변경을 localStorage에 임시 기록 후 복구.
- 온보딩: 빈 캔버스 빠른 추가, 상단 오른쪽 '시작하기' 진행 버튼(스스로 체크, 강제 팝업 없음).
- 남은 과제: CSP의 'unsafe-inline' 제거(nonce), 실제 결제·계정, 유료 팩 자원의 서버 전달.

## Phase 07 — Material Studio · Enterprise Reporting · Corporate Default

- 기본 디자인: 신규 프로젝트 = Corporate Modern(뉴트럴 바탕, Flat 재질, Balanced). 스타일 정보가 없는 기존 프로젝트는 `LEGACY_STYLE`(이전 Pearl)로 그대로 보인다.
- 디자인 속성 분리: 전체 테마(DashboardStyle) · 위젯 디자인(컬렉션) · 그래프 디자인(variant) · 재질(material + mat) · 강조색 · 정보 밀도(density) · 레이아웃. 재질 우선순위: 위젯 > 전체(테마를 따르는 위젯만) > 컬렉션 고유.
- 재질 9종: CSS(Flat·Solid Matte·Soft Depth·Editorial Paper) + Canvas 광학(Frosted·Liquid·Iridescent Pearl·Smoked·Metallic, `src/design-system/optics.ts`). 실제 계산: 배경 굴절·색 분산·투과 흐림·Fresnel·정반사·박막 간섭. 모사: 표면 두께(SDF 높이 함수), 금속의 환경 반사(가상 스튜디오). 비트맵이므로 PNG·JPG·PDF·PPTX에 그대로 들어간다.
- 고급 설정(접힘): 재질별로 렌더러가 쓰는 값만, 그래프는 위젯·디자인별 지원 항목만(선 굵기·포인트·비교선·막대 간격·분절 수·글자 배율).
- 편집: 맥락 도구막대의 디자인 팝오버(가리키면 미리보기), 우클릭 메뉴, 더블클릭 제목 편집, 스타일 복사/붙여넣기(⌥⌘C/V), Shift·⌘ 다중 선택 일괄 적용(한 번의 실행 취소), 최근·즐겨찾기 디자인, 디자인 초기화, 전체 초기화, ⌘A.
- 업무 위젯: KPI Summary(kpigroup), Report Table(fintable, 소계·합계), Variance Bubble(bubble), KPI Icon/Ring, Ratio Gauge, Gradient Stroke, 비교선(목표·평균·이전 기간).
- 업무 보고 프리셋 6종, 목적별 디자인 추천 7종, 정보 밀도 4단계.
- PPTX: 이미지(화면 그대로) 구현, 편집 가능(실험) — 텍스트·KPI·표·기본 차트는 PowerPoint 요소, 나머지는 이미지(슬라이드 노트에 목록). 출력 전용 '회사 제출용' 스타일(원본 유지, 브랜드 색).

## Phase 08 — Intelligent Composition & Visual Intelligence

- 의미 모델(`layout-engine/semantics.ts`): 위젯마다 정보 유형·권장 영역(요약/분석/상세)·강조·밀도, 관련 위젯(같은 데이터 소스 > 제목 핵심어 > 같은 유형). 기본 성향일 뿐 강제하지 않는다.
- 품질 평가(`layout-engine/quality.ts`): 위반(겹침·밖·최소 크기·고정 이동·무단 확장·넣지 못함)은 점수가 아니라 거부. 점수 = 가독성·위계·균형·비율(평균+최악)·정렬(기준선 수)·인접성·빈 공간·의도·보존. 사용자에게 보이지 않는다.
- 후보 생성·선택(`layout-engine/intelligent.ts`): 기존 DP(순서·면적 배분 변형) + 의미 영역 띠 배치(`bandLayout`) + 보고서 틀. 자동 배치는 기존 결과를 기준으로 MARGIN(0.015) 이상 나을 때만 다른 후보로 바꾼다.
- Smart Placement: 자동·위·가운데·아래·왼쪽·오른쪽·선택 위젯 앞/옆/뒤. 후보 = 국소 삽입 전체 + 의도 순서 재배치 + 띠 배치. 추가 전 미리보기(새 자리·움직이는 위젯), 공간이 없으면 추가하지 않음.
- 배치 추천 6종(핵심 지표·균형·분석·상세·경영진·비대칭 Bento): 실제 렌더 미리보기, 같은 배치는 표시.
- 시각화 추천(`data-engine/recommend.ts`): 연결된 표의 구조(시간 축·항목 수·음수·목표 열·값 열 수)로 그래프 추천 + 이유. 그래프를 바꿔도 데이터 연결 유지. 데이터가 없으면 추천하지 않는다.
- 디자인 검사(`design-system/audit.ts` + `editor/DesignCheck.tsx`): 규칙 검사(공간·밀도·항목 과다·그래프/데이터 조합·강조색·금액 단위·빈 공간·정렬·위계) + 화면 측정(10.5px 미만 글자·대비 3:1 미만·말줄임 잘림). 수정은 누른 항목만.
- 측정: `BENCH=1 npx vitest run tests/unit/layout-bench.test.ts` → scratch/bench.json, 배치 그림은 tests/bench/viz.ts.

## 방향 정리 (2026-12-08)

- 3D 오브젝트, GLB 가져오기, 입체 액체 용기, 과한 입체 그래프 실험은 제품에서 뺐다. 코드는 `experiment/dimensional-3d` 브랜치에만 남긴다.
- 광학 재질은 Liquid Glass · Frosted Glass · Iridescent Pearl · Smoked Glass 네 가지만 선택형 표면으로 고를 수 있다. Metallic은 목록에서 숨겼다(이미 쓰는 프로젝트는 그대로 그린다).
- 기본 디자인은 Corporate Modern + Flat.
- 앞으로는 새 그래픽 기술을 더하지 않는다. 2D·절제된 2.5D 그래프 완성도, 배치·크기 자동 조절, 편집 편의, 데이터·저장·출력 안정성만 다룬다.

## Intelligent Composition Engine 보강 (2026-12-08)

Phase 08 엔진(의미 모델 · 후보 생성 · 평가 · 위치 의도 · 추천)을 그대로 쓰고, 빠져 있던 부분만 더했다.

### 알고리즘 선택
| 방식 | 판단 |
|---|---|
| Grid-based Packing / Rectangle Packing | 빈 칸을 남기거나 순서를 흩뜨린다. 업무 화면의 '꽉 찬 정렬'과 맞지 않아 쓰지 않음 |
| Recursive Space Partitioning (길로틴 분할 DP) | **기존 엔진의 핵심**. 순서를 지키며 비용 최소 분할을 정확히 찾는다 → 후보 생성기로 유지 |
| Constraint-based Optimization | 반드시 지킬 조건(겹침·밖·최소 크기·고정·무단 확장·넘침)을 '위반'으로 걸러 내는 단계로 반영 |
| Beam Search | 여러 출발 후보(순서 3종·의미 띠 4종·보고서 틀 4종)를 만들어 평가하는 형태로 반영 |
| Local Search | **이번에 추가**. 가장 좋은 순서 후보에서 이웃 순서 교환을 시도해 점수가 0.004 넘게 오를 때만 받아들임 |

외부 레이아웃 라이브러리는 쓰지 않는다. 모두 결정적이라 같은 입력이면 같은 결과가 나온다(테스트로 확인).

### 이번 변경
- **가지치기(DP):** 영역 칸 수가 위젯 최소 칸 수의 합보다 적거나, 한 위젯의 최소 너비·높이보다 작으면 바로 '불가'로 처리. 결과는 바뀌지 않고(벤치 전 항목 동일 확인) 계산만 줄어든다.
- **같은 순서 중복 계산 제거**, **국소 탐색**(예산 = n²·cols·rows·(cols+rows) 기준 추가 60ms 이내, 시계를 쓰지 않아 재현 가능).
- **넘칠 때:** 빠지는 위젯이 가장 적은 후보 → 그중 점수 높은 후보.
- **추천:** 위젯 평균 1−IoU가 0.12 미만이면 '거의 같은 배치'로 숨김.
- **가중치 교체 구조:** `evaluate({ weights })` — 나중에 사용자 선택으로 순위를 학습할 때 이 값만 바꾼다(이번에는 학습하지 않음). 가중치 선정 이유는 `quality.ts` 주석.
- **추가 가능 판정**을 가벼운 판정(`placeNew`)으로 바꿈 — 실제 추가 결과와 같은지 테스트로 확인.
- **캔버스 위 위치 지정:** 위젯 추가 메뉴가 열리면 캔버스 가장자리(위·아래·왼쪽·오른쪽)와 가운데, 각 위젯의 앞·옆·뒤가 표시된다. 가리키면 예상 자리, 누르면 지정. 공간이 없는 위치는 흐리게.

### 측정 (Vitest, Node, `tests/unit/composition-bench.test.ts`, BENCH=1 로 원자료 저장)
| 항목 | 기존 엔진 | 개선 엔진 |
|---|---|---|
| 자동 배치 평균 점수 (1~20개, 16:9 / A4 가로 / A4 세로 / 1:1) | 0.893 / 0.907 / 0.905 / 0.902 | 0.895 / 0.934 / 0.936 / 0.920 |
| 업무 템플릿 4종 × 캔버스 4종 평균 점수 | 0.872 | 0.956 (나빠진 경우 0) |
| 위치 의도 충족률 (위·아래·왼·오·가운데·앞·뒤·옆) | 25% | 100% |
| 반드시 지킬 조건 위반 (넘침 제외) | 0 | 0 |
| 위젯 1개 추가 시 움직인 기존 위젯 수 (16:9, 15개까지) | 3.07 | 2.80 |
| 추가 1회 계산 | 1.4ms | 4.1ms |
| 자동 배치 최대 계산 시간 (20개, A4 세로) | 92ms → 33ms(가지치기) | 396ms → 207ms |
| 추천 6종 계산 · 후보 간 평균 거리 | — | 2.5~5.6ms · 0.74~0.79 |
| 고정 위젯 | 유지 | 유지 |
| 같은 두 위젯 10번 교환 | — | 원래 배치로 정확히 복귀 |

- 16:9에서 17개 이상은 두 엔진 모두 다 넣지 못한다. 개선 엔진은 1개 더 넣는 대신 점수가 낮다(0.87 → 0.81).
- **Web Worker는 쓰지 않음:** 가장 오래 걸리는 경우(A4 세로, 위젯 15~20개 자동 정렬 약 0.2초)는 버튼을 누를 때 한 번이고, 드래그·추가 중 계산은 수 ms.
