# NUT87 WebHID 프로토콜 명세

공식 웹드라이버(weikav.driveall.cn, 2026-12 기준 번들)를 분석해 정리한 상호운용 명세입니다.
줄 번호는 정렬된 공식 번들 `layout.pretty.js` 기준이며, 원본 코드는 이 저장소에 포함하지 않습니다.

> ⚠️ "하드웨어 확인 필요"로 표시된 항목은 실제 키보드에서 아직 검증되지 않았습니다.

## 1. 장치 식별

| 연결 | VID | PID | productName |
|---|---|---|---|
| 유선 | 0x0C45 (3141) | 0x880C (34828) | `NUT87` |
| 2.4G 동글 | 0x0C45 (3141) | 0xFEF9 (65273) | `NUT87 2.4G` |

- 같은 PID를 다른 WEIKAV 모델(MOX65, NUT75 등)과 공유하므로 **productName으로 구분**한다.
- `requestDevice` 필터는 VID/PID만 사용 → 장치의 모든 HID 인터페이스가 반환된다.
- 제어 인터페이스: `collections` 중 usagePage가 `0xFF68, 0xFF80, 0xFF60, 0xFF00, 0xFF01, 0xFF1B` 중 하나인 것.
- 보조(대용량) 인터페이스: usagePage `0xFF67`. 공식은 유선 GIF 업로드(0x42)에 쓰되, 없으면 제어 인터페이스로 보낸다.
- 패킷 크기: `collections[0].outputReports[0].items[0].reportCount`, 기본 32.

**실기기 확인 (2026-12, 펌웨어 1.20)**

| 항목 | 유선 | 2.4G |
|---|---|---|
| 인터페이스 usagePage | 0x0001, 0x000C, 0xFF68, 0xFF70 | 0x0001, 0x000C, 0xFF70, 0xFF60 |
| 제어 usagePage | 0xFF68 | 0xFF60 |
| 패킷 크기 | 64 | 64 |
| 0xFF67 보조 인터페이스 | 없음 → GIF도 제어 인터페이스로 | 없음 |
| frameVersion / lightingVersion | 0 / 1 | 0 / 1 |
| 매크로 공간 | 512B | 512B |
| GIF 최대 프레임 (gifMaxFrames) | 200 | 200 |

- 0xFF70의 용도는 공식 번들에서 찾지 못했다(참조 없음). 사용하지 않는다.
- 2.4G 실시간 RGB는 패킷 64 + lightingVersion 1 조건이라 0x3B 경로를 쓴다.
- 보고서 ID: 항상 0 (`sendReport(0, data)`), 입력도 byte 0부터 프로토콜 헤더.

## 2. 패킷

### 요청 (`Wq`, 75640)
| byte | 의미 |
|---|---|
| 0 | `0xAA` |
| 1 | 명령 |
| 2 | 이 패킷의 데이터 길이 |
| 3–4 | 주소(바이트 오프셋), LE |
| 5 | 추가 헤더 0 (보통 0) |
| 6 | 마지막 패킷이면 1 (추가 헤더 1로 덮어쓸 수 있음) |
| 7 | 추가 헤더 2 |
| 8.. | 데이터 (`size - 8` 바이트) |

- **customHeader**: 일부 명령은 헤더 전체를 직접 지정하고 데이터는 헤더 길이 뒤에 붙는다. 이때 청크별 주소 자동 증가 없음.

### 응답 (`Gq`, 75659)
- byte0 `0x55`, byte1 = 명령, byte2 = 길이/상태, byte3–4 = 주소, 데이터는 byte8부터.
- 읽기 명령도 요청과 같은 방식으로 청크마다 요청을 보내고, 각 응답의 `[8..]`을 이어 붙여 `contentSize`로 자른다.

### 전송 엔진 (`Uq`, 75536)
- 기본값: `contentSize 24, addrStart 0, timeout 500ms, maxRetries 3, isNeedLastPacketFlag true`.
- `frameVersion == 1` 장치는 대부분 타임아웃 2000ms.
- 청크 수 = `ceil(contentSize / (size - 8))`, 청크 t의 주소 = `addrStart + t*(size-8)`.
- 응답 매칭: `inputreport` 중 `[0]==0x55 && [1]==cmd` (+ `checkAddr`이면 주소 일치). 시퀀스 번호 없음 → **명령은 직렬화해야 함**.
- 일반 명령에 체크섬 없음.
- 공식은 재시도 소진 시 `device.forget()`을 호출함 → **우리 구현은 하지 않음**.
- NUT87 경로(`Uq`)는 `checkAddr` 기본값이 false다(응답이 주소를 돌려주는지 보장 없음). 그래서 재시도가 일어나면
  늦게 오는 중복 응답이 다음 청크에 잘못 매칭될 수 있다 → 우리 구현은 재시도 성공 뒤 한 타임아웃만큼 리스너 없이 기다려 버린다.

