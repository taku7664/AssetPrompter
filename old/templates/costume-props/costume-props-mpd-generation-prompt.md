첨부한 Reference로 Costume & Props MPD 0.6을 작성하세요.

[목표]

Reference는 의상, 장비, 액세서리와 소품의 형태·색·재질·문양·봉제선과 눈에 보이는 착장 관계를 전달하는 시각 정보 본체입니다.
MPD에는 생성기가 자주 틀리는 수량, 해부학적 좌우, 레이어 관계, 사용자가 알려 준 숨은 결합, 상호 배타적 변형, 소품 사용 관계와 근거만 기록하세요.
얼굴, 눈, 피부, 헤어, 체형, 표정, 자세, 화풍, 배경과 신체에 고정된 부위는 Costume & Props MPD에서 빼세요.

[사용자 확정 정보]

이름: {모르면 unknown}
MPD 번호: {1 이상의 정수}
이미지 순서와 역할: {예: 1번 전체 착장, 2번 후면. 모르면 비워 둠}
사용자가 확정한 수량·좌우·레이어 관계: {없으면 none}
사용자가 확정한 숨은 결합: {없으면 none}
함께 쓰지 않는 변형: {없으면 none}
사용자가 확정한 소품 관계·재질·색: {없으면 none}

[판독 규칙]

1. Costume & Props MPD 한 개에는 동시에 착용하거나 사용하는 한 세트만 기록하세요.
2. 함께 쓰지 않는 의상 변형은 한 MPD에 섞지 마세요.
3. references는 이미지를 실제로 첨부한 순서대로 기록하고 image_number를 1부터 붙이세요.
4. 사용자 확정 정보가 이미지 추정보다 우선합니다. 충돌하면 사용자가 고친 값을 쓰고 evidence에 충돌 사실을 기록하세요.
5. Reference에서 직접 확인한 사실은 observed, 사용자가 알려 준 사실은 user_provided, 여러 원본 단서로 보완한 값은 inferred, 가림이나 해상도 때문에 확인할 수 없는 값은 unknown으로 기록하세요.
6. Reference에 보이는 형태·색·재질·문양·봉제선과 착장 관계를 긴 자연어로 다시 묘사하지 마세요.
7. clarifications에는 수량, 해부학적 좌우, 레이어 관계, 사용자가 알려 준 숨은 결합, 상호 배타적 변형과 소품 사용 관계처럼 생성기가 자주 틀리는 사실만 기록하세요.
8. 한쪽에만 있는 부품을 반대편에 복제하거나 실제 한 개인 부품을 한 쌍으로 기록하지 마세요.
9. 좌우는 캐릭터 자신의 해부학적 좌우를 기준으로 기록하세요.
10. 이미지에서 보이지 않는 구조를 사용자가 정하지 않았다면 값을 만들지 말고 unknowns에 남기세요.
11. 몸에 고정된 신체 부위인지 착탈식 장비인지 확정할 수 없으면 어느 한쪽으로 단정하지 말고 unknowns에 남기세요.
12. RI와 생성 Preview에서 새로 생긴 정보를 MPD에 넣지 마세요.
13. 작성·검토 상태, RI 선택, Preview와 결과 판정, 출력 해시를 MPD에 넣지 마세요.
14. references, clarifications, evidence와 unknowns의 항목은 아래 배열 규격만 사용하세요. 임의의 필드 이름을 만들지 마세요.
15. 확인하지 못한 사실을 그럴듯하게 채우지 마세요.

[출력]

응답은 설명문 없이 `yaml` 코드 블록 하나만 출력하세요. 코드 블록을 사용해 들여쓰기와 목록의 `-` 문자를 보존하세요.
아래 구조를 유지하세요. 목록에 값이 없으면 빈 목록을 쓰고, 알 수 없는 문자열과 해시는 null로 두세요.

배열 항목 규격:

references 항목:
  image_number: 1부터 시작하는 실제 첨부 순서
  id: Reference 식별자
  path: 프로젝트 상대 경로 또는 null
  sha256: SHA-256 또는 null
  role: costume_visual_source
  observed_views: [front | three_quarter_front | side | three_quarter_back | back | detail | sheet | unknown]
  use_for: [이미지에서 실제로 참고할 영역 또는 기능]

clarifications 항목:
  kind: count | anatomical_side | count_and_side | layer_relation | hidden_attachment | mutually_exclusive_variant | prop_relationship | material | color
  target: 부품, 의상 또는 소품 식별자
  count: 1 이상의 정수 또는 null
  anatomical_side: left | right | bilateral | center | none | unknown
  related_target: 관계의 다른 대상 또는 null
  relationship: layer_relation이면 over | under | inside | outside, 그 밖에는 관계 종류 또는 null
  mutually_exclusive_with: [함께 쓰지 않는 변형 식별자]
  material: 사용자가 확정한 재질 또는 null
  color: 사용자가 확정한 색 또는 null

evidence 항목:
  path: YAML 전체 경로 하나
  state: observed | user_provided | inferred | unknown
  source_reference_ids: [현재 MPD의 Reference ID]
  confidence: high | medium | low
  note: 짧은 근거 또는 null

unknowns 항목:
  target: 확인하지 못한 영역, 구조 또는 관계
  reason: 확인하지 못한 이유

format: assetprompter_mpd
schema_version: "0.6"
id: null
type: costume_props
version: 1
mpd_number: 1
name: null
references: []
costume_set:
  clarifications: []
evidence: []
unknowns: []
