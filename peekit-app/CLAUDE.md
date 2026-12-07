# CLAUDE.md

Claude Code가 이 레포에서 작업할 때 따르는 규칙입니다. 기획 단계에서 쓴 규칙은 `hk06-docs/CLAUDE.md`에 있고, 이 파일이 현재 코드 기준으로 우선합니다.

## 프로젝트

**PeeKit**: 바탕화면 가장자리에 책갈피처럼 붙는 메모지 + AI 비서 캐릭터(데스크톱 펫). Electron 앱이고 Windows/macOS를 지원합니다. 기능 설명은 `README.md`, 기획 문서는 `hk06-docs/docs/`에 있습니다.

## 명령어

Node.js 22.12 이상이 필요합니다.

```bash
npm ci                 # 의존성 설치 (리눅스 컨테이너에서는 ELECTRON_SKIP_BINARY_DOWNLOAD=1 로 Electron 바이너리 생략 가능)
npm test               # node --test test/*.test.js + vitest run pet
npm run build:pet      # pet/ TypeScript 검사 후 dist-pet/로 번들
npm run preview        # preview/mikang-preview.html 생성 (브라우저 미리보기)
npm start              # Electron 앱 실행 (GUI 필요)
npm run dist:win|dist:mac  # 설치 파일 빌드 (각 OS에서)
```

- 코드를 바꾸면 커밋 전에 `npm test`와 `npm run build:pet`을 돌립니다.
- `npm run preview`는 추적 중인 `preview/mikang-preview.html`(약 11MB)을 다시 씁니다. 미리보기를 갱신하려는 작업이 아니면 커밋하지 말고 `git checkout preview/mikang-preview.html`로 되돌립니다.

## 구조

| 위치 | 내용 |
| --- | --- |
| `electron/` | 메인 프로세스: 투명 오버레이 창, 트레이, 알림, 저장(`store.js`), Claude 정리(`ai.js`), 호스팅 AI(`hosted-ai.js`), 날씨·캘린더 |
| `src/` | 렌더러 화면: 책갈피·메모지·위젯(`app.js`), 한국어 날짜 인식(`parse.js`), 테마(`src/themes/<이름>/`) |
| `pet/` | 데스크톱 펫 (TypeScript, Vite 번들 → `dist-pet/`), 테스트는 `pet/src/**/*.test.ts` |
| `server/` | 운영용 AI 이용 코드·사용량 원장 서버, 날씨(KMA), 캘린더 OAuth |
| `test/` | node:test 단위 테스트 |
| `tools/build-preview.js` | 웹 미리보기 빌드 |
| `hk06-docs/` | PRD, 디자인, AI 스펙, 테마 만들기(`docs/THEMES.md`) |

루트의 `.exe`, `.dmg`는 Git LFS 파일로 GitHub Actions(`.github/workflows/build.yml`)가 갱신합니다. 직접 수정하거나 커밋하지 않습니다.

## 제품 규칙

- AI가 찾은 일정은 사용자가 확인한 뒤에 알람으로 등록하는 것이 원칙입니다. 동작을 바꿀 때는 `hk06-docs/docs/AI_SPEC.md`를 먼저 확인합니다.
- 평소 상태(접힘)에서 작업 화면을 가리지 않고, 오버레이는 책갈피·캐릭터·메모 위에서만 클릭을 받습니다.
- 사진은 컴퓨터 밖으로 보내지 않고(누끼 처리 포함) 저장 전에 줄입니다.

## 코딩 규칙

- 화면에 보이는 글자는 한국어로 씁니다. 식별자는 영어, 주석은 한국어 가능.
- 사용자가 입력한 글(메모, 제목, AI 응답)은 HTML로 해석하지 않습니다. `textContent`를 쓰거나 이스케이프합니다.
- API 키·토큰은 렌더러(`src/`, `pet/src/renderer/`)에 넣지 않고 메인 프로세스나 서버에서만 씁니다. `.env`, `client_secret*.json`은 읽거나 출력하거나 커밋하지 않습니다.
- 키보드 접근성과 포커스 표시를 유지하고 `prefers-reduced-motion`을 존중합니다.
- 날짜·시간은 로컬 시간대로 다루고, AI에 상대 날짜를 해석시킬 때 현재 시각을 함께 보냅니다.

## 작업 방식

- `main`에 직접 푸시하지 않고 브랜치에서 작업한 뒤 PR을 엽니다 (`hk06-docs/CONTRIBUTING.md`).
- 커밋 메시지는 `종류: 한 줄 요약` (예: `fix: 모레 아침 9시 30분 인식 수정`).
- 기능을 바꾸면 관련 문서(`README.md`, `hk06-docs/docs/*`)도 같이 고칩니다.
