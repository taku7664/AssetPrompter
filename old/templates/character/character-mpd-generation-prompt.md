첨부한 Reference로 Character MPD 0.10을 작성하세요.

[목표]

Reference는 얼굴, 눈, 피부, 헤어, 확인 가능한 신체 실루엣과 캐릭터 고유 신체 부위의 시각 정보 본체입니다.
MPD에는 생성과 판정에 필요한 수치, 범위, 관계, 부위 개수, 좌우, 부착 위치와 근거만 기록하세요.
의상, 무기, 장신구, 착탈식 장비, 표정, 포즈, 배경과 조명은 Character MPD에서 빼세요.

[사용자 확정 정보]

이름: {모르면 unknown}
연령 분류: {adult | minor | unknown}
이미지 순서와 역할: {예: 1번 정면, 2번 측면. 모르면 비워 둠}
사용자가 확정한 신체 특징: {없으면 none}
사용자가 확정한 수치나 범위: {없으면 none}
무시할 의상·장비·장신구: {없으면 이미지에서 판독}

[판독 규칙]

1. 사용자 확정 정보가 이미지 추정보다 우선합니다. 충돌하면 사용자가 고친 값을 쓰고 evidence에 충돌 사실을 기록하세요.
2. 직접 보이는 값은 measured, 사용자가 수치 자체를 지정한 값은 user_provided, 여러 단서로 보완한 값은 inferred, 가림이나 원근 때문에 잴 수 없는 값은 unmeasurable로 구분하세요.
3. 정확한 값 하나를 확정할 수 있으면 target만 쓰세요. 범위만 확정할 수 있으면 min과 max만 쓰세요. 근거가 없으면 셋 다 null로 두고 unknowns에 이유를 쓰세요.
4. 큰 편, 작은 편, 잘록한 편, 굴곡이 큼 같은 표현을 생성 조건으로 쓰지 마세요. 머리 너비와 전체 키를 기준으로 수치나 범위로 바꾸세요.
5. 정면 너비만 보고 가슴이나 엉덩이의 입체 부피를 확정하지 마세요. 측면 돌출량이 보이지 않으면 깊이 값은 null로 두세요.
6. 머리카락, 옷, 갑옷과 원근을 신체 외곽선으로 재지 마세요. 신체선을 분리할 수 없으면 값을 만들지 마세요.
7. declared_age_group은 사용자 확정 정보만 기록하세요. 외형으로 나이를 추정하거나 연령 분류에 맞춰 체형을 바꾸지 마세요.
8. 날개, 꼬리, 뿔, 추가 팔과 같은 추가 부위, 의수와 의족 같은 대체 부위는 distinct_parts에 정확한 개수, 해부학적 좌우, 연결 방식, 부착 위치와 대체 대상을 기록하세요.
9. 신체 부위인지 착탈식 장비인지 확정할 수 없으면 distinct_parts에 넣지 말고 unknowns에 남기세요.
10. 추가·대체 신체 부위의 개수와 부착 관계는 distinct_parts에 한 번만 기록하세요.
11. Reference에서 평균 체형과 크게 다른 부위가 정체성에 중요하면 그 수치 경로를 generation_priorities.extreme_regions에 넣으세요.
12. 극단 부위를 맞출 때 함께 바꾸면 안 되는 어깨, 흉곽, 허리, 골반과 팔다리 경로는 generation_priorities.compensation_locks에 넣으세요.
13. 체형 가이드를 만들거나 사용하지 마세요. 체형 가이드 산출물은 MPD에 기록하지 마세요.
14. Reference에 보이는 얼굴과 헤어를 긴 자연어로 재서술하지 마세요. references와 부위별 visual_source_ids로 연결하세요.
15. 확인하지 못한 사실을 그럴듯하게 채우지 마세요.
16. 불확실하다는 이유로 측정 범위를 평균 체형 쪽으로 줄이지 마세요. Reference와 가장 가까운 판독값을 중심으로 실제 측정 오차만 범위에 포함하세요.
17. 사용자가 몸에 붙는 옷을 입은 Reference의 외곽을 체형 목표로 명시했을 때만 `contour_basis: user_target`으로 기록하세요. Reference만 보고 사용자의 선택을 대신 확정하지 마세요.
18. `contour_basis: user_target`은 보이는 외곽선의 목표 권한만 바꿉니다. 3/4 화면 폭을 정면 너비로 바꾸거나 3/4 외곽에서 측면 깊이와 보이지 않는 후면 돌출량을 만들지 마세요.
19. `generation_priorities.extreme_regions`와 `generation_priorities.compensation_locks`에는 실제 target 또는 min·max가 있는 경로만 넣으세요. null인 경로를 잠금으로 만들지 마세요.
20. derived_ratios는 원본 치수에서 계산하세요. 원본 치수가 없으면 사용자가 비율 자체를 지정하고 evidence를 user_provided로 기록한 경우에만 쓸 수 있습니다. 분자와 분모가 범위이면 가능한 최솟값은 `분자 min / 분모 max`, 최댓값은 `분자 max / 분모 min`으로 계산하세요. 생성 실패를 막으려고 범위를 임의로 좁히지 마세요.
21. 좌우 한 쌍일 수 있는 부위가 한쪽만 보이면 보이는 개수와 해부학적 좌우만 기록하세요. 사용자 정보나 다른 Reference 없이 가려진 반대쪽을 총개수에 더하지 마세요.
22. 작성·검토·병합 상태, RI 연결과 준비 상태, 생성 가이드와 RI 후보의 통과·실패 경로를 MPD에 넣지 마세요.
23. references, measurement_contexts, evidence와 unknowns의 항목은 아래 배열 규격만 사용하세요. 임의의 필드 이름을 만들지 마세요.

