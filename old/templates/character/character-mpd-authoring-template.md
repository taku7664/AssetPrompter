# Character MPD Authoring Template 0.10

## 목적

원본 Reference를 캐릭터의 시각 정체성에 직접 연결하고, 시스템이 측정한 체형 수치와 부위별 외곽선 관계와 허용 오차, 신체 특징, 추가·대체 신체 부위의 개수·좌우·부착 위치를 YAML로 기록합니다. 사용자는 Reference만 제출할 수 있으며 수치 입력은 선택 사항입니다. MPD가 얼굴과 헤어와 신체 부위의 모양을 장문으로 다시 묘사하지 않습니다. 체형 가이드는 선택 입력이며 RI 생성 Run에서 관리합니다.

Character MPD는 의상과 무기와 장신구를 기록하지 않습니다.

## 작성 규칙

1. 원본 Reference는 얼굴과 눈과 헤어와 피부의 시각 정보 본체입니다. `MUST`
2. 얼굴형과 눈 모양과 헤어 실루엣과 색을 자연어로 길게 다시 묘사하면 안 됩니다. `MUST`
3. 사용자나 설정 자료가 제공한 연령 분류, 체형 수치, 신체 표식, 개수와 좌우와 위치가 중요한 특징만 구조화합니다. `MUST`
4. 날개, 꼬리, 뿔, 추가 팔처럼 기본 신체 구조에 더해지는 부위와 의수처럼 기존 부위를 대체하는 부위는 Character의 신체 구조로 기록해야 합니다. `MUST`
5. Character MPD는 추가·대체 신체 부위의 존재, 개수, 해부학적 좌우, 몸과의 연결 방식, 부착 위치와 대체 대상을 기록하고, 그 부위의 현재 자세는 기록하지 않아야 합니다. `MUST`
6. 몸에 고정된 캐릭터 고유 부위와 착탈식 장비를 구분해야 합니다. 착탈식 기계 날개, 뿔 장식과 외장 장비는 Costume & Props에서 다룹니다. `MUST`
7. Reference나 사용자 설명으로 확인하지 못한 신체 부위를 추정해서 추가하면 안 됩니다. 날개처럼 보이는 실루엣만으로 신체 부위와 장비를 단정하지 않습니다. `MUST`
8. 의상과 무기와 장신구와 배경과 조명과 포즈와 표정은 제외해야 합니다. `MUST`
9. 직접 관찰한 값과 사용자 제공값과 간접 계산값을 구분해야 합니다. `MUST`
10. `큰 편`, `잘록한 편`, `굴곡이 큼` 같은 정도 표현을 생성 조건이나 채택 기준으로 사용하면 안 됩니다. 측정값과 계산 비율과 허용 오차, 승인된 체형 기준표의 항목 ID 또는 체형 기준 이미지로 바꿔야 합니다. `MUST`
11. 정확한 값 하나를 확정할 근거가 부족하지만 상한과 하한을 정할 근거가 있으면 `target`을 만들지 말고 `min`과 `max`로 기록해야 합니다. `MUST`
12. 값이나 범위를 정할 근거가 없으면 `null`로 두고 `unknowns`에 이유를 기록해야 합니다. `MUST`
13. 해부학적 좌우와 화면의 좌우를 구분해야 합니다. `MUST`
14. `declared_age_group`은 사용자나 설정 자료가 명시한 값만 기록해야 하며 체형을 보고 추정하면 안 됩니다. `MUST`
15. 연령 분류를 근거로 관찰된 체형을 바꾸면 안 됩니다. `MUST`
16. 옷에 가려진 체형은 보이는 실루엣보다 구체적으로 단정하면 안 됩니다. `MUST`
17. 사용자 신체 가이드가 있으면 원본 Reference와 별도 역할로 연결해야 합니다. `MUST`
18. 세로와 가로 비율은 아래 측정 기준에 따라 숫자로 기록해야 합니다. `MUST`
19. 한 시점의 가로 외곽선만으로 신체의 부피를 확정하면 안 됩니다. 가슴과 엉덩이의 부피는 정면 너비와 측면 돌출량을 모두 확인했거나 사용자가 수치나 승인된 기준 이미지로 지정한 경우에만 확정할 수 있습니다. `MUST`
20. 사용자 제공값은 이미지 추정보다 우선합니다. 충돌하면 이미지 추정값을 유지하지 말고 충돌 사실과 교체 근거를 `evidence`에 기록해야 합니다. `MUST`
21. 기본 작성 흐름에서는 시스템이 Reference를 측정합니다. 사용자에게 수치 입력을 요구하면 안 되며 사용자가 자발적으로 제공한 수치만 덮어쓰기로 사용합니다. `MUST`
22. 시스템 측정값은 `measured`, 가려진 영역을 여러 단서로 보완한 값은 `inferred`, 잴 수 없는 값은 `unmeasurable`로 구분해야 합니다. `MUST`
23. 어깨와 흉곽과 허리와 골반과 팔다리처럼 전신 골격을 정하는 수치와, 가슴처럼 특정 부위의 외곽선 관계를 정하는 조건을 분리해야 합니다. `MUST`
24. 생성 후보의 역측정값을 근거로 MPD 목표값이나 허용 오차를 바꾸면 안 됩니다. `MUST`
25. 추가·대체 신체 부위의 정확한 개수와 부착 관계는 `distinct_parts`에 한 번만 기록합니다. RI 생성기는 `distinct_parts` 전체를 다른 체형 조건보다 먼저 적용해야 합니다. `MUST`
26. Reference에서 평균 체형과 크게 다른 부위가 체형 정체성에 중요하면 해당 측정 경로를 `generation_priorities.extreme_regions`에 기록해야 합니다. `크다`, `작다` 같은 표현만 기록하면 안 됩니다. `MUST`
27. 특정 부위를 맞추면서 함께 바뀌면 안 되는 어깨·흉곽·허리·골반·팔다리 경로는 `generation_priorities.compensation_locks`에 기록해야 합니다. `MUST`
28. 측정 불확실성을 이유로 목표 범위를 일반적인 체형이나 평균 체형 쪽으로 이동하면 안 됩니다. 범위는 Reference와 가장 가까운 판독값을 중심으로 측정 오차만 포함해야 합니다. `MUST`
29. 몸에 붙는 옷을 입은 Reference를 사용자가 체형 목표로 명시했으면 보이는 외곽선을 `contour_basis: user_target`으로 기록할 수 있습니다. 시스템이 Reference만 보고 사용자의 선택을 대신 확정하면 안 됩니다. `MUST`
30. `contour_basis: user_target`은 외곽선의 목표 권한만 바꿉니다. 3/4 화면 폭을 정면 너비로 바꾸거나 3/4 외곽에서 측면 깊이와 보이지 않는 후면 돌출량을 만드는 근거가 아닙니다. `MUST`
31. `generation_priorities.extreme_regions`와 `generation_priorities.compensation_locks`에는 실제 `target` 또는 `min`·`max`가 있는 측정 경로만 기록해야 합니다. `null`인 경로를 우선순위나 잠금으로 확정하면 안 됩니다. `MUST`
32. 파생 비율은 원본 치수에서 기계적으로 계산해야 합니다. 생성 실패를 억제하려고 원본 치수보다 임의로 좁은 비율 범위를 만들면 안 됩니다. `MUST`
33. 좌우 한 쌍일 수 있는 부위가 한쪽만 보이면 보이는 개수와 해부학적 좌우만 기록하고, 가려진 반대쪽을 총개수에 자동으로 더하지 않아야 합니다. 사용자 설정이나 다른 Reference가 총개수를 확인한 경우에만 확정합니다. `MUST`
34. MPD에는 캐릭터 목표 명세와 작성 근거만 기록합니다. 작성·검토·병합 상태, RI 연결과 준비 상태, 생성 가이드와 RI 후보의 통과·실패 경로는 별도 Run에 기록합니다. `MUST`

