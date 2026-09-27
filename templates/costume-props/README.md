# Costume & Props Template

## 작업 전

Costume & Props MPD, Costume & Props RI 또는 이 폴더의 Template과 Prompt 관련 작업을 처음 시작하는 작업자는 [MEMORY.md](MEMORY.md)를 먼저 읽어야 합니다. `MUST`

이 폴더에는 함께 착용하거나 사용하는 의상·장비·액세서리·소품 한 세트의 MPD와 RI를 만들 때 사용하는 범용 Template을 둡니다.

## 파일

- `costume-props-mpd-authoring-template.md`: Reference에서 Costume & Props MPD를 작성하는 규칙과 YAML 골격
- `costume-props-ri-generation-template.md`: 생성형 Costume & Props RI 후보와 검수 규칙
- `costume-props-ri-generation-prompt.md`: Helper가 컴파일한 RI 입력을 넣어 이미지 생성 모델에 보내는 Prompt
- `costume-props-mpd-generation-prompt.md`: 이미지 판독 모델에 파일 전체를 그대로 보내는 MPD 생성용 Prompt
- `costume-props-preview-generation-prompt.md`: 이전 수동 Preview 시험용 Prompt. 새 RI 생성 경로에서는 사용하지 않음
- `costume-props-helper-workflow.json`: 공용 Helper에 RI Prompt 경로를 알리는 설정
- `validate-costume-props-mpd.mjs`: MPD 0.6의 형식, 이미지 순서, 보완 정보와 근거 연결을 검사하는 Script
- `compile-costume-props-ri-input.mjs`: 검증된 MPD에서 RI 생성 입력을 만드는 Compiler
- `costume-props-helper.test.mjs`: Helper 연결, 실제 MPD와 Template 골격의 검사 경계를 확인하는 Test
- `MEMORY.md`: 작업자가 먼저 읽는 사용 절차와 반복 규칙

## Helper 사용

공용 [`mpd-ri-helper.bat`](../mpd-ri-helper.bat)에 이 폴더의 MPD Authoring Template을 끌어다 놓으세요. Helper는 MPD 생성 Prompt를 복사하고, 결과 YAML을 `temp/helper/costume-props/MPD.source.yml`에 보존한 뒤 0.6 규격을 검사합니다. 통과한 전체 MPD는 `MPD.yml`, RI 생성 입력은 `MPD.ri.yml`, 검사 결과는 `MPD.report.json`에 저장합니다.

Helper는 검증된 MPD에서 `MPD.ri.yml`을 만들고 [`RI Generation Prompt`](costume-props-ri-generation-prompt.md)에 삽입해 `RI.prompt.txt`를 준비합니다. 작업자는 MPD의 Costume Reference와 이 Prompt만 이미지 생성 모델에 전달합니다. 사용자가 제시한 3×2 이미지는 출력 구성의 예시이며 모델 입력으로 첨부하지 않습니다. 생성 결과는 검수 전 RI 후보입니다. 원본과 후보를 나란히 비교하고 승인 상태를 별도 Result Review에 기록하세요. 사용자에게 crop 계획을 요구하지 않습니다.

예: `node templates/mpd-ri-helper.mjs --verify templates/costume-props/costume-props-mpd-authoring-template.md --mpd path/to/MPD.yml --output path/to/output`

`--verify`로 Template 골격 또는 실제 MPD의 연결 상태를 검사할 수 있습니다. 골격 검사는 비어 있는 `references`와 `id: null`을 시험용으로만 허용합니다. 실제 MPD 검사는 고정 ID와 Reference 한 장 이상을 요구합니다. 첫 실행에서는 고정 버전 `js-yaml@5.4.2`를 받기 위해 인터넷 연결이 필요할 수 있습니다. 현재 Validator는 0.6을 검사하며 과거 0.5 MPD를 자동 변환하지 않습니다.

## 현재 범위

Reference는 의상과 장비와 액세서리와 소품의 형태·색·재질·문양·봉제선과 눈에 보이는 착장 관계를 전달하는 시각 정보 본체입니다. MPD는 생성기가 자주 틀리는 수량, 해부학적 좌우, 레이어 관계, 사용자가 알려 준 숨은 결합, 함께 쓰지 않는 변형과 소품 사용 관계만 보완합니다.

얼굴과 눈과 피부와 헤어와 체형, 신체에 고정된 날개·꼬리·뿔·추가 팔·의수는 Character에서 다룹니다. 교체하거나 벗을 수 있는 외장 장비만 Costume & Props에 넣습니다.

Costume & Props RI 후보는 원본 Reference를 바탕으로 생성한 3열×2행 디테일 시트입니다. 원본 시트의 단순 복사와 crop Atlas는 RI 산출물로 세지 않습니다. 원본에서 확인할 수 없는 후면이나 분리 부품의 구조는 추정으로 기록합니다. 후보에서 새로 생긴 정보를 MPD에 가져오면 안 됩니다.

Costume & Props MPD에는 목표 명세와 작성 근거만 기록합니다. 작성·검토 상태, RI 선택, Preview와 결과 판정, 출력 해시는 별도 Run과 Result Review에서 관리합니다.

현재 MPD 기준 버전은 `0.6`, RI Generation Template 기준 버전은 `1.1`입니다. MPD 0.6은 0.5의 목표 규격을 이어받되 Run과 RI 산출물 상태를 MPD에서 분리합니다. RI 1.1은 crop Atlas를 최종 산출물로 삼던 시험 경로를 종료하고 Helper Prompt를 통한 디테일 시트 후보를 요구합니다.