## 3. 명령 표

| cmd | 이름 | 크기 / 비고 |
|---|---|---|
| 0x0F | SET_FACTORY_RESET | 단일 패킷, byte2 = 타입(1 키, 2 조명, 4 매크로, 255 전체). 응답 대기 없음 |
| 0x10 | GET_DEVICE_INFO | 48B |
| 0x11 / 0x21 | GET/SET_GAME_MODE | 56B |
| 0x12 / 0x22 | GET/SET_KEY | 512B (128 × 4) |
| 0x13 / 0x23 | GET/SET_LED_EFFECT | 16B |
| 0x14 / 0x24 | GET/SET_CUSTOM_LED_DATA | 512B (128 × [id,r,g,b]), timeout 2000 |
| 0x15 / 0x25 | GET/SET_MACRO | 400B 포인터 + 블롭 |
| 0x16 / 0x26 | GET/SET_FN_KEY | 512B |
| 0x1C | GET_DEFAULT_FN_KEY_MATRIX | 512B, maxRetries 1, 실패 허용 |
| 0x32 | (음악) USB LED 스트림 | |
| 0x33 | GET_ALL_LIGHTS_RGB | USB 실시간 RGB |
| 0x35 / 0x3C | 2.4G 음악 스트림 | RGB565 |
| 0x37 / 0x3B | 2.4G 실시간 RGB | RGB565. 배터리: 0x37은 첫 응답[3], 0x3B는 첫 응답[5] |
| 0x42 | SET_LED_DATA (GIF) | |
| 0x90 | SET_PROFILE | |

**보내지 않는 명령**: 0x80–0x88(OTA), 0x4F(flash download), 0x40(boot animation), 0x64/0x65/0x69/0x6A(캘리브레이션), 0x30/0x31(미확인).
구현은 화이트리스트 방식(`src/hid/commands.ts`)으로 이 외 명령을 거부한다.

## 4. 데이터 형식

### GET_DEVICE_INFO (48B)
| off | 필드 |
|---|---|
| 0 | romSize |
| 1 | 1이면 2–3이 매크로 공간 크기, 아니면 512 |
| 2–3 | macroSpaceSize LE |
| 4–5 / 6–7 | vid / pid LE |
| 8–9 | 펌웨어 버전 u16 LE → 니블 `[a,b,c,d]` → `"{ab 앞자리 0 제거}.{cd}"` (0x0102 → "1.02") |
| 16 | workMode |
| 17 | batteryLevel |
| 18 | chargeStatus |
| 19 | currentProfile (키보드는 1부터) |
| 24–25 | gifMaxFrames |
| 30 | frameVersion |
| 31 | lightingVersion |
| 32 | firmwareStatus (1 = 손상, 이후 초기화 중단) |
| 33 | maxProfile |
| 36–37 | externalVersion (0xFFFF = 없음) |

### GAME_MODE (56B) — 항상 전체 읽기-수정-쓰기
| off | 필드 |
|---|---|
| 1 | bit0 Win 잠금, bit1 Alt+Tab 잠금, bit2 Alt+F4 잠금 |
| 2 | fnSwitch |
| 3 | sleepTime (분, 0 = 끔) — 2.4G에서만 UI 노출 |
| 4 | keyDelay (1–5, 기본 3) |
| 5 | reportRate 코드 (3=1000, 4=2000, 5=4000, 6=8000) |
| 6 | systemMode |
| 18–19 | wirelessReportRate Hz LE (0이 아니면 2.4G에서 이 값을 사용) |
| 그 외 | 0 이외 값은 원본 그대로 보존 |

### 키맵 (0x12/0x22, Fn 0x16/0x26): 128 슬롯 × `[page, p1, p2, p3]`, 슬롯 = 키 `value`
| page | 의미 | 인코딩 |
|---|---|---|
| 0 | DEFAULT (펌웨어 기본) | 0,0,0 |
| 1 | MOUSE | p1 1=버튼/3=휠, p2 값 |
| 2 | KEYBOARD | p2 = HID usage |
| 3 | CONSUMER | p1 lo, p2 hi (16bit usage) |
| 6 | MACRO | p1 매크로 id(0–99), p2 모드(0 루틴, 2 다시 누르면 종료, 1 반복), p3 반복 횟수 |
| 7 | CB(콤보) | p1 수식키1 HID, p2 수식키2 HID, p3 일반 키 HID |
| 9 | MT | p1 길게 누르기 HID, p2 탭 HID, p3 시간/10 (기본 40) |
| 10 | TGL | p1 HID |
| 11 | SOCD | p1 모드(1–4), p2/p3 두 키의 HID |
| 13 | FUNC | 24bit id = p1<<16 \| p2<<8 \| p3 |
| ≥0x80 | FUNC_V2 (frameVersion 1) | 두 개의 15/16bit id |

