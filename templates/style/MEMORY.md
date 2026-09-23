# Style Template 작업 규칙

## 적용

- 작업자는 Style MPD, Style RI, 이 폴더의 Template 또는 Prompt 관련 작업을 처음 시작할 때 이 파일을 먼저 읽습니다. `MUST`
- 이 파일은 작업자용 규칙과 사용 절차를 보관합니다. 이미지 판독 모델이나 RI 조립 모델에 그대로 보내지 않습니다. `MUST`

## 실행용 Prompt와 설명 문서 분리

- `style-mpd-generation-prompt.md`와 `style-ri-generation-prompt.md`에는 해당 작업에 실제로 보낼 문장만 둡니다. `MUST`
- 사용법, 결과 판정, 재시도 절차, 링크, 버전 설명과 작업자용 주석은 상세 Template이나 이 파일에 둡니다. `MUST`
- MPD Prompt의 YAML 골격은 Authoring Template의 `assetprompter-schema-root` 구조와 같아야 합니다. `MUST`
- RI Prompt에는 `{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}`를 정확히 한 번 둡니다. `MUST`

## 권위 경계

- Style은 선, 형태 단순화, 채색, 명암, 팔레트, 재질 표현과 표면 질감만 담당합니다.
- Character의 정체성과 체형, Expression의 표정, Costume & Props의 디자인, Pose의 자세, Composition의 화면 배치와 Reference의 장면 내용을 가져오지 않습니다. `MUST`
- 작가명과 작품명은 출처 기록에 사용할 수 있지만 생성 지시를 대신하지 않습니다. 실제 Reference를 첨부해야 합니다. `MUST`
- Reference가 전달하는 시각 정보를 자연어로 길게 복제하지 않습니다. `MUST`

## Reference와 적용 범위

- Reference는 MPD의 `image_number` 순서대로 첨부합니다. `MUST`
- `crop_box_normalized`는 원본 이미지 전체 좌표입니다.
- 같은 Style 범위를 여러 Reference가 맡으면 작은 `priority` 값의 Reference가 최종 권위를 갖고 큰 값은 보조 자료가 됩니다. priority는 중복할 수 없습니다. `MUST`
- `required_consistency`와 `optional_scopes`는 겹치면 안 되며, Reference가 담당하지 않는 범위를 가리키면 안 됩니다. `MUST`
- 출처와 사용 범위를 확인하지 못했으면 값을 만들지 않고 `unknowns`에 남깁니다. `MUST`

## Validator와 Compiler

- 현재 Style MPD 필드 규격은 Authoring Template의 `assetprompter-schema-root`와 `assetprompter-schema-path` 블록이 정합니다. `MUST`
- 필드를 추가하거나 제거할 때는 Template, 실행 Prompt와 회귀 Test를 함께 고칩니다. `MUST`
- Validator는 원본 MPD를 덮어쓰지 않습니다. 제거한 필드는 보고서에 원래 값과 경로를 남깁니다. `MUST`
- 더 높은 Schema 버전을 현재 버전으로 낮추면 안 됩니다. `MUST`
- RI Compiler는 Reference를 `image_number` 순서로 정렬하고 조립에 필요하지 않은 근거와 미확정 상세를 제거합니다. `MUST`
- `unknowns`가 남아 있으면 RI 조립 입력에 `output_status: preview_only`를 기록합니다. `MUST`
- Validator 통과는 형식, crop과 범위 관계만 확인합니다. Reference의 시각적 적합성이나 권리 상태를 확인한 것으로 취급하면 안 됩니다. `MUST`

## RI 조립과 판정

- Style RI는 원본 또는 명시한 crop을 결정론적으로 조립합니다. 원본을 다시 생성하거나 보정하지 않습니다. `MUST`
- Reference가 한 장이고 crop이 원본 전체면 원본 자체를 RI로 채택할 수 있습니다.
- 여러 Reference를 조립할 때는 첨부 순서와 종횡비를 유지합니다. 이미지 위에 캡션을 넣지 않고 외부 입력 기록으로 셀과 범위를 연결합니다. `MUST`
- 생성 Calibration은 Style RI가 아니라 선택적 Preview입니다. `MUST`
- Preview는 원본 RI와 나란히 비교하고, 가장 큰 차이부터 기록합니다. `MUST`
- 자동 Style 유사도 평가가 없으면 정량 일치도를 확인했다고 보고하지 않습니다. `MUST`
- Preview의 실패나 새 표현을 MPD 또는 RI로 가져오지 않습니다. `MUST`
- 조립 결과, 출력 해시, Preview 판독과 승인 상태는 MPD 밖의 Run 기록에 둡니다. `MUST`
