# Character MPD Authoring Template 0.2 draft

## 목적

원본 이미지와 사용자가 제공한 설명에서 캐릭터의 신체 정체성을 판독하여 YAML 형식의 Character MPD를 작성합니다.

이 Template은 의상과 무기와 장신구를 판독하지 않습니다. 해당 정보는 이후 Costume and Props MPD에서 다룹니다.

## 규칙 강도

- `MUST`: 산출물 호환성이나 근거 구분을 위해 반드시 지킵니다.
- `SHOULD`: 특별한 이유가 없으면 지킵니다. 따르지 않았다면 판독 기록에 이유를 남깁니다.
- `MAY`: 자료가 충분하고 작업에 도움이 될 때 사용합니다.

## 입력

- 원본 이미지 1장 이상
- 시스템이 정한 MPD ID와 표시 이름과 버전
- 각 원본 이미지의 Reference ID와 프로젝트 상대 경로와 SHA-256
- 사용자가 추가로 제공한 설명

시스템 메타데이터는 입력값을 그대로 사용해야 합니다. 작성자는 ID와 버전과 Reference ID를 새로 만들거나 바꾸면 안 됩니다.

## 작성 규칙

1. 산출물은 YAML 문법을 따르는 단일 `.mpd` 파일이어야 합니다. `MUST`
2. 사용자나 설정 자료가 제공한 연령 분류와 얼굴과 눈과 헤어와 피부와 체형과 신체 표식만 기록해야 합니다. `MUST`
3. 의상과 무기와 장신구와 배경과 조명과 포즈와 표정은 Character MPD에서 제외해야 합니다. `MUST`
4. 이미지에서 직접 확인한 값과 사용자가 제공한 값과 생성 과정에서 추론한 값을 구분해야 합니다. `MUST`
5. 확인하지 못한 필수 값은 `unknown`으로 적고 `unknowns`에 필드 경로와 이유와 생성 정책을 기록해야 합니다. `MUST`
6. 초기 MPD 작성에서도 RI 생성에 필요한 값은 원본의 전신 실루엣과 관절 위치를 근거로 보수적으로 추론할 수 있습니다. 이 값은 `inferred`와 `pending`으로 기록하고 관찰값처럼 표현하면 안 됩니다. `MUST`
7. 해부학적 좌우와 화면의 좌우를 구분해야 합니다. 판단할 수 없으면 `unknown`으로 남겨야 합니다. `MUST`
8. 머리를 묶은 구조는 헤어 형태로 기록할 수 있습니다. 머리핀과 리본과 장식은 기록하지 않아야 합니다. `MUST`
9. 옷에 가려진 체형은 보이는 실루엣보다 구체적으로 단정하지 않아야 합니다. 다만 머리 대비 전체 키, 어깨 폭, 허리 위치, 팔다리 길이와 굵기, 관절 위치처럼 원본 실루엣이 뒷받침하는 값은 보수적으로 추론할 수 있습니다. `MUST`
10. 의상 실루엣에서 추론한 값에는 의상이 판단에 미친 영향과 확신도를 기록해야 합니다. 정확한 가슴과 골반 윤곽처럼 의상과 분리할 수 없는 값은 `unknown`으로 남기거나 사용자 가이드를 받아야 합니다. `MUST`
11. 동일 캐릭터 여부를 판별하는 데 중요한 특징만 `hard_constraints`에 기록해야 합니다. `SHOULD`
12. 위치와 수량과 좌우가 중요한 신체 특징만 `spatial_constraints`에 기록해야 합니다. `SHOULD`
13. 자연어 값은 이미지에서 확인할 수 있는 수준으로 짧고 구체적으로 작성해야 합니다. `SHOULD`
14. `declared_age_group`은 사용자나 설정 자료가 명시한 값만 기록해야 합니다. 얼굴과 키와 머리 대 신체 비율과 가슴과 골반을 보고 연령을 추정하면 안 됩니다. `MUST`
15. `declared_age_group`을 근거로 관찰된 체형을 바꾸거나 보정하면 안 됩니다. `MUST`
16. 신체 비율을 후속 이미지에 전달하려면 `proportion_guide`에 등신과 주요 기준점의 높이를 기록해야 합니다. 기준점 높이는 정수 백분율 또는 `0.00`부터 `1.00`까지의 정규화 값으로 기록합니다. `MUST`
17. 비율값을 이미지에서 측정했다면 측정 대상 Reference와 오차 가능성을 근거 기록에 남겨야 합니다. 확인할 수 없는 값에 임의의 정밀도를 부여하면 안 됩니다. `MUST`
18. 사용자가 신체 윤곽이나 관절 가이드를 제공했다면 해당 자료를 `user_body_guide`로 연결하고, 여기서 측정한 값은 원본 관찰값과 구분해야 합니다. `MUST`

## 허용 값