## 신체 비율 측정 규칙

- 세로 위치는 `skull_crown`을 `0.00`, 맨발의 발바닥을 `1.00`으로 둡니다.
- `head_count`는 전신 높이를 두개골 윗점부터 턱까지 길이로 나눈 값입니다.
- 가로 너비는 머리카락과 귀를 제외한 두개골 최대 너비를 `1.0`으로 둡니다.
- `shoulder_breadth`는 양쪽 어깨뼈 끝 사이의 전체 너비입니다. 팔과 의상과 갑옷은 포함하지 않습니다.
- `bust_outer_width`와 `waist_outer_width`와 `full_hip_outer_width`는 정면에서 본 신체 외곽선의 전체 너비입니다.
- `ribcage_width`와 `pelvis_width`는 신체 외곽선 너비와 다른 해부학적 값입니다. Reference에서 구분할 수 없으면 만들지 않습니다.
- 측면 깊이와 돌출량도 두개골 너비를 `1.0`으로 두고 기록합니다.
- `shoulder_slope_degrees`는 목 밑점에서 어깨뼈 끝으로 내려가는 선과 수평선 사이의 각도입니다.
- `bust_to_waist_width_ratio`는 `bust_outer_width / waist_outer_width`, `hip_to_waist_width_ratio`는 `full_hip_outer_width / waist_outer_width`로 계산합니다.
- `shoulder_to_hip_width_ratio`는 `shoulder_breadth / full_hip_outer_width`로 계산합니다.
- 계산 비율은 원본 수치에서 계산하거나 사용자가 비율 자체를 지정한 경우에만 기록합니다. 사용자가 비율 자체를 지정했으면 해당 `evidence.state`를 `user_provided`로 기록합니다. 외곽선을 보고 별도로 짐작하지 않습니다. `MUST`
- 분자와 분모가 모두 범위이면 가능한 최솟값과 최댓값을 계산해 비율의 `min`과 `max`에 기록합니다. `MUST`
- 옷이나 자세 때문에 실제 신체선을 잴 수 없으면 의상 외곽선을 신체 수치로 기록하지 않습니다.
- 3/4 시점이나 원근이 강한 이미지에서 잰 화면 너비를 정투영 정면 너비로 취급하지 않습니다.
- `frontal_widths_in_skull_widths`에는 정면 또는 정면을 포함한 복수 시점의 정투영·근사 정투영 근거만 사용합니다.
- `lateral_depths_in_skull_widths`에는 측면 또는 측면을 포함한 복수 시점의 정투영·근사 정투영 근거, 사용자 제공 수치 또는 승인된 측면 체형 가이드만 사용합니다.
- 단일 3/4 Reference는 머리 대비 전신 높이, 보이는 관절 높이와 같은 일부 비례의 범위 근거가 될 수 있지만 정면 골격 폭과 측면 깊이를 동시에 확정하지 못합니다.

