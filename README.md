# DASH STUDIO — Phase 01: Composer & Capture Foundation

From data to design. 보고용 대시보드를 편집하고 1920×1080 PNG로 출력하는 편집기.

## 실행
```bash
npm install
npm run dev            # http://localhost:3000
npm run build && npm run start
```

## 검증
```bash
npm run typecheck      # TypeScript
npm test               # Vitest — 레이아웃 엔진·데이터·스토어 (23)
npm run build && npm run e2e   # Playwright — 편집·배치·Capture·PNG (12), 스크린샷은 artifacts/
```
E2E는 `/usr/bin/google-chrome`을 사용한다. 다른 경로는 `CHROME_PATH`로 지정.

## 구조
| 폴더 | 책임 |
| --- | --- |
| `src/shared-types` | 프로젝트 스키마 v1 (데이터·스타일·배치 분리) |
| `src/widgets` | Widget Registry, 위젯 6종 SVG 렌더러, 배치 메타데이터, 숫자 형식 |
| `src/layout-engine` | 12열 규칙 기반 자동 배치 (균형·강조·밀집) |
| `src/theme-engine` | 결과물 대시보드 테마 (Pearl Report) |
| `src/dashboard-renderer` | 편집·Capture·Export가 공유하는 단일 렌더러 |
| `src/export-engine` | 화면 밖 1920×1080 Export Stage + SnapDOM 캡처 + 해상도 검증 |
| `src/project-store` | Zustand 상태, 실행 취소/다시 실행, Demo 데이터 |
| `src/editor` | Pearl Spatial Workspace 편집기 UI (결과물 테마와 분리) |

모든 샘플 수치는 Demo Data이며 실제 회사 자료가 아니다.
폰트: Pretendard (SIL OFL 1.1), `public/fonts`.

## 배포
| 브랜치 | 환경 | 주소 |
| --- | --- | --- |
| `main` | Production | https://dash-studio-theta.vercel.app |
| `develop` 및 그 외 브랜치 | Preview | 푸시마다 Vercel이 미리보기 URL을 만든다 |

- GitHub `yeyiwon/dash-studio` ↔ Vercel 프로젝트 `dash-studio` 연결, 푸시 시 자동 배포.
- 작업은 `develop`(또는 기능 브랜치)에서 하고, 검수 후 `main`에 병합한다.
- 배포 보호(Vercel Authentication)는 해제되어 있다. 민감한 정보·환경 변수가 없고 모든 수치는 Demo Data다.
