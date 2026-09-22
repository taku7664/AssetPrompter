# Expression MPD Authoring Template 0.2

## 목적

표정 Reference 한 장을 Expression MPD 하나에 연결하고, 이미지 자체만으로 전달하기 어려운 적용 조건만 YAML로 기록합니다. MPD가 표정 이미지를 자연어로 다시 묘사하지 않습니다.

## 핵심 계약

- 원본 표정 Reference 1장에 Expression MPD 1개를 만듭니다. `MUST`
- Expression MPD 1개는 표정 1개만 가리킵니다. `MUST`
- 채택한 Expression RI도 MPD마다 1장만 연결합니다. `MUST`
- 표정의 모양과 세부 굴곡은 Reference와 RI가 전달합니다. `MUST`
- 후보 이미지와 Contact Sheet는 Run에만 기록합니다. `MUST`

## 자연어를 쓰는 범위

자연어는 `name`, 짧은 판별용 `label`, 이미지로 보이지 않는 금지 조건에만 사용합니다. 눈썹과 눈꺼풀과 입 모양을 문장으로 다시 풀어 쓰지 않습니다.

## 작성 규칙

1. `source_reference`에는 이미지 한 장만 연결해야 합니다. `MUST`
2. `selected_ri_id`에는 채택한 이미지 한 장만 연결해야 합니다. `MUST`
3. `intensity`는 사용자가 직접 지정했거나 비교 기준이 있을 때만 `0.00`부터 `1.00` 사이 숫자로 기록합니다. 그 밖에는 `null`로 둡니다. `MUST`
4. 좌우 비대칭, 시선 대상, 입 안 노출처럼 생성기가 자주 바꾸는 항목만 구조화합니다. `MUST`
5. 얼굴 골격과 기본 눈 모양과 피부톤과 헤어와 의상은 기록하면 안 됩니다. `MUST`
6. Reference에 없는 얼굴 변형은 `forbidden_changes`로 막습니다. `MUST`
7. 비슷한 표정과 구분해야 할 때만 `distinguish_from`에 다른 MPD와 판별 부위를 적습니다. `SHOULD`

## YAML 산출 규격

```yaml
format: assetprompter_mpd
schema_version: "0.2"
id: "{mpd_id}"
type: expression
version: 1
name: "{display_name}"

review:
  status: draft
  reviewed_by: null
  reviewed_at: null

source_reference:
  id: "{reference_id}"
  path: "{project_relative_path}"
  sha256: "{sha256}"
  role: canonical_expression_source
  copy_scope: [facial_expression]
  ignore_scope: [face_identity, hairstyle, costume, body_proportion, pose, style, background]

ri_binding:
  cardinality: one
  selected_ri_id: null

authority_scope:
  authoritative: [facial_expression]
  non_authoritative: [face_identity, hairstyle, costume, body_proportion, pose, style, background]

expression:
  label: ""
  intensity: null
  asymmetry:
    present: null
    dominant_anatomical_side: null
  gaze:
    preserve_from_reference: true
    target: null
  mouth_interior:
    teeth_visibility: null
    tongue_visibility: null

forbidden_changes:
  - face_width
  - jaw_shape
  - eye_spacing
  - nose_shape
  - ear_shape

distinguish_from: []
unknowns: []
notes: []
```

## 출력 전 점검

- `source_reference`가 정확히 한 장인지 확인합니다.
- 한 MPD에 표정이 하나뿐인지 확인합니다.
- Reference를 보지 않아도 될 정도로 표정을 장문 묘사하지 않았는지 확인합니다.
- Character 정보가 Expression 권위 범위에 들어가지 않았는지 확인합니다.
- `ri_binding.selected_ri_id`가 있다면 한 개뿐인지 확인합니다.
- YAML 밖의 설명문을 `.mpd` 파일에 넣지 않았는지 확인합니다.
