# Pose MPD Authoring Template 0.4

`Updates: Pose MPD 0.3`

`Obsoletes: Composition MPD 0.1`

## 목적

Pose Reference를 자세의 시각 정보 본체로 연결하고, 관절점과 연결선, 접지와 하중, 앞뒤 관계와 최종 화면 구도를 한 MPD에 기록합니다.

Pose MPD는 캐릭터의 체형을 정하지 않습니다. 자세 좌표는 재사용할 수 있도록 `pose_frame` 안에 두고, `composition`은 그 frame을 최종 화면의 피사체 경계에 배치합니다.

## 작성 규칙

1. Pose MPD 1개는 한 화면 구도와 그 안에서 자세를 적용할 한 사람의 한 순간만 설명해야 합니다. `MUST`
2. 자세의 전체 실루엣과 손발 모양은 Reference가 전달해야 합니다. `MUST`
3. MPD는 주요 관절점과 연결선, 무게 중심, 접지, 하중과 앞뒤 관계만 보완해야 합니다. `MUST`
4. 얼굴과 헤어와 의상과 체형과 표정과 화풍과 배경을 Pose 정보로 기록하면 안 됩니다. `MUST`
5. 최종 화면 안 위치와 크기와 여백은 `composition`에 기록해야 합니다. `pose_frame` 좌표와 최종 화면 좌표를 섞으면 안 됩니다. `MUST`
6. 좌우는 캐릭터 자신의 해부학적 좌우로 기록해야 합니다. `MUST`
7. 관절과 끝점은 `landmarks`에 한 번만 기록하고 연결 관계는 그 ID를 사용해야 합니다. `MUST`
8. 가려졌거나 화면 밖에 있는 관절은 좌표를 추정하지 말고 x와 y를 모두 `null`로 두어야 합니다. `MUST`
9. 사용자가 좌표를 직접 지정했으면 `visibility: user_provided`로 구분해야 합니다. `MUST`
10. 날개와 꼬리와 추가 팔 같은 부위의 현재 자세는 고정 인간 관절 이름에 끼워 맞추지 말고 부위를 식별할 수 있는 관절점과 연결선을 추가해야 합니다. `MUST`
11. 앞뒤 관계는 필요한 두 대상 사이의 관계만 `depth_relations`에 기록해야 합니다. 모든 부위를 하나의 선형 순서로 억지로 정렬하면 안 됩니다. `MUST`
12. 접지 하중 비율을 모두 기록하면 하중을 받는 접점의 `weight_share` 합은 `1.0`이어야 합니다. `MUST`
13. 자세를 자연어로 길게 다시 묘사하거나 구조화 값을 자유문장으로 반복하면 안 됩니다. `MUST`
14. 다른 신체 구조에서 자세 의미가 깨지는 조건만 `compatibility.incompatible_conditions`에 짧게 기록할 수 있습니다. `MAY`
15. 작성·검토 상태, RI 연결, 조립 결과와 Preview의 통과·실패 상태는 MPD가 아니라 Run 기록에 둬야 합니다. `MUST`
16. `composition.pose_subject_id`는 자세를 적용할 `composition.subjects` 항목을 가리켜야 합니다. `MUST`
17. 다른 피사체는 구도상 경계만 기록할 수 있지만 자세를 추정해 넣으면 안 됩니다. `MUST`

## 좌표 규칙

- `pose.frame.crop_box_normalized`는 원본 Reference 전체를 왼쪽 위 `(0.00, 0.00)`, 오른쪽 아래 `(1.00, 1.00)`로 둔 crop입니다.
- `pose_frame`은 이 crop의 왼쪽 위를 `(0.00, 0.00)`, 오른쪽 아래를 `(1.00, 1.00)`로 둡니다.
- `landmarks[].position`, `center_of_mass_normalized`, `ground_line_y`는 모두 `pose_frame` 좌표입니다.
- `composition.subjects[].bbox`는 최종 캔버스 좌표이며, `pose_subject_id`가 가리키는 bbox 안에 `pose_frame` 전체를 배치합니다.
- `depth_relations`의 `nearer_subject_id`는 카메라에 더 가까운 대상입니다.