## 수치 필드 규칙

수치 필드는 다음 구조를 사용합니다.

```yaml
target: null
min: null
max: null
```

- 하나의 목표값을 확정했으면 `target`만 기록합니다.
- 범위만 확정했으면 `min`과 `max`만 기록합니다.
- 값과 범위를 모두 확정하지 못했으면 세 값을 모두 `null`로 둡니다.
- `target`과 `min`·`max`를 동시에 기록하면 안 됩니다. `MUST`
- 체형 기준표를 사용하면 `shape_standard.reference_id`와 `shape_standard.preset_id`를 함께 기록합니다. `MUST`
- 사용자가 승인한 체형 기준 이미지가 있으면 `approved_shape_reference_ids`에 연결합니다. `MUST`

## YAML 산출 규격

<!-- assetprompter-schema-root -->
```yaml
format: assetprompter_mpd
schema_version: "0.10"
id: "{mpd_id}"
type: character
version: 1
name: "{display_name}"

references: []

identity:
  declared_age_group: unknown
  body:
    proportion_guide:
      source_reference_ids: []
      approved_shape_reference_ids: []
      shape_standard:
        reference_id: null
        preset_id: null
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
```

## Reference 규격

<!-- assetprompter-schema-path: references[] -->
```yaml
- id: "{reference_id}"
  path: "{project_relative_path}"
  sha256: "{sha256}"
  role: character_visual_source
  observed_views: [front]
  copy_scope: [face, eyes, hair, skin, visible_body, distinct_body_parts]
  ignore_scope: [costume, equipment, accessories, expression, pose, style, background]
```