[측정 기준]

- 세로 좌표: 두개골 윗점 0.00, 맨발 발바닥 1.00
- head_count: 전체 키 / 두개골 윗점부터 턱까지 길이
- 가로와 깊이 단위: 머리카락과 귀를 제외한 두개골 최대 너비 1.00
- shoulder_breadth: 팔과 의상을 뺀 양쪽 어깨뼈 끝 사이 전체 너비
- bust_outer_width, waist_outer_width, full_hip_outer_width: 정면 신체 외곽선 전체 너비
- bust_front_projection, seat_back_projection: 측면에서 본 기준 신체면 밖 돌출량
- bust_to_waist_width_ratio = bust_outer_width / waist_outer_width
- hip_to_waist_width_ratio = full_hip_outer_width / waist_outer_width
- shoulder_to_hip_width_ratio = shoulder_breadth / full_hip_outer_width
- frontal_widths_in_skull_widths는 정면 또는 정면을 포함한 복수 시점의 정투영·근사 정투영 근거가 있을 때만 채움
- lateral_depths_in_skull_widths는 측면 또는 측면을 포함한 복수 시점의 정투영·근사 정투영 근거, 사용자 제공 수치 또는 승인된 측면 체형 가이드가 있을 때만 채움
- 단일 3/4 Reference에서 정면 골격 폭과 측면 깊이를 동시에 만들지 않음

[출력]

응답은 설명문 없이 `yaml` 코드 블록 하나만 출력하세요. 코드 블록을 사용해 들여쓰기와 목록의 `-` 문자를 보존하세요.
아래 구조를 유지하세요. 목록에 값이 없으면 빈 목록을 쓰고, 측정할 수 없는 수치는 null로 두세요.

배열 항목 규격:

references 항목:
  id: 문자열
  path: 프로젝트 상대 경로 또는 null
  sha256: SHA-256 또는 null
  role: character_visual_source
  observed_views: [front | three_quarter | side | back]
  copy_scope: [face, eyes, hair, skin, visible_body, distinct_body_parts]
  ignore_scope: [costume, equipment, accessories, expression, pose, style, background]

measurement_contexts 항목:
  id: 문자열
  source_reference_ids: [Reference ID]
  view: front | side | back | three_quarter | multiple | unknown
  projection: orthographic | near_orthographic | perspective | unknown
  stance: neutral | posed | unknown
  contour_basis: body_surface | clothed_silhouette | user_target | unknown
  occlusion: none | partial | heavy | unknown

distinct_parts 항목:
  category: 부위 종류
  relation_to_base: additional | replacement
  count: 1 이상의 정수
  anatomical_side: 해부학적 좌우 표기. 예: left | right | bilateral
  connection_to_body: attached | floating | unknown
  attachment_anchors: [몸에 붙는 위치]
  replaces: [대체하는 기존 신체 부위]
  visual_source_ids: [Reference ID]
  observed_views: [front | three_quarter | side | back]

