# Style MPD Authoring Template 0.3

## 목적

Style Reference를 표현 방식의 시각 정보 본체로 연결하고, 각 Reference에서 가져올 범위와 적용 우선순위만 YAML로 기록합니다.

Style MPD는 특정 인물이나 사물과 장면을 설명하지 않습니다. 같은 표현 방식을 다른 Character, Costume, Pose와 Composition에 재사용할 수 있어야 합니다.

## 작성 규칙

1. Style MPD 1개는 함께 적용할 수 있는 표현 체계 하나만 묶어야 합니다. `MUST`
2. Reference는 실제 첨부 순서대로 정렬하고 `image_number`를 1부터 빠짐없이 붙여야 합니다. `MUST`
3. 선, 형태 단순화, 채색, 명암, 팔레트, 재질 표현과 표면 질감 중 각 Reference가 담당하는 범위를 `copy_scope`로 기록해야 합니다. `MUST`
4. 같은 범위를 여러 Reference가 담당하면 작은 `priority` 값의 Reference가 최종 권위를 갖고, 큰 값의 Reference는 보조 자료로만 사용됩니다. 우선순위를 생략하거나 중복하면 안 됩니다. `MUST`
5. 원본 전체가 아니라 일부만 Style 근거로 사용할 때는 `crop_box_normalized`로 범위를 잘라야 합니다. `MUST`
6. 캐릭터 정체성, 헤어, 의상 디자인, 사물 정체성, 표정, 자세, 구도, 배경 내용과 서사는 Style 정보로 가져오면 안 됩니다. `MUST`
7. 작가나 작품 이름을 생성 지시로 대신하면 안 됩니다. 실제 Reference 이미지와 사용 가능한 범위를 연결해야 합니다. `MUST`
8. Reference의 선과 색과 질감을 자연어로 길게 다시 묘사하면 안 됩니다. `MUST`
9. `required_consistency`에는 결과 전체에서 같아야 하는 표현 범위를, `optional_scopes`에는 대상에 따라 생략할 수 있는 범위를 기록해야 합니다. 두 목록은 겹치면 안 됩니다. `MUST`
10. `required_consistency`와 `optional_scopes`에 넣은 범위는 적어도 한 Reference의 `copy_scope`에 있어야 합니다. `MUST`
11. 출처와 사용 범위를 확인하지 못했으면 값을 만들지 말고 `unknowns`에 남겨야 합니다. `MUST`
12. 작성·검토 상태, RI 연결, 조립 결과, Calibration Preview와 승인 상태는 MPD가 아니라 Run 기록에 둬야 합니다. `MUST`

## 지원하는 Style 범위

- `linework`: 선의 사용 방식
- `shape_simplification`: 형태를 단순화하거나 분할하는 방식
- `coloring`: 색을 놓고 섞는 방식
- `shading`: 명암과 광량을 표현하는 방식
- `palette`: 색 조합과 색역
- `material_rendering`: 재질을 구분해 표현하는 방식
- `surface_texture`: 붓결, 입자와 표면 질감

목록에 없는 내용은 Style 범위로 새로 만들지 않습니다. 새 범위가 반복해서 필요하면 Template 개정 여부를 먼저 검토합니다.

## YAML 산출 규격

<!-- assetprompter-schema-root -->
```yaml
format: assetprompter_mpd
schema_version: "0.3"
id: "{mpd_id}"
type: style
version: 1
name: "{display_name}"

references: []

application:
  merge_policy: scoped
  required_consistency: []
  optional_scopes: []

evidence: []
unknowns: []
```

## Reference 규격

Reference는 `image_number` 순서대로 첨부합니다. `crop_box_normalized`는 원본 이미지의 왼쪽 위를 `(0.00, 0.00)`, 오른쪽 아래를 `(1.00, 1.00)`로 둡니다.

<!-- assetprompter-schema-path: references[] -->
```yaml
- image_number: 1
  id: "{reference_id}"
  path: "{project_relative_path_or_url}"
  sha256: "{sha256}"
  role: style_visual_source
  usage_scope: "{allowed_usage}"
  crop_box_normalized: {x: 0.00, y: 0.00, width: 1.00, height: 1.00}
  copy_scope: [linework, coloring, shading]
  priority: 1
```

수동 대화에 첨부한 파일의 경로나 SHA-256을 모델이 알 수 없으면 Draft에서 `path`와 `sha256`을 `null`로 둘 수 있습니다. 출처나 사용 범위를 확인하지 못했다면 `usage_scope`를 지어내지 말고 `null`로 둔 뒤 `unknowns`에 이유를 남깁니다. `MUST`

## 근거 규격

<!-- assetprompter-schema-path: evidence[] -->
```yaml
- path: references[0].copy_scope
  state: observed
  source_reference_ids: ["{reference_id}"]
  confidence: high
  note: null
```

- `state`: `observed`, `user_provided`, `unmeasurable` 중 하나를 씁니다.
- 작품명과 작가명은 출처 확인 근거가 될 수 있지만 표현 방식을 대신하는 생성 지시로 사용하지 않습니다.

## 미확정 값 규격

<!-- assetprompter-schema-path: unknowns[] -->
```yaml
- paths: ["{yaml_path}"]
  reason: "{reason}"
```

## 출력 전 점검

- Style MPD가 함께 적용할 수 있는 표현 체계 하나만 다루는지 확인합니다.
- Reference가 실제 첨부 순서와 같은지 확인합니다.
- 모든 crop이 원본 안의 유효한 영역인지 확인합니다.
- `copy_scope`가 지원하는 Style 범위만 사용하는지 확인합니다.
- 같은 범위가 겹칠 때 `priority`로 적용 순서를 판정할 수 있는지 확인합니다.
- 필수와 선택 적용 범위가 서로 겹치지 않는지 확인합니다.
- 특정 인물, 의상, 사물, 자세, 구도와 장면 내용이 Style 조건으로 섞이지 않았는지 확인합니다.
- Reference의 시각 정보를 장문으로 중복 묘사하지 않았는지 확인합니다.
- 출처와 사용 범위를 확인하지 못한 값을 사실처럼 적지 않았는지 확인합니다.
- 작성·검토 상태와 RI 또는 Preview 상태가 MPD에 섞이지 않았는지 확인합니다.
