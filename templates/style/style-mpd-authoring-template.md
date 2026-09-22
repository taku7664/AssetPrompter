# Style MPD Authoring Template 0.2

## 목적

Style Reference를 직접 연결하고, 여러 Reference를 섞는 범위와 반드시 유지할 차이만 YAML로 기록합니다. MPD가 화풍을 장문으로 번역하지 않습니다.

## 작성 규칙

1. Style MPD 1개는 함께 사용할 수 있는 표현 체계 하나만 묶어야 합니다. `MUST`
2. 각 Reference가 담당하는 시각 범위를 `copy_scope`로 기록해야 합니다. `MUST`
3. 특정 캐릭터와 의상과 사물과 장면의 내용은 Style 값으로 가져오면 안 됩니다. `MUST`
4. 작가나 작품 이름을 생성 지시로 사용하면 안 됩니다. 실제 Reference 이미지를 제공해야 합니다. `MUST`
5. 선, 색, 명암, 재질 중 Reference마다 적용 범위가 다르면 이를 합쳐서 평균내지 말고 범위를 나눠야 합니다. `MUST`
6. 자연어는 사용 범위와 충돌 방지용 짧은 제약에만 사용해야 합니다. `MUST`
7. Reference의 출처와 사용 범위를 기록해야 합니다. `MUST`

## YAML 산출 규격

```yaml
format: assetprompter_mpd
schema_version: "0.2"
id: "{mpd_id}"
type: style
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
  authoritative: [rendering_style]
  non_authoritative: [character_identity, costume_design, pose, expression, composition, object_identity, narrative_content]

application:
  merge_policy: scoped
  required_consistency: []
  optional_scopes: [palette, material_rendering, surface_texture]

hard_constraints: []
negative_constraints: []
unknowns: []
notes: []
```

## Reference 규격

```yaml
- id: "{reference_id}"
  path: "{project_relative_path_or_url}"
  sha256: null
  role: style_visual_source
  usage_scope: "internal_validation"
  copy_scope: [linework, coloring, shading]
  ignore_scope: [character_identity, costume_design, pose, expression, composition, object_identity, narrative_content]
  priority: 1
```

## 출력 전 점검

- 모든 Style 규칙이 실제 Reference 이미지에 연결됐는지 확인합니다.
- Reference끼리 충돌하는 범위를 하나로 합치지 않았는지 확인합니다.
- 특정 작품이나 작가 이름이 Reference를 대신하지 않는지 확인합니다.
- 이미지의 선과 색과 질감을 장문으로 중복 묘사하지 않았는지 확인합니다.
- 사용 범위와 출처가 기록됐는지 확인합니다.
