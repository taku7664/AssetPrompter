# Costume & Props MPD Authoring Template 0.2

## 목적

의상 Reference를 한 세트에 연결하고, 이미지 생성기가 자주 틀리는 레이어와 부품 수와 좌우와 결합 관계만 YAML로 기록합니다. 색과 형태와 질감은 Reference 이미지가 전달합니다.

## 범위

포함: 의류, 갑옷, 신발, 장갑, 장신구, 착용 장비, 휴대 소품, 무기

제외: 얼굴, 헤어, 피부, 신체 비율, 표정, 자세, 화풍, 배경

## 작성 규칙

1. Costume & Props MPD 1개는 함께 사용하는 세트 하나를 설명해야 합니다. `MUST`
2. 각 항목은 형태 설명 대신 그 형태가 가장 잘 보이는 `visual_source_ids`를 가리켜야 합니다. `MUST`
3. 레이어 순서, 부품 수, 해부학적 좌우, 부착 위치와 소품 관계는 구조화해야 합니다. `MUST`
4. 재질과 색은 Reference가 애매하거나 사용자가 명시했을 때만 짧은 태그나 HEX로 보완합니다. `SHOULD`
5. 실제 한 개인 부품을 한 쌍으로 만들거나 반대편에 복제하면 안 됩니다. `MUST`
6. 보이지 않는 뒷면과 내부 구조를 관찰 사실처럼 작성하면 안 됩니다. `MUST`
7. 얼굴과 체형과 자세에서 생긴 정보는 Costume 권위 범위에 넣으면 안 됩니다. `MUST`
8. 실루엣과 문양과 봉제선을 자연어로 길게 재묘사하면 안 됩니다. `MUST`

## YAML 산출 규격

```yaml
format: assetprompter_mpd
schema_version: "0.2"
id: "{mpd_id}"
type: costume_props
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
  authoritative: [costume_set, layer_order, component_count, anatomical_side, attachment, prop_relationship]
  non_authoritative: [face_identity, hairstyle, body_proportion, expression, pose, style, hidden_structure]

costume_set:
  layers: []
  components: []
  props: []

hard_constraints: []
unknowns: []
notes: []
```

## 하위 항목 규격

```yaml
references:
  - id: "{reference_id}"
    path: "{project_relative_path}"
    sha256: "{sha256}"
    role: costume_visual_source
    observed_views: [front]
    copy_scope: [costume, equipment, props]
    ignore_scope: [face_identity, hairstyle, body_proportion, expression, pose, style, background]

layers:
  - id: "{layer_id}"
    category: top
    layer_order: 10
    visual_source_ids: ["{reference_id}"]
    observed_surfaces: [front]
    material_tag: null
    color_hex: null

components:
  - id: "{component_id}"
    category: shoulder_armor
    count: 1
    anatomical_side: right
    anchor: right_shoulder
    attached_to: "{layer_id}"
    visual_source_ids: ["{reference_id}"]
    observed_surfaces: [front]

props:
  - id: "{prop_id}"
    category: weapon
    count: 1
    relationship: held
    anatomical_side: right
    anchor: right_hand
    visual_source_ids: ["{reference_id}"]
    observed_surfaces: [front]
```

## 출력 전 점검

- 모든 항목이 실제 Reference를 가리키는지 확인합니다.
- 레이어 ID와 부품 ID가 중복되지 않는지 확인합니다.
- `layer_order`, `count`, `anatomical_side`, `anchor`, `attached_to`가 서로 맞는지 확인합니다.
- 한쪽 부품이 대칭 복제되지 않았는지 확인합니다.
- 가려진 구조가 관찰값으로 기록되지 않았는지 확인합니다.
- 이미지의 형태와 색을 장문으로 중복 묘사하지 않았는지 확인합니다.