## YAML 산출 규격

<!-- assetprompter-schema-root -->
```yaml
format: assetprompter_mpd
schema_version: "0.4"
id: "{mpd_id}"
type: pose
version: 1
name: "{display_name}"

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
```

## Reference 규격

Reference는 `image_number` 순서대로 첨부합니다. 작업자는 각 이미지가 MPD의 몇 번째 Reference인지 바로 확인할 수 있어야 합니다.

<!-- assetprompter-schema-path: references[] -->
```yaml
- image_number: 1
  id: "{reference_id}"
  path: "{project_relative_path_or_url}"
  sha256: "{sha256}"
  role: pose_visual_source
  copy_scope: [pose_silhouette, joint_layout, orientation, weight, contact]
  ignore_scope: [character_identity, hairstyle, costume, body_proportion, expression, style, background]
```

수동 대화에 첨부한 파일의 경로나 SHA-256을 모델이 알 수 없으면 Draft에서 `path`와 `sha256`을 `null`로 둘 수 있습니다. 값을 만들어 내면 안 됩니다. `MUST`

## 관절점 규격

기본 사람형에는 `head_top`, `chin`, `neck_base`, `left_shoulder`, `right_shoulder`, `left_elbow`, `right_elbow`, `left_wrist`, `right_wrist`, `left_hand_tip`, `right_hand_tip`, `ribcage_center`, `pelvis_center`, `left_hip`, `right_hip`, `left_knee`, `right_knee`, `left_ankle`, `right_ankle`, `left_heel`, `right_heel`, `left_toe`, `right_toe`를 우선 사용합니다.

기본 목록에 없는 부위는 `left_upper_wing_tip`, `tail_mid_01`, `extra_left_elbow_02`처럼 대상과 좌우와 순서를 구분할 수 있는 ID를 만듭니다. 같은 부위를 가리키는 이름을 여러 개 만들면 안 됩니다. `MUST`

<!-- assetprompter-schema-path: pose.landmarks[] -->
```yaml
- id: left_shoulder
  anatomical_side: left
  position: {x: 0.42, y: 0.19}
  visibility: observed
```

- `anatomical_side`: `left`, `right`, `center`, `none`, `unknown` 중 하나를 씁니다.
- `visibility`: `observed`, `user_provided`, `occluded`, `out_of_frame`, `unknown` 중 하나를 씁니다.
- `observed`와 `user_provided`에는 x와 y가 모두 있어야 합니다.
- 나머지 상태에서는 x와 y를 모두 `null`로 둡니다.

## 연결선 규격

연결선은 수치 골격을 그릴 때 실제로 이어야 하는 관절점 두 개만 연결합니다. Reference에 없는 뼈나 부착점을 추정해 만들면 안 됩니다. `MUST`

<!-- assetprompter-schema-path: pose.connections[] -->
```yaml
- id: left_upper_arm
  from_landmark_id: left_shoulder
  to_landmark_id: left_elbow
```

## 앞뒤 관계 규격

<!-- assetprompter-schema-path: pose.depth_relations[] -->
```yaml
- nearer_subject_id: left_forearm
  farther_subject_id: torso
```

대상 ID는 관절점이나 연결선, Reference에서 식별할 수 있는 신체 부위를 가리킬 수 있습니다. 서로 순환하는 앞뒤 관계를 만들면 안 됩니다. `MUST`

## 접지와 하중 규격

<!-- assetprompter-schema-path: pose.ground_contacts[] -->
```yaml
- subject_id: left_foot
  contact_landmark_ids: [left_heel, left_toe]
  contact_type: full_sole
  bears_weight: true
  weight_share: 0.60
```

- `contact_type`: `full_sole`, `heel`, `toe`, `point`, `surface`, `unknown` 중 하나를 씁니다.
- 하중 비율을 판독할 수 없으면 `weight_share: null`로 둡니다.
- 하중을 받지 않으면 `bears_weight: false`, `weight_share: 0` 또는 `null`로 둡니다.

