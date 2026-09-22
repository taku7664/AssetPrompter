# Character MPD Authoring Template 0.4

## 목적

원본 Reference를 캐릭터의 시각 정체성에 직접 연결하고, 이미지 생성기가 자주 놓치는 체형 수치와 신체 특징의 개수·좌우·위치만 YAML로 기록합니다. MPD가 얼굴과 헤어를 장문으로 다시 묘사하지 않습니다.

Character MPD는 의상과 무기와 장신구를 기록하지 않습니다.

## 작성 규칙

1. 원본 Reference는 얼굴과 눈과 헤어와 피부의 시각 정보 본체입니다. `MUST`
2. 얼굴형과 눈 모양과 헤어 실루엣과 색을 자연어로 길게 다시 묘사하면 안 됩니다. `MUST`
3. 사용자나 설정 자료가 제공한 연령 분류, 체형 수치, 신체 표식, 개수와 좌우와 위치가 중요한 특징만 구조화합니다. `MUST`
4. 의상과 무기와 장신구와 배경과 조명과 포즈와 표정은 제외해야 합니다. `MUST`
5. 직접 관찰한 값과 사용자 제공값과 간접 계산값을 구분해야 합니다. `MUST`
6. 확인하지 못한 값은 `null`로 두고 `unknowns`에 이유를 기록해야 합니다. `MUST`
7. 해부학적 좌우와 화면의 좌우를 구분해야 합니다. `MUST`
8. `declared_age_group`은 사용자나 설정 자료가 명시한 값만 기록해야 하며 체형을 보고 추정하면 안 됩니다. `MUST`
9. 연령 분류를 근거로 관찰된 체형을 바꾸면 안 됩니다. `MUST`
10. 옷에 가려진 체형은 보이는 실루엣보다 구체적으로 단정하면 안 됩니다. `MUST`
11. 사용자 신체 가이드가 있으면 원본 Reference와 별도 역할로 연결해야 합니다. `MUST`
12. 세로와 가로 비율은 아래 측정 기준에 따라 숫자로 기록해야 합니다. `MUST`

## 신체 비율 측정 규칙

- 세로 위치는 `skull_crown`을 `0.00`, 맨발의 발바닥을 `1.00`으로 둡니다.
- `head_count`는 전신 높이를 두개골 윗점부터 턱까지 길이로 나눈 값입니다.
- 가로 너비는 머리카락과 귀를 제외한 두개골 최대 너비를 `1.0`으로 둡니다.
- `shoulder_breadth`는 양쪽 어깨뼈 끝 사이의 전체 너비입니다. 팔과 의상과 갑옷은 포함하지 않습니다.
- 목과 흉곽과 허리와 골반도 정면에서 본 전체 너비입니다.
- `shoulder_slope_degrees`는 목 밑점에서 어깨뼈 끝으로 내려가는 선과 수평선 사이의 각도입니다.
- 옷이나 자세 때문에 잴 수 없으면 숫자를 만들지 않고 `null`로 둡니다.

## YAML 산출 규격

```yaml
format: assetprompter_mpd
schema_version: "0.4"
id: "{mpd_id}"
type: character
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
  authoritative: [character_visual_identity, body_proportions, body_feature_location]
  non_authoritative: [costume, equipment, accessories, expression, pose, style, composition, background]

identity:
  declared_age_group: unknown
  visual_source_ids: []
  body:
    proportion_guide:
      source_reference_ids: []
      measurement_basis: orthographic_neutral_stance
      head_count: null
      landmarks_normalized:
        skull_crown: 0.00
        chin: null
        shoulder_line: null
        elbow_line: null
        wrist_line: null
        fingertip_line: null
        waist_line: null
        crotch_line: null
        knee_line: null
        ankle_line: null
        sole: 1.00
      widths_in_skull_widths:
        measurement_basis: full_width_divided_by_skull_width
        head_width: 1.00
        neck_width: null
        shoulder_breadth: null
        ribcage_width: null
        waist_width: null
        hip_width: null
        upper_arm_width: null
        thigh_width: null
        calf_width: null
      shoulder_slope_degrees:
        left: null
        right: null
      depths_in_skull_widths:
        torso_depth: null
        hip_depth: null
  located_features: []

hard_constraints: []
evidence: []
unknowns: []
notes: []
```

## Reference 규격

```yaml
- id: "{reference_id}"
  path: "{project_relative_path}"
  sha256: "{sha256}"
  role: character_visual_source
  observed_views: [front]
  copy_scope: [face, eyes, hair, skin, visible_body]
  ignore_scope: [costume, equipment, accessories, expression, pose, style, background]
```

사용자가 그린 체형선이나 관절선은 `role: user_body_guide`로 따로 연결합니다.

## 위치 특징 규격

타투, 흉터, 점, 비대칭 헤어 묶음처럼 수량과 좌우와 위치가 중요한 특징에만 사용합니다.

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

```yaml
- path: identity.body.proportion_guide.widths_in_skull_widths.shoulder_breadth
  state: inferred
  source_reference_ids: ["{reference_id}"]
  confidence: medium
  acceptance: pending
  note: "의상 바깥선이 아닌 사용자가 표시한 신체선에서 측정"
```

## 출력 전 점검

- 모든 Reference에 경로와 SHA-256과 역할이 있는지 확인합니다.
- 얼굴과 헤어를 자연어로 중복 묘사하지 않았는지 확인합니다.
- 의상과 무기와 장신구가 들어가지 않았는지 확인합니다.
- `head_count`와 모든 비율값이 숫자 또는 `null`인지 확인합니다.
- 가로 비율이 두개골 너비 기준 전체 너비인지 확인합니다.
- 어깨 너비에 팔과 의상과 갑옷이 포함되지 않았는지 확인합니다.
- 간접 계산값에 근거와 확신도와 승인 상태가 있는지 확인합니다.
- 확인하지 못한 값을 관찰 사실처럼 적지 않았는지 확인합니다.