사용자가 그린 체형선이나 관절선은 `role: user_body_guide`로 따로 연결합니다.
승인된 체형 기준 이미지는 `role: approved_body_shape_guide`, 체형 기준표는 `role: body_shape_standard`로 연결합니다.
수동 대화에 첨부한 파일의 프로젝트 경로나 SHA-256을 모델이 알 수 없으면 Draft에서 `path`와 `sha256`을 `null`로 둘 수 있습니다. 값을 만들어 내면 안 되며 프로그램이 파일을 수집할 때 채워야 합니다. `MUST`

## 측정 환경 규격

정면 Reference와 측면 Reference의 조건이 다르거나 측정값마다 근거가 다르면 환경을 하나로 합치지 말고 `measurement_contexts`에 각각 기록합니다.

<!-- assetprompter-schema-path: identity.body.proportion_guide.measurement_contexts[] -->
```yaml
- id: "{measurement_context_id}"
  source_reference_ids: ["{reference_id}"]
  view: front
  projection: near_orthographic
  stance: neutral
  contour_basis: user_target
  occlusion: none
```

- `view`: `front`, `side`, `back`, `three_quarter`, `multiple`, `unknown` 중 하나를 씁니다.
- `projection`: `orthographic`, `near_orthographic`, `perspective`, `unknown` 중 하나를 씁니다.
- `stance`: `neutral`, `posed`, `unknown` 중 하나를 씁니다.
- `contour_basis`: 실제 신체 외곽선이면 `body_surface`, 옷을 입은 상태에서 보이는 외곽선만 측정했으면 `clothed_silhouette`, 사용자가 확정한 목표 체형이면 `user_target`, 판정할 수 없으면 `unknown`을 씁니다.
- `occlusion`: `none`, `partial`, `heavy`, `unknown` 중 하나를 씁니다.
- `clothed_silhouette`에서 얻은 값은 실제 신체 수치로 승격하지 않습니다. 사용자가 승인하면 `user_target`으로 새 근거를 기록합니다. `MUST`
- 각 수치의 `evidence`에는 그 값을 얻은 `measurement_context_id`를 연결합니다. `MUST`

## 시점·가림 반례

- 3/4에서 허리가 좁게 보여도 흉곽과 골반의 정면 전체 너비가 좁다고 확정할 수 없습니다. 몸통 회전과 원근도 같은 화면 폭을 만듭니다.
- 한쪽 대퇴와 종아리가 가늘게 보여도 반대쪽 다리의 굵기와 중립 자세의 정면 폭을 그대로 확정할 수 없습니다. 다리 회전과 굽힘과 겹침을 먼저 배제해야 합니다.
- 긴 헤어와 옆으로 늘어진 천과 장식이 골반 옆에 겹치면 신체 외곽과 분리하기 전에는 `full_hip_outer_width`를 만들 수 없습니다.
- 가슴을 덮는 의상 외곽은 `bust_outer_width`, `bust_front_projection`과 흉곽 대비 돌출량을 동시에 증명하지 않습니다.
- 3/4에서 둔부 뒤쪽이 보이지 않으면 `seat_back_projection`은 `null`입니다. 작게 보이게 만들고 싶다는 목적만으로 상한을 만들면 안 됩니다.
- 화관과 볼륨 있는 헤어가 두개골 윗점을 가리거나 굽이 있는 신발이 발바닥 기준을 바꾸면 `head_count`는 정확한 `target`이 아니라 측정 오차를 포함한 범위로 기록합니다.
- 뾰족귀처럼 좌우 한 쌍일 수 있는 부위가 한쪽만 보이면 반대쪽의 존재와 모양은 미확정입니다. 일반적인 대칭 해부를 근거로 총개수를 만들지 않습니다.