## 방향 규격

손과 발뿐 아니라 방향이 자주 뒤집히는 날개면이나 꼬리 끝에도 사용할 수 있습니다.

<!-- assetprompter-schema-path: pose.orientations[] -->
```yaml
- subject_id: left_hand
  facing: inward
```

`facing`은 `forward`, `backward`, `inward`, `outward`, `up`, `down`, `toward_camera`, `away_from_camera`, `unknown` 중 하나를 씁니다.

## 화면 구도 규격

캔버스와 피사체 배치 좌표는 최종 화면의 왼쪽 위를 `(0.00, 0.00)`, 오른쪽 아래를 `(1.00, 1.00)`로 둡니다. Pose 관절 좌표와 다른 좌표계입니다. `MUST`

<!-- assetprompter-schema-path: composition.subjects[] -->
```yaml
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
```

- `bbox`는 피사체가 최종 화면에서 차지할 경계입니다.
- `center`는 `bbox` 중심과 x, y 각각 `0.005` 이내로 맞아야 합니다. `MUST`
- `pose_subject_id`가 가리키는 피사체 bbox에 중립 마네킹을 배치합니다.
- `crop`은 화면 경계로 잘리는 비율입니다. 확인할 수 없으면 `unknowns`에 남깁니다.
- `lead_room`, `headroom`, `footroom`을 확인할 수 없으면 `null`로 둡니다.

<!-- assetprompter-schema-path: composition.anchors[] -->
```yaml
- id: anchor_01
  kind: focal_point
  x: 0.50
  y: 0.33
  relation: "subject_01 head"
```

지평선이 보이지 않으면 `visible: false`, `y: null`로 둡니다. 렌즈 초점거리처럼 Reference에서 확인할 수 없는 값은 이 MPD에 추가하지 않습니다.

## 근거 규격

<!-- assetprompter-schema-path: evidence[] -->
```yaml
- path: pose.landmarks[0].position
  state: measured
  source_reference_ids: ["{reference_id}"]
  confidence: high
  note: "어깨 중심을 원본 crop에서 측정"
```

`state`는 `measured`, `user_provided`, `unmeasurable` 중 하나를 씁니다.

## 미확정 값 규격

<!-- assetprompter-schema-path: unknowns[] -->
```yaml
- paths: ["{yaml_path}"]
  reason: "{reason}"
```

## 출력 전 점검

- Pose가 한 사람과 한 순간만 설명하는지 확인합니다.
- Reference가 `image_number` 순서와 실제 첨부 순서가 같은지 확인합니다.
- crop이 자세 전체와 접지점을 자르지 않는지 확인합니다.
- 모든 좌우가 해부학적 좌우인지 확인합니다.
- `pose_frame` 좌표와 `composition`의 최종 화면 좌표가 섞이지 않았는지 확인합니다.
- 캔버스 종횡비가 양수인지, 모든 피사체 bbox가 화면 안인지 확인합니다.
- `pose_subject_id`가 실제 피사체 ID를 가리키는지 확인합니다.
- 피사체 center가 bbox 중심과 맞는지 확인합니다.
- 관절점과 무게 중심과 접지점 좌표가 `0.00`부터 `1.00` 안인지 확인합니다.
- 가려진 관절에 추정 좌표를 넣지 않았는지 확인합니다.
- 연결선이 존재하는 관절점 ID만 사용하는지 확인합니다.
- 날개와 꼬리와 추가 팔의 현재 자세를 기록할 수 있는 관절점과 연결선이 있는지 확인합니다.
- 앞뒤 관계에 순환이 없는지 확인합니다.
- 하중 비율을 모두 적었으면 합계가 `1.0`인지 확인합니다.
- 얼굴과 헤어와 의상과 체형과 표정과 화풍을 기록하지 않았는지 확인합니다.
- 작성·검토 상태와 RI 후보 상태가 MPD에 섞이지 않았는지 확인합니다.
