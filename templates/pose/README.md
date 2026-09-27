# Pose Template

## 작업 전

Pose MPD, Pose RI 또는 이 폴더의 Template과 Prompt 관련 작업을 처음 시작하는 작업자는 [MEMORY.md](MEMORY.md)를 먼저 읽어야 합니다. `MUST`

이 폴더에는 자세 하나와 그 자세가 놓일 화면 구도를 함께 기록하는 Pose MPD, 그리고 이를 중립 마네킹 한 장으로 조립하는 Pose RI 규격을 둡니다.

## 파일

- `pose-mpd-authoring-template.md`: Pose MPD 작성 규칙과 YAML 골격
- `pose-ri-generation-template.md`: 자세와 구도를 중립 마네킹 RI로 조립하고 검수하는 규칙
- `pose-mpd-generation-prompt.md`: 이미지 판독 모델에 파일 전체를 보내는 MPD 생성용 Prompt
- `pose-ri-generation-prompt.md`: 조립 도구나 작업 모델에 파일 전체를 보내는 RI 조립용 Prompt
- `pose-helper-workflow.json`: 공용 Helper에 Pose·Composition 마네킹 조립기를 연결하는 설정
- `assemble-pose-ri.mjs`: MPD 수치 골격을 내부 배치 기준으로 사용해 중립 마네킹 `RI.svg`를 조립하고 `RI.run.json`을 기록하는 Script
- `assemble-pose-ri.test.mjs`: 공용 Helper가 실제 Pose MPD에서 RI까지 만드는 회귀 Test
- `validate-pose-mpd.mjs`: Authoring Template의 표시된 YAML 규격과 Pose 관계를 검사하고 0.2 MPD를 마이그레이션하는 Script
- `validate-pose-mpd.test.mjs`: 좌표계, Reference 순서, 관절 연결, 앞뒤 순환과 0.2 마이그레이션 회귀 Test
- `compile-pose-ri-input.mjs`: 검증된 전체 MPD에서 RI 조립에 필요한 `MPD.ri.yml`을 만드는 Compiler
- `compile-pose-ri-input.test.mjs`: Reference 순서, 가려진 관절 제거와 Preview 상태를 검사하는 회귀 Test
- `MEMORY.md`: 작업자가 먼저 읽는 사용 절차와 반복 규칙

## MPD 검사와 마이그레이션

공용 `../mpd-ri-helper.bat`에 `pose-mpd-authoring-template.md`를 끌어다 놓습니다. Helper는 MPD 원문을 `temp/helper/pose/MPD.source.yml`에 보존하고, 현재 규격으로 검사한 `MPD.yml`과 RI 조립용 `MPD.ri.yml`을 만듭니다. 이어서 원본 Reference의 해시와 크기를 확인하고, 화면 구도 안에 중립 마네킹을 배치한 `RI.svg`를 조립합니다. 원본·결과 해시, 화면 좌표, 역측정 오차와 승인 상태는 `RI.run.json`에 기록합니다.

자동 검증에서는 실제 MPD를 함께 지정해야 RI까지 조립합니다.

```powershell
node templates/mpd-ri-helper.mjs --verify templates/pose/pose-mpd-authoring-template.md --mpd <Pose-MPD.yml> --output <출력-폴더>
```

Authoring Template만 검사하면 실제 Reference가 없으므로 MPD와 RI 입력까지만 확인합니다.

Validator는 원본을 덮어쓰지 않습니다. 0.2와 0.3 MPD의 고정 관절 객체와 선형 `z_order`, 손발 방향, 접지 필드를 0.4 목록 구조로 옮기고 기본 구도를 추가합니다. 옮긴 기본 구도는 `unknowns`에 남겨 작업자가 확인하게 합니다. 운영 상태와 자유문장 제약은 결과에서 제거하고 보고서에 원래 값을 남깁니다.

첫 실행에서는 고정 버전 `js-yaml@5.4.2`를 받기 위해 인터넷 연결이 필요할 수 있습니다. 검사는 YAML 구조와 수치 관계만 확인하며 Reference와 자세의 시각적 일치는 확인하지 않습니다.

## 현재 범위

Pose MPD 1개는 한 사람의 한 순간과 그 자세가 놓일 한 화면 구도를 설명합니다. Pose는 관절 배치, 무게 중심, 접지와 하중, 앞뒤 관계, 손발과 움직이는 부위의 방향, 화면 배치와 여백, 지평선과 기준점에 권위를 가집니다.

관절 좌표는 Reference crop에서 정의한 `pose_frame` 기준입니다. `composition` 블록은 이 frame을 최종 화면의 `pose_subject_id` 경계에 배치합니다. Character는 신체 구조와 체형을, Costume & Props는 의상과 소품을 담당합니다.

Pose RI는 수치 골격을 내부 배치 기준으로만 사용해 중립 회색 마네킹을 결정론적으로 조립합니다. 최종 RI에는 원본 이미지, 관절점, 뼈대 선과 좌우 범례를 표시하지 않습니다.

현재 기준 버전은 Pose MPD `0.4`, Pose·Composition Mannequin RI `0.5`입니다.