## 자동 측정과 부위 관계 규격

- 사용자가 Reference만 제출해도 시스템이 작성 절차를 시작합니다. `MUST`
- 시스템은 머리카락과 의상과 장비를 신체 외곽선에서 분리한 뒤 측정해야 합니다. 분리할 수 없으면 수치를 만들지 않고 `unmeasurable`로 남깁니다. `MUST`
- 정면·측면 체형 가이드를 RI 생성에 사용하면 해당 Run이 파일 경로와 두 파일을 함께 식별하는 SHA-256과 Renderer 버전을 기록합니다. MPD에는 이 산출물 정보를 넣지 않습니다. `MUST`
- `regional_constraints`는 기존 측정값을 복제하지 않고 부위 사이의 관계값만 기록합니다. 어떤 원본 수치끼리 계산하는지는 Schema가 정하므로 MPD에 경로를 반복하지 않습니다. `MUST`
- `outer_width_minus_baseline`은 정면의 전체 외곽 너비 차이, `lateral_overhang_per_side`는 한쪽 외곽선 차이, `front_projection_beyond_ribcage`는 측면 앞쪽 돌출 차이입니다. 단위는 모두 두개골 너비입니다. 상한만 확정했으면 각 필드의 `max`에 기록합니다.
- 부위의 세로 범위가 중요하면 `top_line`, `maximum_projection_line`, `bottom_line`을 전체 키의 정규화 좌표로 기록합니다. 세로 범위를 확인할 수 없으면 값을 만들지 않습니다. `MUST`
- `acceptance.per_measurement`는 전체 공통 오차보다 엄격한 항목만 덮어씁니다. 같은 경로가 있으면 항목별 오차가 우선합니다. `MUST`
- `generation_priorities.extreme_regions`에는 평균화되면 캐릭터 정체성이 무너지는 체형 수치나 부위 관계의 YAML 경로를 넣습니다.
- `generation_priorities.compensation_locks`에는 극단 부위를 맞출 때 보상하듯 함께 키우거나 줄이면 안 되는 다른 측정 경로를 넣습니다.

<!-- assetprompter-schema-path: identity.body.proportion_guide.acceptance -->
```yaml
acceptance:
  per_measurement:
    - path: identity.body.proportion_guide.regional_constraints.chest.lateral_overhang_per_side
      max_absolute_error: 0.02
    - path: identity.body.proportion_guide.regional_constraints.chest.front_projection_beyond_ribcage
      max_absolute_error: 0.02
```

<!-- assetprompter-schema-path: identity.body.proportion_guide.generation_priorities -->
```yaml
generation_priorities:
  extreme_regions:
    - identity.body.proportion_guide.regional_constraints.chest.lateral_overhang_per_side
    - identity.body.proportion_guide.regional_constraints.chest.front_projection_beyond_ribcage
  compensation_locks:
    - identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth
    - identity.body.proportion_guide.frontal_widths_in_skull_widths.waist_outer_width
```

## 허용 오차 규격