`evidence.state`

- `observed`: 원본 이미지에서 직접 확인했습니다.
- `user_provided`: 사용자가 설명으로 제공했습니다.
- `inferred`: 생성 과정에서 새로 설계했습니다.
- `unknown`: 현재 자료로 확인하지 못했습니다.

`evidence.acceptance`

- `not_required`: 원본이나 사용자 설명에서 확인한 정보입니다.
- `pending`: 생성된 정보이며 사용자가 아직 판단하지 않았습니다.
- `accepted`: 사용자가 생성된 정보를 채택했습니다.
- `rejected`: 사용자가 생성된 정보를 거절했습니다.

`confidence`

- `high`
- `medium`
- `low`

`unknowns.generation_policy`

- `infer_conservatively`: 확인한 형태를 단순하게 이어서 만듭니다.
- `design_freely`: 사용자가 새 디자인을 허용합니다.
- `omit_if_possible`: 없어도 되는 요소는 추가하지 않습니다.

`anatomical_side`

- `left`
- `right`
- `center`
- `bilateral`
- `unknown`

## YAML 산출 규격

```yaml
format: assetprompter_mpd
schema_version: "0.2-draft"
id: "{mpd_id}"
type: character
version: 1
name: "{display_name}"

review:
  status: draft
  reviewed_by: null
  reviewed_at: null

references:
  - id: "{reference_id}"
    path: "{project_relative_path}"
    sha256: "{sha256}"
    role: source_character
    observed_views: []
    annotation_languages: []

identity:
  declared_age_group: "unknown"
  summary: ""

  face:
    shape: ""
    skin:
      tone: ""
      markings: []
    eyes:
      color: ""
      shape: ""
      iris_details: null
    eyebrows: null
    nose: null
    mouth: null
    ears: null
    distinctive_features: []

  hair:
    color: ""
    length: ""
    texture: ""
    silhouette: ""
    bangs: null
    face_framing_strands: null
    tied_sections: null
    rear_arrangement: null

  body:
    proportion: ""
    build: ""
    height_impression: null
    limb_proportion: null
    shoulder_waist_hip_balance: null
    torso_contour: null
    hip_contour: null
    proportion_guide:
      source_reference_id: null
      head_count: null
      landmarks_normalized:
        crown: 0.00
        chin: null
        shoulder_line: null
        waist_line: null
        crotch_line: null
        knee_line: null
        ankle_line: null
        sole: 1.00
      width_relationships:
        shoulder_to_head: null
        waist_to_head: null
        hip_to_head: null
    skin_markings: "unknown"
    distinctive_features: []

spatial_constraints: []

hard_constraints:
  - scope: identity
    value: ""

soft_constraints: []

evidence:
  - path: "identity.face.shape"
    state: observed
    source_reference_ids:
      - "{reference_id}"
    confidence: high
    acceptance: not_required
    note: null

unknowns: []

notes: []
```

## 리스트 항목 규격

`spatial_constraints`

```yaml
- scope: body
  subject: "{feature_name}"
  count: 1
  anatomical_side: right
  anchor: "{body_anchor}"
  relative_position: "{position_description}"
  symmetry_allowed: false
```

`hard_constraints`와 `soft_constraints`

```yaml
- scope: hair
  value: "{constraint}"
```

`evidence`

```yaml
- path: "identity.hair.color"
  state: observed
  source_reference_ids:
    - "{reference_id}"
  confidence: high
  acceptance: not_required
  note: null
```

`unknowns`

```yaml
- path: "identity.hair.rear_arrangement"
  reason: "후면 자료가 없어 확인할 수 없음"
  generation_policy: infer_conservatively
  review_required: true
```

## 출력 전 점검

- 시스템 메타데이터가 모두 있는지 확인합니다.
- 모든 Reference에 경로와 SHA-256이 있는지 확인합니다.
- Character 범위 밖의 의상과 무기와 장신구가 들어가지 않았는지 확인합니다.
- 필수 필드에 값 또는 `unknown`이 있는지 확인합니다.
- `unknown` 필드마다 `unknowns` 항목이 있는지 확인합니다.
- 모든 핵심 값의 근거와 확신도를 추적할 수 있는지 확인합니다.
- 보이지 않는 정보를 관찰 사실처럼 적지 않았는지 확인합니다.
- 원본의 전신 실루엣과 관절 위치에서 얻을 수 있는 비율 정보를 빠뜨리지 않았는지 확인합니다.
- 등신과 주요 신체 기준점이 `proportion_guide`에 들어 있고 값의 출처와 오차 가능성을 추적할 수 있는지 확인합니다.
- 의상에 가린 체형을 추론했다면 `inferred`, `pending`, 확신도와 의상의 영향을 기록했는지 확인합니다.
- YAML 밖의 설명문을 `.mpd` 파일에 넣지 않았는지 확인합니다.
