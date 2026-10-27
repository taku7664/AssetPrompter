# Character Template

## 작업 전

Character MPD, Character RI 또는 이 폴더의 Template과 Prompt 관련 작업을 처음 시작하는 작업자는 [MEMORY.md](MEMORY.md)를 먼저 읽어야 합니다. `MUST`

이 폴더에는 Character MPD와 Character Identity RI를 만들 때 사용하는 범용 Template을 둡니다.

## 파일

- `character-mpd-authoring-template.md`: 원본 자료에서 Character MPD를 작성하는 규칙과 YAML 골격
- `character-identity-ri-generation-template.md`: Reference와 MPD로 4면도를 생성하고 RI를 만드는 규칙
- `character-mpd-generation-prompt.md`: 이미지 판독 모델에 파일 전체를 그대로 보내는 MPD 생성용 Prompt
- `character-ri-generation-prompt.md`: 이미지 생성 모델에 파일 전체를 그대로 보내는 RI 생성용 Prompt
- `validate-character-mpd.mjs`: Authoring Template의 표시된 YAML 규격과 MPD를 비교하고 이전 Character MPD를 마이그레이션하는 Script
- `validate-character-mpd.test.mjs`: 누락 필드, 0.4 구조와 실제 생성 결과의 이전 `distinct_parts` 구조를 검사하는 회귀 Test
- `compile-character-ri-input.mjs`: 검증된 전체 MPD에서 이미지 생성기에 보낼 `MPD.ri.yml`과 패널 일관성 계획을 만드는 Compiler
- `compile-character-ri-input.test.mjs`: 경량화, 우선순위 경로 정리, 패널 일관성 계획과 Preview 상태를 검사하는 회귀 Test
- `MEMORY.md`: 작업자가 먼저 읽는 사용 절차와 반복 규칙

## MPD 검사와 마이그레이션

`../mpd-ri-helper.bat`에 `character-mpd-authoring-template.md`를 끌어다 놓으세요. 2번 단계에서는 생성 결과 원문을 `temp/helper/character/MPD.source.yml`로 보존하고 자동으로 검사합니다. 검사와 마이그레이션을 통과한 전체 명세는 같은 작업 폴더의 `MPD.yml`에 저장합니다. 이어서 `null`, 빈 구조, 근거와 미확정 상세, 생성에 쓰지 않는 허용 오차를 제거한 `MPD.ri.yml`을 자동으로 만들고, 이 경량본만 RI Prompt에 넣습니다. Compiler 0.3은 좌표·단위 정의인 `skull_crown: 0`, `sole: 1`, `head_width: 1`을 생성 제약에서 제거합니다. Character Helper는 정확 입력용 `RI.prompt.txt`와 한 단계 완화용 `RI.prompt.relaxed-1.txt`를 함께 만들지만, 완화안은 정확 입력이 같은 내용으로 5회 모두 실패한 뒤 `L`을 눌렀을 때만 복사합니다. 검사를 통과하지 못하면 3번 단계로 넘어가지 않습니다.

AI나 자동화 작업자는 저장소 루트에서 `node templates/mpd-ri-helper.mjs --verify templates/character/character-mpd-authoring-template.md --mpd <검증할-MPD.yml> --output <결과-폴더>`를 실행하세요. 이 명령은 클립보드를 쓰지 않고 MPD 검증·마이그레이션, RI 입력 컴파일과 최종 Prompt 조립을 검사합니다.

Validator는 원본을 바꾸지 않습니다. `MPD.yml`을 검사하면 `MPD.migrated.yml`에 결과를 저장하고, 제거한 경로와 원래 값은 `MPD.migrated.report.json`에 저장합니다. `character-mpd-authoring-template.md`에서 표시된 YAML 블록을 현재 규격으로 읽고, 빠진 필드를 채우며 Template에 없는 필드를 마이그레이션 결과에서 제거합니다. Character MPD 0.4의 수치 구조와 이전 `distinct_parts` 필드명은 현재 구조로 옮깁니다. 타입이 충돌하거나 의미를 알 수 없는 값은 원문에 남기고 오류나 경고로 알려 줍니다.

