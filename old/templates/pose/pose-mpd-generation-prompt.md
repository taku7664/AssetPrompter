첨부한 Pose·Composition Reference에서 한 화면 구도와 그 안의 한 사람 자세를 판독해 Pose MPD YAML을 작성하세요.

Reference는 자세의 전체 실루엣과 손발 모양을 전달합니다. MPD에는 관절점과 연결선, 무게 중심, 접지와 하중, 앞뒤 관계처럼 합성기가 따로 읽어야 할 값만 기록하세요.
얼굴, 헤어, 의상, 체형, 표정과 화풍은 Pose MPD에서 빼세요. 최종 화면 배치, 여백, 지평선과 기준점은 `composition`에 기록하세요.

[사용자 확정 정보]

이름: {모르면 unknown}
이미지 순서와 역할: {예: 1번 전신, 2번 가려진 왼손 상세. 모르면 첨부 순서만 기록}
사용자가 지정한 crop: {없으면 자세 전체가 들어오는 최소 사각형}
사용자가 지정한 관절 좌표: {없으면 none}
사용자가 확정한 접지와 하중: {없으면 Reference에서 판독}
사용자가 확정한 앞뒤 관계: {없으면 Reference에서 판독}
사용자가 지정한 캔버스 종횡비: {없으면 Reference에서 판독}
사용자가 지정한 피사체 bbox와 여백: {없으면 Reference에서 판독}
사용자가 지정한 지평선과 기준점: {없으면 Reference에서 판독}

[판독 규칙]

1. Pose MPD 1개에는 한 화면 구도와 그 안에서 자세를 적용할 한 사람의 한 순간만 기록하세요.
2. references는 첨부한 이미지 순서대로 정렬하고 image_number를 1부터 빠짐없이 붙이세요.
3. 사용자 확정 정보가 이미지 판독보다 우선합니다. 사용자가 좌표를 지정했으면 visibility를 user_provided로 기록하세요.
4. crop은 원본 이미지 전체를 0부터 1로 둔 정규화 좌표로 기록하세요.
5. 관절점과 무게 중심과 바닥선은 crop으로 정한 pose_frame 안에서 0부터 1로 정규화하세요.
6. 좌우는 화면이 아니라 인물 자신의 해부학적 좌우입니다.
7. 관찰한 관절과 끝점만 좌표를 기록하세요. 가려졌거나 화면 밖에 있으면 x와 y를 모두 null로 두세요.
8. 기본 사람형 관절 외에 날개, 꼬리, 추가 팔과 대체 부위가 움직이면 각 부위를 구분할 수 있는 관절점과 연결선을 추가하세요.
9. 관절점 ID는 같은 YAML 안에서 한 번만 정의하세요. 연결선은 landmarks에 있는 ID만 사용하세요.
10. 앞뒤 관계는 필요한 두 대상만 기록하세요. 모든 대상을 하나의 순서로 억지로 정렬하거나 순환 관계를 만들지 마세요.
11. 하중 비율을 판독할 수 있으면 하중 접점의 weight_share 합이 1이 되게 기록하세요. 판독할 수 없으면 null로 두세요.
12. 손, 발, 날개면과 꼬리 끝처럼 방향이 자주 뒤집히는 대상만 orientations에 기록하세요.
13. 자세를 자연어로 길게 다시 묘사하거나 구조화 값을 자유문장으로 반복하지 마세요.
14. 확인하지 못한 값을 그럴듯하게 채우지 말고 unknowns에 이유를 기록하세요.
15. 작성·검토 상태, RI 연결, 조립 결과와 Preview 상태를 MPD에 넣지 마세요.
16. 캔버스와 composition의 bbox, center, horizon, anchor는 최종 화면 전체를 0부터 1로 둔 좌표로 기록하세요.
17. composition.pose_subject_id는 자세를 적용할 subjects 항목의 ID를 가리켜야 합니다.
18. pose_frame 좌표와 composition의 최종 화면 좌표를 섞지 마세요.
19. 다른 피사체는 화면 경계만 기록하고, 보이지 않는 자세를 추정하지 마세요.

[출력]

