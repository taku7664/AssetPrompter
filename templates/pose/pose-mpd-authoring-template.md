# Pose MPD Authoring Template 0.2

## 목적

Pose Reference를 직접 연결하고, 관절 좌표와 앞뒤와 접지처럼 이미지 생성기가 자주 틀리는 관계만 YAML로 기록합니다.

## 좌표 규칙

- `landmarks_normalized`는 출력 프레임 왼쪽 위를 `(0.00, 0.00)`, 오른쪽 아래를 `(1.00, 1.00)`로 둡니다.
- 좌우는 캐릭터 자신의 해부학적 좌우입니다.
- `z_order`는 카메라에서 가까운 항목부터 먼 항목 순서입니다.
- 좌표는 자세 관계를 설명하며 특정 캐릭터의 뼈 길이를 고정하지 않습니다.

## 작성 규칙

1. Pose MPD 1개는 한 사람의 자세 하나만 설명해야 합니다. `MUST`
2. 자세의 전체 실루엣과 손발 모양은 Reference 이미지가 전달해야 합니다. `MUST`
3. 주요 관절, 체중 중심, 접지점과 앞뒤 관계는 수치와 열거값으로 기록해야 합니다. `MUST`
4. 가려진 관절은 임의 좌표를 만들지 말고 `null`과 `unknowns`를 사용해야 합니다. `MUST`
5. 얼굴과 헤어와 의상과 체형과 화풍을 Pose 정보로 기록하면 안 됩니다. `MUST`
6. 자세를 자연어로 길게 다시 묘사하면 안 됩니다. `MUST`
7. 다른 체형에서 자세 의미가 깨지는 조건만 `compatibility`에 짧게 기록할 수 있습니다. `MAY`

## YAML 산출 규격

```yaml
format: assetprompter_mpd
schema_version: "0.2"
id: "{mpd_id}"
type: pose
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
  authoritative: [joint_layout, weight_distribution, z_order, ground_contact, hand_orientation, foot_orientation]
  non_authoritative: [character_identity, hairstyle, costume, body_proportion, expression, style, background]

pose:
  view:
    camera_direction: front
    camera_height: eye_level
    projection: orthographic_like
  center_of_mass_normalized: {x: null, y: null}
  weight_bearing: bilateral
  ground_contacts: []
  landmarks_normalized: {}
  z_order: []
  hand_orientation:
    left: null
    right: null
  foot_orientation:
    left: null
    right: null

compatibility:
  incompatible_conditions: []

hard_constraints: []
unknowns: []
notes: []
```

## Reference 규격

```yaml
- id: "{reference_id}"
  path: "{project_relative_path_or_url}"
  sha256: "{sha256}"
  role: pose_visual_source
  copy_scope: [pose_silhouette, joint_layout, hand_orientation, foot_orientation, weight, contact]
  ignore_scope: [character_identity, hairstyle, costume, body_proportion, expression, style, background]
```

## 기준 관절 이름

`head_top`, `chin`, `neck_base`, `left_shoulder`, `right_shoulder`, `left_elbow`, `right_elbow`, `left_wrist`, `right_wrist`, `left_hand_tip`, `right_hand_tip`, `ribcage_center`, `pelvis_center`, `left_hip`, `right_hip`, `left_knee`, `right_knee`, `left_ankle`, `right_ankle`, `left_toe`, `right_toe`

## 출력 전 점검

- 자세가 한 명과 한 순간만 설명하는지 확인합니다.
- 모든 좌우가 해부학적 좌우인지 확인합니다.
- 체중 중심과 접지점이 모순되지 않는지 확인합니다.
- 모든 관절 좌표가 `0.00`부터 `1.00` 안인지 확인합니다.
- 가려진 관절을 관찰값으로 작성하지 않았는지 확인합니다.
- 자세를 장문으로 중복 묘사하지 않았는지 확인합니다.