첫 실행에서는 고정 버전 `js-yaml@5.4.2`를 받기 위해 인터넷 연결이 필요할 수 있습니다. 이 검사는 YAML 구조, 측정 시점과 수치 관계의 내부 일관성을 확인하지만 Reference와의 시각적 일치는 확인하지 않습니다.

## 현재 범위

원본 Reference는 얼굴과 눈과 헤어와 피부, 캐릭터 고유 신체 부위의 시각 정보 본체입니다. Character MPD는 사용자가 제공한 연령 분류와, Reference·체형 기준표·체형 기준 이미지에서 확정한 체형 수치, 신체 특징, 추가·대체 신체 부위의 개수와 좌우와 몸과의 연결 관계만 보완합니다. 연령 분류는 기준복을 고를 때만 사용하며 체형을 바꾸는 근거로 사용하지 않습니다. `declared_age_group`이 `unknown`이면 MPD 값은 유지한 채 RI 생성에서만 `adult` 기준복을 적용합니다. 의상과 무기와 장신구, 착탈식 외장 장비는 Costume and Props MPD에서 다룹니다.

Character MPD Template의 현재 기준 버전은 `0.10`, Character Identity RI Generation Template은 `0.22`입니다. Character MPD에는 캐릭터 목표 명세와 그 근거를 보존하고, RI `0.11`부터 매 생성 시 전체 MPD에서 경량 실행 입력을 컴파일합니다. RI `0.12`는 한 부위의 극단값을 전체 체형 유형으로 일반화하거나 미지정 부위를 새 극단으로 만드는 것을 금지합니다. RI `0.13`은 단일 3/4 Reference의 화면 외곽을 정면 너비와 측면 깊이로 동시에 확장하거나, 한쪽만 보이는 부위의 총개수를 대칭 해부로 보완하는 것을 금지합니다. RI `0.14`는 네 패널에 하나의 공유 체형 리그와 생성값을 적용하고, 패널별 역측정값과 패널 간 편차를 따로 판정합니다. RI `0.15`는 성인 기본 기준복의 상·하의 경계와 덮는 범위를 고정해 체형 판독을 방해하는 하이웨이스트 브리프와 쇼츠를 배제합니다. RI `0.16`은 기본 기준복을 다른 옷으로 바꾸는 제공자 호환 경로를 폐기합니다. RI `0.17`은 같은 유저 시나리오 입력을 최대 5회 시도합니다. RI `0.18`은 상의 앞판·아래단과 브리프 허리밴드·다리 파임·전후면 덮는 범위를 패널별로 판정합니다. RI `0.19`는 정확 입력이 5회 모두 제공자 제약으로 끝난 경우에만 한 단계 더 덮는 운동용 측정복을 허용하고, 완화 결과는 가려진 체형 경로를 미확정으로 남긴 Preview로 제한합니다. RI `0.20`은 Reference의 인물 영역과 후보 패널을 직접 비교해 얼굴·홍채·눈매·피부·헤어와 머리 실루엣 특징을 따로 판정하며, Reference 내부 충돌을 임의로 합치지 않습니다. RI `0.21`은 다른 판정보다 먼저 정면·3/4·측면·후면 전신 네 패널의 수, 순서, 실제 시점, 잘림 여부와 공통 배율을 판정합니다. RI `0.22`는 정확 기준복과 한 단계 완화복이 가슴·몸통·복부·골반·둔부·대퇴의 외곽을 누르거나 파고들거나 새 돌출을 만드는지 패널별로 판정합니다. 작성·검토·병합 상태, RI 연결과 준비 상태, 체형 가이드 산출물, RI 후보의 통과·실패 경로는 MPD 밖의 Run과 결과 기록에서 관리합니다. 범위만 있는 값은 RI 생성 시 중앙값을 사용하며, 불확실성을 이유로 체형을 평균에 가깝게 줄이지 않습니다.
