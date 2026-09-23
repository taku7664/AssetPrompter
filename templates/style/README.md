# Style Template

## 작업 전

Style MPD, Style RI 또는 이 폴더의 Template과 Prompt 관련 작업을 처음 시작하는 작업자는 [MEMORY.md](MEMORY.md)를 먼저 읽어야 합니다. `MUST`

이 폴더에는 함께 적용할 수 있는 표현 체계 하나의 MPD와, 원본 Style Reference를 조립하는 RI 규격을 둡니다.

## 파일

- `style-mpd-authoring-template.md`: Style MPD 작성 규칙과 YAML 골격
- `style-ri-generation-template.md`: 원본 또는 crop을 Style RI로 조립하고 검수하는 규칙
- `style-mpd-generation-prompt.md`: 이미지 판독 모델에 파일 전체를 보내는 MPD 생성용 Prompt
- `style-ri-generation-prompt.md`: 조립 도구나 작업 모델에 파일 전체를 보내는 RI 조립용 Prompt
- `validate-style-mpd.mjs`: Authoring Template의 표시된 YAML 규격과 Style 범위를 검사하고 0.2 MPD를 마이그레이션하는 Script
- `validate-style-mpd.test.mjs`: Reference 순서, crop, 범위, 우선순위와 0.2 마이그레이션 회귀 Test
- `compile-style-ri-input.mjs`: 검증된 전체 MPD에서 RI 조립에 필요한 `MPD.ri.yml`을 만드는 Compiler
- `compile-style-ri-input.test.mjs`: Reference 순서, 경량화와 Preview 상태를 검사하는 회귀 Test
- `MEMORY.md`: 작업자가 먼저 읽는 사용 절차와 반복 규칙

## MPD 검사와 마이그레이션

공용 `../mpd-ri-helper.bat`에 `style-mpd-authoring-template.md`를 끌어다 놓습니다. Helper는 MPD 원문을 `temp/helper/style/MPD.source.yml`에 보존하고, 현재 규격으로 검사한 `MPD.yml`과 RI 조립용 `MPD.ri.yml`을 만듭니다.

Validator는 원본을 덮어쓰지 않습니다. 0.2 MPD의 Reference 순서와 전체 이미지 crop을 보완하고, 작성·검토 상태, RI 연결, 고정 권위 목록과 자유문장 제약을 현재 구조에서 제거합니다. 제거한 값은 보고서에 원래 경로와 함께 남깁니다.

첫 실행에서는 고정 버전 `js-yaml@5.4.2`를 받기 위해 인터넷 연결이 필요할 수 있습니다. 검사는 YAML 구조와 범위 관계만 확인하며 Reference의 시각적 적합성, 출처나 사용 권리 자체는 확인하지 않습니다.

## 현재 범위

Style Reference는 선, 형태 단순화, 채색, 명암, 팔레트, 재질 표현과 표면 질감의 시각 정보 본체입니다. Style MPD는 Reference별 crop, 적용 범위, 우선순위와 필수·선택 적용 범위만 보완합니다.

캐릭터 정체성, 헤어, 의상과 사물 디자인, 표정, 자세, 구도, 배경 내용과 서사는 Style에서 다루지 않습니다. 작가명이나 작품명은 출처 기록에만 사용하며 생성 지시를 대신하지 않습니다.

Style RI는 원본 또는 crop을 다시 그리지 않고 묶습니다. 생성 Calibration은 Preview로만 다루며 그 결과를 MPD나 RI로 가져오지 않습니다.

현재 기준 버전은 Style MPD `0.3`, Style RI Assembly `0.4`입니다.
