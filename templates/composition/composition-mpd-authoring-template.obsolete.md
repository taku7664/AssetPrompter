# Composition MPD Authoring Template 0.1

> **폐기됨 — 2026-09-27**
>
> Pose MPD 0.4의 `composition` 블록이 이 규격을 대체합니다. Composition 0.2는 만들지 않습니다. 새 작업에는 이 파일을 사용하지 마세요.

## 목적

하나 이상의 Composition Reference와 사용자 설명에서 화면 배치 규칙을 판독해 YAML 형식의 Composition MPD를 작성합니다.

## 작성 규칙

1. Composition MPD 1개는 구도 하나만 설명해야 합니다. `MUST`
2. 좌표의 원점은 화면 왼쪽 위이며, `x`와 너비는 화면 너비를 `1.0`, `y`와 높이는 화면 높이를 `1.0`으로 둔 값으로 기록해야 합니다. `MUST`
3. 피사체 경계와 화면 여백과 지평선과 주요 기준점을 분리해 기록해야 합니다. `MUST`
4. 가려져 보이지 않는 화면 밖 영역과 깊이를 추측해 채우면 안 됩니다. `MUST`
5. Reference의 실제 화각을 확인하지 못했으면 렌즈 초점거리를 추정하지 말고 `null`로 남겨야 합니다. `MUST`
6. 구도 판독에 필요하지 않은 캐릭터와 의상과 자세와 화풍 정보는 기록하면 안 됩니다. `MUST`
7. 화면 경계 때문에 잘린 피사체는 `crop`에 잘린 방향과 정도를 기록해야 합니다. `MUST`
8. 사용자 지시와 Reference가 충돌하면 사용자 지시를 따르고 충돌을 `notes`에 기록해야 합니다. `MUST`

## YAML 산출 규격

```yaml
format: assetprompter_mpd
schema_version: "0.1"
id: "{mpd_id}"
type: composition
version: 1
name: "{display_name}"

review:
  status: draft
  reviewed_by: null
  reviewed_at: null

references: []

ri_binding:
  cardinality: one
  selected_ri_id: null

authority_scope:
  authoritative:
    - canvas_aspect_ratio
    - camera_orientation
    - subject_layout
    - crop
    - margins
    - horizon
    - composition_anchors
  non_authoritative:
    - character_identity
    - body_proportions
    - costume_design
    - pose
    - expression
    - style
    - narrative_content

canvas:
  aspect_ratio:
    width: null
    height: null
  orientation: ""

camera:
  view_angle: ""
  elevation: ""
  roll_degrees: 0
  lens_equivalent_mm: null
  projection: ""

subjects:
  - id: "subject_01"
    role: primary
    bbox:
      x: null
      y: null
      width: null
      height: null
    center:
      x: null
      y: null
    crop:
      top: 0
      right: 0
      bottom: 0
      left: 0
    facing_direction: ""
    lead_room: null
    headroom: null
    footroom: null
    overlap_order: 1

horizon:
  visible: null
  y: null
  tilt_degrees: 0

anchors:
  - id: "anchor_01"
    kind: ""
    x: null
    y: null
    relation: ""

negative_space:
  dominant_region: ""
  purpose: ""

hard_constraints: []
negative_constraints: []
evidence: []
unknowns: []
notes: []
```

## Reference 규격

```yaml
- id: "{reference_id}"
  path: "{project_relative_path_or_url}"
  sha256: null
  role: canonical_composition_source
  usage_scope: "internal_validation"
  copy_scope: [canvas_aspect_ratio, camera_orientation, subject_layout, crop, margins, horizon, composition_anchors]
  ignore_scope: [character_identity, body_proportions, costume_design, pose, expression, style, narrative_content]
```

## 판독 오차 표시

Reference에서 직접 읽은 값에도 픽셀 경계와 가림 때문에 오차가 생길 수 있습니다. 각 `evidence` 항목에 근거와 판독 방법을 적고, 경계를 확정할 수 없으면 범위로 기록합니다.

```yaml
- field: subjects[0].bbox.x
  basis: direct_measurement
  source_reference_id: "{reference_id}"
  value_range: [0.31, 0.33]
```

## 출력 전 점검

- 모든 정규화 좌표가 `0.0` 이상 `1.0` 이하인지 확인합니다.
- `bbox.x + bbox.width`와 `bbox.y + bbox.height`가 화면 경계를 넘는 경우 `crop`에 이유가 기록됐는지 확인합니다.
- `center`가 `bbox`의 중심과 맞는지 확인합니다.
- 구도와 무관한 캐릭터와 자세와 화풍 정보가 섞이지 않았는지 확인합니다.
- 확인하지 못한 렌즈와 깊이 정보를 추측하지 않았는지 확인합니다.
- YAML 밖의 설명문이 없는지 확인합니다.
