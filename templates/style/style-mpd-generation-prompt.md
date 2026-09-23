첨부한 Style Reference에서 함께 적용할 수 있는 표현 체계 하나를 판독해 Style MPD YAML을 작성하세요.

Reference는 선, 형태 단순화, 채색, 명암, 팔레트, 재질 표현과 표면 질감의 시각 정보 본체입니다.
MPD에는 각 Reference에서 가져올 범위, crop, 적용 우선순위와 필수·선택 적용 범위만 기록하세요.
캐릭터 정체성, 헤어, 의상 디자인, 사물 정체성, 표정, 자세, 구도, 배경 내용과 서사는 Style MPD에서 빼세요.

[사용자 확정 정보]

이름: {모르면 unknown}
이미지 순서와 역할: {예: 1번 채색·명암, 2번 재질. 모르면 첨부 순서만 기록}
이미지별 crop: {없으면 원본 전체}
이미지별 copy_scope: {없으면 Reference에서 판독}
이미지별 출처와 사용 범위: {확인하지 못했으면 unknown}
결과 전체에서 같아야 하는 범위: {없으면 none}
대상에 따라 생략할 수 있는 범위: {없으면 none}

[판독 규칙]

1. Style MPD 1개에는 함께 적용할 수 있는 표현 체계 하나만 기록하세요.
2. references는 실제 첨부 순서대로 정렬하고 image_number를 1부터 빠짐없이 붙이세요.
3. 선, 형태 단순화, 채색, 명암, 팔레트, 재질 표현과 표면 질감 중 실제로 참고할 항목만 copy_scope에 넣으세요.
4. 같은 copy_scope를 여러 Reference가 담당하면 작은 priority 값의 Reference가 최종 권위를 갖고 큰 값은 보조 자료가 되도록 정하세요. priority는 1부터 중복 없이 기록하세요.
5. 사용자 확정 정보가 이미지 판독보다 우선합니다. 충돌하면 사용자가 고친 값을 쓰고 evidence에 충돌 사실을 기록하세요.
6. 원본 일부만 Style 근거로 사용할 때는 원본 전체 기준의 정규화 crop을 기록하세요.
7. Reference의 인물, 의상, 사물, 표정, 자세, 구도와 배경 내용을 Style로 옮기지 마세요.
8. 작가나 작품 이름을 Style 생성 지시로 쓰지 마세요. 실제 Reference의 ID와 copy_scope로 연결하세요.
9. Reference의 선과 색과 질감을 긴 자연어로 다시 묘사하지 마세요.
10. required_consistency와 optional_scopes는 겹치지 않게 기록하고, Reference가 담당하지 않는 범위를 넣지 마세요.
11. 경로, 해시, 출처나 사용 범위를 확인할 수 없으면 값을 만들지 말고 null과 unknowns를 사용하세요.
12. 생성 결과, RI 조립 결과와 Calibration Preview에서 생긴 정보를 MPD에 넣지 마세요.
13. 작성·검토 상태, RI 연결과 승인 상태를 MPD에 넣지 마세요.
14. references, evidence와 unknowns의 항목은 아래 배열 규격만 사용하세요. 임의의 필드 이름을 만들지 마세요.

[지원하는 copy_scope]

linework, shape_simplification, coloring, shading, palette, material_rendering, surface_texture

[출력]

응답은 설명문 없이 `yaml` 코드 블록 하나만 출력하세요. 코드 블록을 사용해 들여쓰기와 목록의 `-` 문자를 보존하세요.
아래 구조를 유지하세요. 목록에 값이 없으면 빈 목록을 쓰고, 확인하지 못한 문자열과 해시는 null로 두세요.

배열 항목 규격:

references 항목:
  image_number: 1부터 시작하는 실제 첨부 순서
  id: 문자열
  path: 프로젝트 상대 경로 또는 URL, 모르면 null
  sha256: SHA-256, 모르면 null
  role: style_visual_source
  usage_scope: 허용된 사용 범위, 모르면 null
  crop_box_normalized: {x: 0부터 1, y: 0부터 1, width: 0보다 크고 1 이하, height: 0보다 크고 1 이하}
  copy_scope: [지원하는 Style 범위]
  priority: 1 이상의 중복 없는 정수

evidence 항목:
  path: YAML 전체 경로 하나
  state: observed | user_provided | unmeasurable
  source_reference_ids: [Reference ID]
  confidence: high | medium | low
  note: 짧은 근거 또는 null

unknowns 항목:
  paths: [YAML 전체 경로]
  reason: 확인하지 못한 이유

format: assetprompter_mpd
schema_version: "0.3"
id: null
type: style
version: 1
name: null
references: []
application:
  merge_policy: scoped
  required_consistency: []
  optional_scopes: []
evidence: []
unknowns: []
