# NUT87 Web Driver

WEIKAV NUT87 키보드를 **인터넷 없이** 설정하는 웹 드라이버입니다.
공식 웹 드라이버(weikav.driveall.cn)는 온라인에서만 쓸 수 있어, 같은 기능을 로컬에서 실행할 수 있게 다시 만들었습니다.

> 비공식 프로젝트입니다. WEIKAV와 관계가 없으며, 사용에 따른 책임은 사용자에게 있습니다.

## 기능

- **연결**: USB 유선, 2.4G 동글 (WebHID) — 블루투스 연결은 지원하지 않습니다 (공식 드라이버도 동일). 설정할 때만 케이블이나 동글로 연결하면, 저장된 설정은 블루투스로 돌아가도 그대로 유지됩니다.
- **키 설정**: 기본 레이어 / Fn 레이어 키 변경, 초기화
- **조명**: 효과·밝기·속도·색상, 키별 색상, GIF(기본 7종 + 가져오기), 음악 연동, AI 프리셋
- **매크로**: 녹화·편집, 키에 지정, JSON 가져오기·내보내기
- **고급 키**: SOCD, MT(길게 누르기/탭), TGL, CB
- **설정**: 보고율(1000/4000/8000Hz), 키 응답 시간, 2.4G 절전, 공장 초기화
- **키 테스트**: 누른 키와 누른 시간 확인
- **백업·복원**: 키보드 설정 전체를 JSON 파일로 저장 (공식에 없는 기능)
- 한국어 / English, 라이트 / 다크 테마
- 키보드 없이 둘러볼 수 있는 데모 모드

**펌웨어 업데이트는 지원하지 않습니다.** 실수로 키보드를 망가뜨릴 위험이 있어 의도적으로 제외했고, 관련 명령은 보내지 않도록 막아 두었습니다.

## 요구 사항

- WebHID를 지원하는 브라우저: Chrome, Edge 등 Chromium 계열 (Safari, Firefox 미지원)
- Node.js 26 — [mise](https://mise.jdx.dev)를 쓰면 `mise.toml`에 맞춰 자동으로 설치됩니다

## 실행

```bash
npm install
npm run build
npm run preview   # http://localhost:4173
```

빌드한 뒤에는 인터넷 연결 없이도 동작합니다. 화면의 "키보드 연결"을 누르고 NUT87을 선택하세요.
WebHID는 `localhost` 또는 HTTPS에서만 동작합니다.

개발 서버는 `npm run dev`로 실행합니다 (http://localhost:5173).

## 개발

| 명령 | 내용 |
|---|---|
| `npm test` | 단위·컴포넌트 테스트 (Vitest) |
| `npm run typecheck` | 타입 검사 |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |

- 기술 스택: React 19, Vite, TypeScript, Ant Design, Zustand, react-i18next
- 테스트와 데모 모드는 메모리 속 가짜 키보드(`src/hid/emulator`)를 사용합니다.
- 통신 프로토콜 정리: [docs/protocol.md](docs/protocol.md)

## 확인된 환경

- NUT87 펌웨어 1.20, USB와 2.4G 모두 실기기에서 확인