- `max_head_count_error`의 단위는 등신입니다.
- `max_vertical_landmark_error`의 단위는 전체 키를 `1.00`으로 둔 정규화 좌표입니다.
- `max_width_error_in_skull_widths`, `max_depth_error_in_skull_widths`, `max_silhouette_boundary_error_in_skull_widths`의 단위는 두개골 너비입니다.
- `max_derived_ratio_error`는 계산 비율의 절대 차이입니다.
- `max_shoulder_slope_error_degrees`의 단위는 도입니다.
- 채택에 사용하는 `target` 값은 해당 종류의 공통 절대 오차나 `acceptance.per_measurement`의 항목별 오차 중 하나가 있어야 합니다. `MUST`
- `target` 대신 `min`과 `max`로 기록한 항목은 닫힌 구간 자체가 허용 범위입니다. 해당 종류에 목표값이 하나도 없으면 공통 절대 오차를 `null`로 둘 수 있습니다. `MUST`
- 허용 오차는 생성 결과를 본 뒤 넓히지 않습니다. 바꿔야 한다면 MPD 개정 사유와 사용자 승인을 기록합니다. `MUST`
- 체형 기준 이미지와 결과의 외곽선 최대 차이는 두개골 윗점과 발바닥과 중심선을 맞춘 뒤, 같은 높이에서 대응하는 외곽선 사이의 수평 거리로 잽니다.

## 추가·대체 신체 부위 규격

기본 사람형 신체 구조에 더해지거나 기존 부위를 대체하는 캐릭터 고유 부위에만 사용합니다. 형태와 색과 표면은 Reference가 전달하며, MPD는 존재 여부와 수량과 부착 관계만 보완합니다.

`relation_to_base`의 `additional`은 기본 신체 구조에 더해지는 부위, `replacement`는 기존 부위를 대신하는 부위라는 뜻입니다. `count`는 이 항목으로 추가하거나 대체하는 부위의 수입니다.

<!-- assetprompter-schema-path: identity.body.distinct_parts[] -->
```yaml
- category: wing
  relation_to_base: additional
  count: 2
  anatomical_side: bilateral
  connection_to_body: attached
  attachment_anchors: [upper_back]
  replaces: []
  visual_source_ids: ["{reference_id}"]
  observed_views: [front, back]
```

<!-- assetprompter-schema-path: identity.body.distinct_parts[] -->
```yaml
- category: prosthetic_arm
  relation_to_base: replacement
  count: 1
  anatomical_side: left
  connection_to_body: attached
  attachment_anchors: [left_shoulder]
  replaces: [left_arm]
  visual_source_ids: ["{reference_id}"]
  observed_views: [front]
```

- 날개, 꼬리, 뿔과 추가 팔은 `additional`로 기록합니다.
- 의수와 의족처럼 기존 신체 부위를 대신하면 `replacement`로 기록하고 `replaces`에 대상을 적습니다.
- `connection_to_body`는 몸에 직접 붙으면 `attached`, 몸에서 떨어진 채 캐릭터에 종속되면 `floating`, Reference만으로 판정할 수 없으면 `unknown`으로 기록합니다.
- `connection_to_body: unknown`은 해당 요소가 캐릭터 고유 부위라는 사실은 확인했지만 연결 방식만 확인하지 못했을 때 사용합니다. 신체 부위인지 장비인지부터 불명확하면 `distinct_parts`에 넣지 말고 `unknowns`에 판정 보류 사유를 남깁니다. `MUST`
- `connection_to_body`가 `floating` 또는 `unknown`이면 보이지 않는 부착점을 만들어 내지 말고 `attachment_anchors`를 빈 목록으로 둡니다. `MUST`
- 한 쌍을 한 개로 줄이거나 한쪽 부위를 반대편에 복제하면 안 됩니다. `MUST`
- 부착 위치나 대체 관계를 확인하지 못하면 값을 만들지 말고 `unknowns`에 남겨야 합니다. `MUST`
- 부위가 움직일 수 있더라도 현재 각도와 관절 위치는 Pose MPD에서 다룹니다. `MUST`

## 위치 특징 규격

타투, 흉터, 점, 비대칭 헤어 묶음처럼 수량과 좌우와 위치가 중요한 특징에만 사용합니다.

<!-- assetprompter-schema-path: identity.located_features[] -->
```yaml
- id: "{feature_id}"
  category: tattoo
  count: 1
  anatomical_side: right
  anchor: upper_arm
  visual_source_ids: ["{reference_id}"]
  symmetry_allowed: false
```

## 근거 규격