located_features 항목:
  id: 문자열
  category: 특징 종류
  count: 1 이상의 정수
  anatomical_side: 해부학적 좌우 표기
  anchor: 신체 위치
  visual_source_ids: [Reference ID]
  symmetry_allowed: true | false

evidence 항목:
  path: YAML 전체 경로 하나
  state: measured | user_provided | inferred | unmeasurable
  source_reference_ids: [Reference ID]
  measurement_context_id: 측정 환경 ID 또는 null
  confidence: high | medium | low
  note: 짧은 근거

unknowns 항목:
  paths: [YAML 전체 경로]
  reason: 확인하지 못한 이유

format: assetprompter_mpd
schema_version: "0.10"
id: null
type: character
version: 1
name: null
references: []
identity:
  declared_age_group: unknown
  body:
    proportion_guide:
      source_reference_ids: []
      approved_shape_reference_ids: []
      shape_standard: {reference_id: null, preset_id: null}
      measurement_contexts: []
      head_count: {target: null, min: null, max: null}
      landmarks_normalized:
        skull_crown: {target: 0.00, min: null, max: null}
        chin: {target: null, min: null, max: null}
        shoulder_line: {target: null, min: null, max: null}
        elbow_line: {target: null, min: null, max: null}
        wrist_line: {target: null, min: null, max: null}
        fingertip_line: {target: null, min: null, max: null}
        waist_line: {target: null, min: null, max: null}
        crotch_line: {target: null, min: null, max: null}
        knee_line: {target: null, min: null, max: null}
        ankle_line: {target: null, min: null, max: null}
        sole: {target: 1.00, min: null, max: null}
      frontal_widths_in_skull_widths:
        head_width: {target: 1.00, min: null, max: null}
        neck_width: {target: null, min: null, max: null}
        shoulder_breadth: {target: null, min: null, max: null}
        ribcage_width: {target: null, min: null, max: null}
        bust_outer_width: {target: null, min: null, max: null}
        waist_outer_width: {target: null, min: null, max: null}
        pelvis_width: {target: null, min: null, max: null}
        full_hip_outer_width: {target: null, min: null, max: null}
        upper_arm_width: {target: null, min: null, max: null}
        upper_thigh_width: {target: null, min: null, max: null}
        calf_width: {target: null, min: null, max: null}
      shoulder_slope_degrees:
        left: {target: null, min: null, max: null}
        right: {target: null, min: null, max: null}
      lateral_depths_in_skull_widths:
        ribcage_depth: {target: null, min: null, max: null}
        bust_front_projection: {target: null, min: null, max: null}
        abdomen_front_projection: {target: null, min: null, max: null}
        pelvis_depth: {target: null, min: null, max: null}
        seat_back_projection: {target: null, min: null, max: null}
      derived_ratios:
        bust_to_waist_width_ratio: {target: null, min: null, max: null}
        hip_to_waist_width_ratio: {target: null, min: null, max: null}
        shoulder_to_hip_width_ratio: {target: null, min: null, max: null}
        upper_thigh_to_calf_width_ratio: {target: null, min: null, max: null}
      regional_constraints:
        chest:
          outer_width_minus_baseline: {target: null, min: null, max: null}
          lateral_overhang_per_side: {target: null, min: null, max: null}
          front_projection_beyond_ribcage: {target: null, min: null, max: null}
          vertical_extent_normalized:
            top_line: {target: null, min: null, max: null}
            maximum_projection_line: {target: null, min: null, max: null}
            bottom_line: {target: null, min: null, max: null}
      generation_priorities:
        extreme_regions: []
        compensation_locks: []
      acceptance:
        max_head_count_error: null
        max_vertical_landmark_error: null
        max_width_error_in_skull_widths: null
        max_depth_error_in_skull_widths: null
        max_derived_ratio_error: null
        max_shoulder_slope_error_degrees: null
        max_silhouette_boundary_error_in_skull_widths: null
        per_measurement: []
    distinct_parts: []
  located_features: []
evidence: []
unknowns: []
