# Pose Template 작업 규칙

## 적용

- 작업자는 Pose MPD, Pose RI, 이 폴더의 Template 또는 Prompt 관련 작업을 처음 시작할 때 이 파일을 먼저 읽습니다. `MUST`
- 이 파일은 작업자용 규칙과 사용 절차를 보관합니다. 이미지 판독 모델이나 RI 생성 모델에 그대로 보내지 않습니다. `MUST`

## 실행용 Prompt와 설명 문서 분리

- `pose-mpd-generation-prompt.md`와 `pose-ri-generation-prompt.md`에는 해당 작업에 실제로 보낼 문장만 둡니다. `MUST`
- 사용법, 결과 판정, 재시도 절차, 링크, 버전 설명과 작업자용 주석은 상세 Template이나 이 파일에 둡니다. `MUST`
- MPD Prompt의 YAML 골격은 Authoring Template의 `assetprompter-schema-root` 구조와 같아야 합니다. `MUST`
- RI Prompt에는 `{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}`를 정확히 한 번 둡니다. `MUST`

## Reference와 좌표

- Reference는 MPD의 `image_number` 순서대로 첨부합니다. `MUST`
- `pose.frame.crop_box_normalized`만 원본 Reference 전체 좌표를 사용합니다.
- 나머지 Pose 좌표는 crop으로 정한 `pose_frame` 좌표를 사용합니다. 최종 출력 화면 좌표를 섞지 않습니다. `MUST`
- `composition` 블록의 캔버스, 피사체 경계, 중심점, 지평선과 기준점만 최종 화면 좌표를 사용합니다. `MUST`
- `composition.pose_subject_id`가 가리키는 피사체 경계 안에 `pose_frame` 전체를 배치합니다. `MUST`
- 화면의 왼쪽과 해부학적 왼쪽을 바꾸지 않습니다. `MUST`
- 가려졌거나 화면 밖에 있는 관절에 좌표를 추정해서 넣지 않습니다. `MUST`

## 권위 경계

- Pose는 관절 배치, 무게 중심, 접지와 하중, 앞뒤 관계와 방향, 최종 화면 배치와 여백을 담당합니다.
- Character의 신체 구조와 체형, Expression의 표정, Costume & Props의 의상과 소품, Style의 표현 방식을 가져오지 않습니다. `MUST`
- 날개, 꼬리와 추가 팔의 존재와 개수와 부착 위치는 Character가 정합니다. Pose는 그 부위의 현재 관절점과 방향만 기록합니다. `MUST`
- 같은 사실을 자유문장과 구조화 필드에 중복해서 기록하지 않습니다. `MUST`

## Validator와 Compiler

- 현재 Pose MPD 필드 규격은 Authoring Template의 `assetprompter-schema-root`와 `assetprompter-schema-path` 블록이 정합니다. `MUST`
- 필드를 추가하거나 제거할 때는 Template과 실행 Prompt와 회귀 Test를 함께 고칩니다. `MUST`
- Validator는 원본 MPD를 덮어쓰지 않습니다. 제거한 필드는 보고서에 원래 값과 경로를 남깁니다. `MUST`
- 더 높은 Schema 버전을 현재 버전으로 낮추면 안 됩니다. `MUST`
- RI Compiler는 가려졌거나 좌표가 없는 관절과 그 관절에 의존하는 연결선을 실행 입력에서 뺍니다. `MUST`
- `unknowns`가 남아 있으면 RI 실행 입력에 `output_status: preview_only`를 기록합니다. `MUST`
- Validator 통과는 형식과 수치 관계만 확인합니다. Reference와의 시각적 일치를 확인한 것으로 취급하면 안 됩니다. `MUST`

## RI 생성과 판정

- Pose RI는 수치 골격을 내부 자세 리그로 사용해 입체 디스플레이 마네킹을 생성합니다. 원본 인물의 외형을 다시 생성하면 안 됩니다. `MUST`
- Pose RI 생성 Prompt는 공용 Helper가 `pose-ri-generation-prompt.md`와 `MPD.ri.yml`을 합쳐 만들어야 합니다. Helper 밖에서 다른 Prompt로 대신하면 안 됩니다. `MUST`
- Helper가 만든 Prompt와 Pose Reference를 이미지 생성 모델에 전달해 래스터 RI 후보를 만들어야 합니다. `MUST`
- 생성 모델에는 원본 자세 실루엣과 `pose.view`의 카메라 방향·높이·투영을 마네킹 외형보다 먼저 적용하도록 지시합니다. 표면을 자연스럽게 만들기 위해 고각과 원근 단축을 완화하면 안 됩니다. `MUST`
- 평면 SVG, 굵은 골격선, 캡슐 팔다리, 구형 관절, 타원형 손발과 사각 판 몸통은 마네킹 RI가 아닙니다. `MUST`
- 마네킹은 머리부터 손발까지 이어진 인체 부피, 자연스러운 몸통 곡면, 실제 손발 형태와 매끈한 흰색·옅은 회색 수지 재질을 가져야 합니다. `MUST`
- 최종 RI에는 원본 Reference, 관절점, 뼈대 선과 좌우 범례를 표시하면 안 됩니다. `MUST`
- 원본 Reference와 생성 결과를 나란히 놓고 머리축, 어깨선, 팔꿈치·손목, 골반, 무릎·발목과 손발 방향을 비교합니다. `MUST`
- 좌우, 앞뒤와 접지 관계를 원본과 MPD에 나란히 대조합니다. `MUST`
- Preview의 실패를 MPD나 RI로 가져오지 않습니다. `MUST`
- 생성 결과, 해시, 관절별 비교와 승인 상태는 MPD 밖의 Run 기록에 둡니다. `MUST`
