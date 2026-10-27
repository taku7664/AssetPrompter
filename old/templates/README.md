# MPD와 RI Template

이 폴더에는 AssetPrompter가 다루는 다섯 종류의 활성 MPD와 RI 작성 규격이 있습니다. Composition 0.1은 Pose 0.4에 합쳤으며 별도 유형으로 사용하지 않습니다.

## 공용 MPD·RI Helper

`mpd-ri-helper.bat`를 실행하세요. Helper가 `templates` 바로 아래 폴더를 확인하고, 유효한 `*-mpd-authoring-template.md`가 있는 유형을 번호로 나열합니다. 사용할 번호를 입력하면 됩니다. 폴더 이름이나 유형 목록을 코드에 고정하지 않으며, Template 안의 MPD YAML에서 `format`, `type`, `schema_version`을 읽어 목록을 만듭니다. 선택한 유형 폴더에서 생성 Prompt, Validator와 RI Compiler를 찾습니다. 작업 중간물은 저장소의 `temp/helper/<type-slug>/`에 저장합니다.

Prompt 방식에서는 생성된 RI 이미지 자체를 클립보드에 복사한 뒤 `Y`를 누르세요. Helper가 `RI.candidate-001.png`부터 번호를 붙여 저장하므로 기존 후보를 덮어쓰지 않습니다. 이미지 대신 Prompt나 이미지 주소만 복사하면 저장하지 않고 같은 단계에서 다시 안내합니다. 실제로 사용한 Prompt도 `RI.prompt.txt`에 저장합니다. 마지막 확인에서 `Y`로 완료하면 작업 폴더를 탐색기로 엽니다.

생성 단계의 `[Y/N/R]`에서 `R`을 누르면 해당 Prompt를 다시 복사하거나 이전 생성 단계로 돌아갑니다. 마지막 결과 확인에서 `R`을 누르면 같은 Template으로 전체 과정을 처음부터 다시 시작합니다.

Helper는 선택한 Template의 유형 폴더에서 MPD 작성 Prompt, Validator와 Compiler를 찾습니다. RI 실행 경로가 Prompt 방식이면 RI 실행 Prompt를 사용합니다. 원본 조립 방식이면 유형 폴더의 `*-helper-workflow.json`에서 `source_assembly`를 읽습니다. 설정에 `ri_assembler`가 있으면 Helper가 조립기를 실행하고, 없으면 RI Assembly Template을 안내합니다. 필요한 파일이 빠졌으면 그 파일명을 보여 주고 중단합니다.

Helper는 Character, Pose, Costume & Props의 RI 실행 Prompt를 준비해 외부 이미지 생성 모델에 전달합니다. Pose Prompt는 자세와 화면 구도를 입체 디스플레이 마네킹 한 장으로 생성하도록 지시합니다. Costume Prompt는 3×2 의상 디테일 시트를 생성하도록 지시합니다. Style의 RI 실행 Prompt는 원본 픽셀을 보존하는 조립 도구나 작업자에게 전달합니다. `type`의 밑줄을 하이픈으로 바꾼 이름을 파일 접두어로 사용하며, 예를 들어 `costume_props`는 `costume-props`가 됩니다. 같은 유형 폴더에서 다음 파일을 찾습니다.

- `<type>-mpd-generation-prompt.md`
- `validate-<type>-mpd.mjs`
- `compile-<type>-ri-input.mjs`
- Prompt 경로: `<type>-ri-generation-prompt.md`
- 원본 조립 경로: `<type>-helper-workflow.json`과 `<type>-ri-generation-template.md`
- 자동 조립 경로: 원본 조립 설정의 `ri_assembler`가 가리키는 `assemble-<type>-ri.mjs`

Prompt 경로의 RI 실행 Prompt에는 `{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}`를 정확히 한 번 둡니다. 원본 조립 경로에는 RI 실행 Prompt를 요구하지 않습니다.

원본 조립 경로에서는 이미지가 충분히 읽히는지 작업자가 확인합니다. Pose와 Costume & Props는 Prompt 경로이므로 실제 MPD를 넣으면 `RI.prompt.txt`까지 만들고, 이미지 생성과 시각 검수는 작업자가 이어서 수행합니다. Costume & Props에는 crop 계획 입력이 필요하지 않습니다. 조립기가 없는 유형에서는 파일 연결과 MPD 형식, RI 조립 입력만 검사합니다.

| 유형 | RI 실행 경로 |
| --- | --- |
| Character | 생성형 보완 뒤 수치 가이드와 조립 |
| Pose | Helper가 입체 디스플레이 마네킹 생성 Prompt를 컴파일 |
| Style | 원본 또는 crop을 다시 그리지 않고 조립 |
| Expression | 원본 채택 또는 얼굴 crop, 현재 Helper 미연결 |
| Costume & Props | Helper가 3×2 디테일 시트 생성 Prompt를 컴파일 |

### AI 자동 검증

AI나 자동화 작업자는 클립보드와 대화형 입력을 거치지 않고 전체 조립 흐름을 실행할 수 있습니다.

```powershell
node templates/mpd-ri-helper.mjs --verify templates/TYPE/TYPE-mpd-authoring-template.md --mpd MPD.yml --output temp/verify/TYPE
```

