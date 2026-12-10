# NUT87 Web Driver

WEIKAV NUT87 키보드를 인터넷 없이 설정하는 React + Vite 웹 드라이버. 공식 웹 드라이버(weikav.driveall.cn)의 WebHID 프로토콜을 분석해 같은 기능을 다시 구현했다. 업체 코드는 복사하지 않고 프로토콜과 데이터만 참고한다.

## 범위

- 연결: USB(PID 0x880C, productName `NUT87`), 2.4G 동글(PID 0xFEF9, `NUT87 2.4G`). VID 0x0C45. 블루투스는 미지원(공식도 동일).
- 기능: 키 설정(기본/Fn 레이어), 조명(효과·키별 색상·GIF·음악·AI 프리셋), 매크로, 고급 키(SOCD/MT/TGL/CB), 설정(보고율·키 응답·2.4G 절전·초기화), 키 테스트, 백업·복원, 한국어/영어, 라이트/다크, 데모 모드.
- **펌웨어 업데이트(OTA)는 구현하지 않는다.** 키보드를 망가뜨릴 위험이 커서 사용자가 제외를 결정했다.
- 음악·AI 조명은 내장 프리셋만 지원한다(사용자 코드 실행 없음). AI 조명은 현재 상태를 유지하고 더 투자하지 않는다.

## 명령

Node는 `mise.toml`로 26에 고정되어 있다. 명령은 `mise exec --`로 실행한다.

| 명령 | 내용 |
|---|---|
| `mise exec -- npm run dev` | 개발 서버 (5173) |
| `mise exec -- npm run build` | 타입 검사 + 프로덕션 빌드 |
| `mise exec -- npm run preview` | 빌드 결과 확인 (4173) |
| `mise exec -- npm test` | Vitest 단위·컴포넌트 테스트 |
| `mise exec -- npm run typecheck` | `tsc -b` |
| `mise exec -- npm run lint` | ESLint |

## 구조

```
src/
  hid/          packet(패킷 조립·분할), transport(명령 큐·타임아웃·재시도), commands(명령 번호·화이트리스트),
                nut87Client(명령별 읽기/쓰기), deviceManager(연결·재연결·2.4G 알림), codecs/*(바이트 인코딩)
  hid/emulator/ 메모리 속 가짜 NUT87. 데모 모드와 테스트에서 사용
  config/       nut87.ts(87키 레이아웃), keycodes, lightingEffects, data/(공식에서 받은 GIF·키코드 JSON)
  store/        Zustand. deviceStore가 연결 상태와 장치 스냅숏을 가진다
  features/     화면 단위 기능 폴더 (customKeys, lighting, macro, advancedKeys, settings, keyTest, backup, device, home)
  i18n/         ko.ts, en.ts
docs/protocol.md  분석한 프로토콜 명세와 실기기 측정값
```

## 하드웨어 안전 규칙 (반드시 지킨다)

- **OTA 명령 0x80~0x88을 절대 보내지 않는다.** 0x4F, 0x40, 0x64/0x65/0x69/0x6A, 0x30/0x31도 보내지 않는다. 새 명령은 `src/hid/commands.ts`의 `Cmd`에 넣어야만 보낼 수 있다(화이트리스트).
- 사용자의 실제 키보드에 Claude가 직접 쓰기 명령을 보내지 않는다. 브라우저로 확인할 때는 **데모 모드**로 연결하고, 화면에 "데모" 태그가 보이는지 확인한 뒤 쓰기 동작을 누른다.
- 개발 서버는 권한을 준 실제 키보드에 자동으로 다시 연결된다(HMR 새로고침 포함). 쓰기 동작 전에 연결을 해제하고 데모로 바꾼다.
- 실기기 확인은 사용자에게 요청한다. 순서는 읽기 → 백업 → 작은 쓰기 → 복원이고, USB와 2.4G 각각 확인한다.
- 공장 초기화처럼 되돌릴 수 없는 동작은 확인 대화상자를 거친다.

## 실기기에서 확인된 동작 (펌웨어 1.20)

- 패킷 크기 64, 제어 usagePage는 USB 0xFF68 / 2.4G 0xFF60. 0xFF67 보조 인터페이스는 없다.
- **보고율을 바꾸면 키보드가 USB 연결을 다시 맺는다.** 기존 `HIDDevice`가 닫히므로 deviceStore가 새 장치에 자동 재연결한다.
- **2.4G 절전 시 동글이 `55 FC 04`(연결 끊김)를 보내고, 깨어날 때는 알림을 보내지 않는다.** 그래서 세션을 유지하고(`isLinkLost`), 다음 키 입력 때 다시 읽는다(`useReloadOnKeyPress`).
- **Fn 단축키(예: Fn+\)로 조명을 바꿔도 키보드가 알려주지 않는다.** 조명 화면에서는 2초마다 LED 효과를 다시 읽는다(`useLedEffectSync`).
- 키 테스트는 브라우저 `KeyboardEvent`만 쓴다. Fn 키는 보이지 않아 테스트 대상은 86키다.
- WebHID는 보안 컨텍스트(HTTPS 또는 localhost)에서만 동작한다.

## 코드 규칙

- `ko.ts`, `en.ts`, 스토어 파일은 원래부터 Prettier 결과와 다르다. 이 파일들을 Prettier로 다시 포맷하지 않는다.
- UI 문자열은 반드시 `ko.ts`와 `en.ts`에 함께 추가한다.
- 기존 import는 확장자를 붙인다(`./Foo.tsx`).
- UI 라이브러리는 Ant Design. 기본 색은 공식과 같은 `#ff6000`.

## 테스트 규칙

- 장치 동작은 `connectDemo`로 에뮬레이터를 연결해 테스트한다. 실기기 동작을 새로 알게 되면 에뮬레이터에도 반영한다.
- Ant Design 버튼형 라디오는 `pointer-events: none`이라 테스트에서 감싸는 `label`을 클릭한다.

## 사용할 ECC 스킬

프론트엔드 개발과 테스트에는 ECC 플러그인에 설치된 스킬을 사용한다.

| 상황 | 스킬 |
|---|---|
| React 컴포넌트·훅 작성 | `ecc:react-patterns` |
| 렌더링 성능(실시간 RGB 폴링, 음악 스트리밍 등) | `ecc:react-performance` |
| 공통 프론트엔드 패턴 | `ecc:frontend-patterns` |
| Vite 설정·빌드 | `ecc:vite-patterns` |
| 접근성 | `ecc:frontend-a11y`, `ecc:accessibility` |
| 새 기능·버그 수정 (테스트 먼저) | `ecc:tdd-workflow` |
| React 컴포넌트 테스트 | `ecc:react-testing` (`/ecc:react-test`) |
| E2E 테스트 (Playwright + 가짜 HID) | `ecc:e2e-testing` |
| 완료 전 검증(타입·린트·테스트·빌드) | `ecc:verification-loop` |
| 코드 리뷰 | `/ecc:react-review` |
| 빌드 오류 | `/ecc:react-build` |

## 작업 방식

- 실기기 확인이 필요한 변경은 사용자에게 확인 방법을 단계별로 안내한다.