### LED 효과 (16B)
`[mode, r, g, b, 0xFF(쓰기), r2, g2, b2, colorMode, brightness, speed, direction, effectModeType, 0, 0xAA, 0x55]`
- mode 0 = 끔, 128 = 키별 사용자 지정, 255 = GIF. NUT87 밝기/속도 1–6.
- colorMode 0 = 단색, 1 = RGB.

### 매크로
- 읽기: 주소 0에서 400B(100 × u32 LE 오프셋) → 각 오프셋에서 4B(`u16/2 = 동작 수`) → 오프셋+4에서 `n*4`B.
- 동작: `[delayLo, delayHi, code, flags]`, `isPress = flags & 0x80`, `type = (flags>>4)&7` (1 마우스, 3 키보드).
- 쓰기: 주소 0에 포인터 테이블(마지막 플래그 없음), 주소 400부터 블롭들(마지막 플래그 있음). 블롭 = `[n*2 lo, hi, 0, 0] + 동작들`.
- 키보드 동작 flags: press 0xB0 / release 0x30, 마우스: 0x90 / 0x10. 읽을 때 type 1과 2를 마우스로 본다(77260, 77295).
- 용량: 공식 UI는 `매크로 수*4 + 전체 동작 수*4 > macroSpaceSize`이면 거부한다(107525). 즉 400B 포인터 표를 뺀 블롭 크기 기준.
- 공식은 매크로 하나를 읽다 실패하면 건너뛴다. 우리는 포인터가 `[400, 400+macroSpaceSize)` 밖이어도 건너뛰고 그 ID를 기록한다.
- 동작이 0개인 매크로는 블롭을 만들지 않으며(포인터 0), 블롭이 없으면 포인터 표만 쓴다(공식과 동일).

## 5. 초기화 순서 (`deviceInit`, 75894)
0x10 → (firmwareStatus==1이면 중단) → 0x11 → 0x12 → 0x16 → 0x1C → 0x13 → 0x14 → 0x15.

## 6. 2.4G 알림 (수동 `inputreport`)
| 패킷 | 의미 |
|---|---|
| `55 FC 04` | 키보드가 동글과 연결 끊김 |
| `55 FC 05` | 키보드 리셋 (공식은 페이지 새로고침) |
| `55 FC 06` | 슬립 |
| `A6 FF 01` | 깨어남 |

## 7. 조명 스트림 (음악 / AI / GIF)

- **음악 연동**(공식 musicConfig v2): 50ms마다 음량(0~1000)을 구해 6행 × 17열 격자에 패턴을 그리고, 키마다 격자 색을 뽑아 보낸다.
  - 키 격자 위치 = 행 안 순서 + keyOffset 누적(F1 +1, Z +1, ↑ +2, Space +3, R-Alt +3).
  - 전송은 0x32(유선) / 0x3C(2.4G, 64B 패킷 + lightingVersion 1) / 0x35(그 외 2.4G) 스트림, 레벨 바이트 0 (NUT87은 도트 매트릭스가 없음).
  - 보내는 중에 새 프레임이 오면 가장 최근 것 하나만 남긴다(공식과 같음).
  - 소리는 `getDisplayMedia`의 오디오 트랙에서 받는다. 공식의 Music.exe 연동(모드 100)은 구현하지 않는다.
- **AI 조명**: 내장 프리셋 3종(무지개 그라데이션, 무지개 불꽃놀이, 물결 속 하트)을 캔버스에 그리고, 키가 덮는 영역의 평균 색을 50ms마다 음악과 같은 스트림으로 보낸다. 사용자 코드 가져오기는 지원하지 않는다.
- **GIF**(0x42): 데이터 = `[frames u16 LE, ceil(106 - speed) u16 LE]` + 프레임마다 키 순서 RGB. 탭을 열면 LED 모드를 255로 바꾼다. 실기기 gifMaxFrames = 200.
- **실시간 미리보기**: 조명 효과 탭에서 0x33(유선) / 0x3B(2.4G 64B)로 지금 켜진 색을 읽는다. 한 번 읽고 10ms 뒤 다시 읽는다(공식 isEnableLightSync).