`--mpd`를 생략하면 Authoring Template의 MPD YAML 골격으로 연결 상태를 시험합니다. 실제 생성 결과를 검사할 때는 `--mpd`를 반드시 지정하세요. `--output`을 생략하면 `temp/verify/<type-slug>/`에 아래 파일을 만듭니다.

- `MPD.source.yml`: 검사에 넣은 원문
- `MPD.yml`: 현재 Template 규격을 통과한 전체 MPD. 지원하는 이전 버전은 유형별 Validator가 변환
- `MPD.report.json`: 검사 결과와 해당 유형에서 수행한 필드 변환 기록
- `MPD.ri.yml`: RI 실행에 필요한 값만 남긴 입력
- `RI.prompt.txt`: Prompt 경로에서 만드는 최종 Prompt. Pose와 Costume & Props에서는 이 파일을 생성 모델에 전달
- `RI.svg`: 조립기가 연결된 원본 조립 경로에서 만드는 RI
- `RI.run.json`: 조립 입력, 원본·결과 해시, crop 또는 좌표 기록과 승인 상태
- `verification-report.json`: 단계별 통과 여부와 실패 단계

종료 코드 `0`과 `verification-report.json`의 `status: "pass"`는 Template 탐색, MPD 검사와 RI 입력 준비가 성공했다는 뜻입니다. Prompt 경로는 Prompt 조립까지 검사합니다. 조립기가 연결된 유형은 `ri_assembled: true`일 때만 RI 조립까지 성공한 것입니다. 이미지의 시각적 정확성은 자동 검사하지 않으며 `visual_result_checked: false`로 남깁니다. Costume & Props의 Template 골격 시험은 비어 있는 Reference를 허용하지만, `--mpd`로 실제 파일을 검사할 때는 원본 Reference가 한 장 이상 있어야 합니다.

| 종류 | MPD 한 개가 설명하는 대상 | RI 형태 | 현재 버전 |
| --- | --- | --- | --- |
| [Character](character/README.md) | 한 캐릭터의 시각 정체성과 체형 | 4면도와 선택 체형 가이드 | MPD 0.10 / RI 0.22 |
| [Expression](expression/README.md) | 표정 Reference 한 장 | 원본 또는 얼굴 crop 한 장 | MPD 0.2 / RI 0.3 |
| [Costume & Props](costume-props/README.md) | 의상과 소품 한 세트 | 3×2 디테일 시트 후보 | MPD 0.6 / RI 1.1 |
| [Pose](pose/README.md) | 한 자세와 한 화면 구도 | 입체 디스플레이 마네킹 | MPD 0.4 / RI 0.7 |
| [Style](style/README.md) | 일관된 표현 규칙 하나 | 원본 Style Reference 묶음 | MPD 0.3 / RI 0.4 |

폐기된 Composition 0.1 문서는 [폐기 안내](composition/README.md)에서 확인할 수 있습니다.

## 공통 원칙

- Reference와 RI는 형태와 색과 질감 같은 시각 정보의 본체입니다.
- MPD는 이미지 연결 관계와 적용 범위, 개수와 좌우, 좌표와 비율처럼 합성기가 따로 알아야 할 값만 기록합니다.
- 이미지를 자연어로 길게 다시 묘사하지 않습니다.
- MPD는 사용자가 지정한 정보와 Reference에서 판독한 정보만 확정값으로 기록합니다.
- 보이지 않거나 확인할 수 없는 정보는 `null` 또는 `unknowns`로 남깁니다.
- 사용자가 적지 않은 값이 산출에 꼭 필요하면 추정값임을 밝히고 별도 확인 대상으로 둡니다.
- 각 MPD의 권위 범위는 해당 Template이 정합니다. Character 0.10은 같은 고정 범위를 MPD마다 반복하지 않습니다. 아직 개편하지 않은 다른 Template에는 `authority_scope`가 남아 있습니다.
- RI는 해당 MPD를 사람이 빠르게 판독하기 위한 기준 이미지입니다.
- 프로그램은 MPD와 채택한 RI의 연결을 별도 자산 기록으로 관리합니다. Character 0.10, Costume & Props 0.6, Pose 0.4와 Style 0.3 MPD에는 후속 산출물 ID를 넣지 않습니다. Expression은 아직 이 구조로 개편하지 않았습니다.
- 검수와 승인을 거치지 않은 생성형 후보와 보조 Preview는 RI가 아닙니다.
- 생성형 AI가 MPD를 반복해서 지키지 못해도 MPD를 결과물에 맞춰 고치지 않습니다. 해당 Run을 실패로 기록합니다.

## 합성 우선순위

여러 MPD를 함께 쓸 때 각 항목은 담당 MPD에서만 가져옵니다.

| 항목 | 권위가 있는 MPD |
| --- | --- |
| 신체, 얼굴, 머리 | Character |
| 표정 | Expression |
| 의상, 장비, 액세서리, 소품 | Costume & Props |
| 관절 배치, 체중, 접지, 화면 배치, 여백, 지평선 | Pose |
| 선, 채색, 명암, 재질 표현 | Style |

담당 MPD가 없으면 다른 MPD나 Reference에서 그 항목을 임의로 끌어오지 않습니다.