<!-- assetprompter-schema-path: evidence[] -->
```yaml
- path: identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth
  state: inferred
  source_reference_ids: ["{reference_id}"]
  measurement_context_id: "{measurement_context_id}"
  confidence: medium
  note: "의상 바깥선이 아닌 사용자가 표시한 신체선에서 측정"
```

`state`는 `measured`, `user_provided`, `inferred`, `unmeasurable` 중 하나를 씁니다. 사용자가 수치나 비율 자체를 지정한 경우에만 `user_provided`를 씁니다. `MUST`

## 미확정 값 규격

<!-- assetprompter-schema-path: unknowns[] -->
```yaml
- paths: ["{yaml_path}"]
  reason: "{reason}"
```

## 출력 전 점검

- 모든 Reference에 역할이 있는지 확인합니다. Draft에서 경로나 SHA-256이 `null`이면 프로그램 수집 전 미확정 값으로 기록했는지 확인합니다.
- 얼굴과 헤어를 자연어로 중복 묘사하지 않았는지 확인합니다.
- 의상과 무기와 장신구가 들어가지 않았는지 확인합니다.
- 추가·대체 신체 부위의 수와 좌우와 부착 위치가 Reference와 맞는지 확인합니다.
- 몸에 붙어 보이지 않는 요소를 임의로 `attached`로 기록하지 않았는지 확인합니다.
- 착탈식 장비를 캐릭터 고유 신체 부위로 기록하지 않았는지 확인합니다.
- 신체 부위의 현재 자세가 Character MPD에 섞이지 않았는지 확인합니다.
- `큰 편`, `잘록한 편`, `굴곡이 큼` 같은 표현이 생성 조건이나 채택 기준에 남아 있지 않은지 확인합니다.
- 모든 수치 필드가 `target` 또는 `min`·`max` 규칙을 지키는지 확인합니다.
- `target`과 `min`·`max`가 동시에 채워지지 않았는지 확인합니다.
- 가로 비율이 두개골 너비 기준 전체 너비인지 확인합니다.
- 어깨 너비에 팔과 의상과 갑옷이 포함되지 않았는지 확인합니다.
- 신체 외곽선 너비와 흉곽·골반의 해부학적 너비를 섞지 않았는지 확인합니다.
- 한 시점의 너비만으로 가슴이나 엉덩이의 부피를 확정하지 않았는지 확인합니다.
- 채택에 사용할 수치가 있으면 해당 항목의 허용 오차도 정했는지 확인합니다.
- 서로 다른 시점과 투영 방식에서 얻은 값을 하나의 측정 환경으로 묶지 않았는지 확인합니다.
- 수치가 부족하면 승인된 체형 기준표 항목이나 체형 기준 이미지가 연결되어 있는지 확인합니다.
- 간접 계산값에 근거와 확신도가 있는지 확인합니다.
- 확인하지 못한 값을 관찰 사실처럼 적지 않았는지 확인합니다.
- 사용자가 수치를 직접 입력하지 않았다는 이유로 자동 측정을 생략하지 않았는지 확인합니다.
- 가슴처럼 독립적으로 달라질 수 있는 부위의 정면 너비와 측면 돌출 관계가 `regional_constraints`에 있는지 확인합니다.
- 추가·대체 신체 부위의 정확한 개수와 부착 관계가 `distinct_parts`에 중복 없이 기록되었는지 확인합니다.
- 평균화되면 안 되는 부위의 수치 경로와 함께 바뀌면 안 되는 경로가 `generation_priorities`에 있는지 확인합니다.
- 후보 역측정값에 맞춰 MPD 목표값이나 허용 오차를 바꾸지 않았는지 확인합니다.
- 불확실성을 이유로 목표 범위를 평균 체형 쪽으로 옮기지 않았는지 확인합니다.
- 작성·검토·병합 상태, RI 연결과 준비 상태, 생성 가이드와 후보 보정 상태가 MPD에 섞이지 않았는지 확인합니다.