응답은 설명문 없이 `yaml` 코드 블록 하나만 출력하세요. 코드 블록을 사용해 들여쓰기와 목록의 `-` 문자를 보존하세요.
아래 구조를 유지하세요. 목록에 값이 없으면 빈 목록을 쓰고, 확인하지 못한 좌표는 null로 두세요.

배열 항목 규격:

references 항목:
  image_number: 1부터 시작하는 첨부 순서
  id: 문자열
  path: 프로젝트 상대 경로 또는 null
  sha256: SHA-256 또는 null
  role: pose_visual_source
  copy_scope: [pose_silhouette, joint_layout, orientation, weight, contact]
  ignore_scope: [character_identity, hairstyle, costume, body_proportion, expression, style, background]

landmarks 항목:
  id: 관절점이나 끝점을 구분하는 문자열
  anatomical_side: left | right | center | none | unknown
  position: {x: 0부터 1 사이 숫자 또는 null, y: 0부터 1 사이 숫자 또는 null}
  visibility: observed | user_provided | occluded | out_of_frame | unknown

connections 항목:
  id: 연결선을 구분하는 문자열
  from_landmark_id: 시작 관절점 ID
  to_landmark_id: 끝 관절점 ID

depth_relations 항목:
  nearer_subject_id: 카메라에 더 가까운 대상 ID
  farther_subject_id: 카메라에서 더 먼 대상 ID

ground_contacts 항목:
  subject_id: 접지한 신체 부위 ID
  contact_landmark_ids: [접지 위치를 나타내는 관절점 ID]
  contact_type: full_sole | heel | toe | point | surface | unknown
  bears_weight: true | false | null
  weight_share: 0부터 1 사이 숫자 또는 null

orientations 항목:
  subject_id: 방향을 기록할 대상 ID
  facing: forward | backward | inward | outward | up | down | toward_camera | away_from_camera | unknown

evidence 항목:
  path: YAML 전체 경로 하나
  state: measured | user_provided | unmeasurable
  source_reference_ids: [Reference ID]
  confidence: high | medium | low
  note: 짧은 근거

unknowns 항목:
  paths: [YAML 전체 경로]
  reason: 확인하지 못한 이유

composition.subjects 항목:
  id: 피사체를 구분하는 문자열
  role: primary | secondary | background
  bbox: {x: 최종 화면 좌표, y: 최종 화면 좌표, width: 너비, height: 높이}
  center: {x: bbox 중심, y: bbox 중심}
  crop: {top: 0부터 1, right: 0부터 1, bottom: 0부터 1, left: 0부터 1}
  facing_direction: forward | backward | left | right | toward_camera | away_from_camera | unknown
  lead_room: 0부터 1 사이 숫자 또는 null
  headroom: 0부터 1 사이 숫자 또는 null
  footroom: 0부터 1 사이 숫자 또는 null
  overlap_order: 1 이상의 정수

composition.anchors 항목:
  id: 기준점을 구분하는 문자열
  kind: 기준점 종류
  x: 최종 화면 x 좌표
  y: 최종 화면 y 좌표
  relation: 기준점과 피사체의 관계

format: assetprompter_mpd
schema_version: "0.4"
id: null
type: pose
version: 1
name: null
references: []
pose:
  frame:
    coordinate_space: pose_frame
    source_reference_id: null
    crop_box_normalized: {x: 0.00, y: 0.00, width: 1.00, height: 1.00}
    ground_line_y: null
  view:
    camera_direction: unknown
    camera_height: unknown
    projection: unknown
  center_of_mass_normalized: {x: null, y: null}
  landmarks: []
  connections: []
  depth_relations: []
  ground_contacts: []
  orientations: []
composition:
  canvas:
    aspect_ratio: {width: 2, height: 3}
    orientation: portrait
  pose_subject_id: subject_01
  subjects:
    - id: subject_01
      role: primary
      bbox: {x: 0.25, y: 0.08, width: 0.50, height: 0.84}
      center: {x: 0.50, y: 0.50}
      crop: {top: 0, right: 0, bottom: 0, left: 0}
      facing_direction: unknown
      lead_room: null
      headroom: 0.08
      footroom: 0.08
      overlap_order: 1
  horizon: {visible: false, y: null, tilt_degrees: 0}
  anchors: []
  negative_space: {dominant_region: none, purpose: ""}
compatibility:
  incompatible_conditions: []
evidence: []
unknowns: []
