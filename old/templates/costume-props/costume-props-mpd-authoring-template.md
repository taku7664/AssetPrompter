# Costume & Props MPD Authoring Template 0.6

## 목적

함께 착용하거나 사용하는 의상·장비·액세서리·소품 한 세트를 Reference에 직접 연결하고, 이미지 생성기가 자주 틀리는 수량과 해부학적 좌우, 레이어 관계, 사용자가 알려 준 숨은 결합, 상호 배타적 변형과 소품 사용 관계만 YAML로 기록합니다.

Reference가 형태·색·재질·문양·봉제선과 눈에 보이는 착장 관계를 전달합니다. MPD는 이를 긴 자연어로 다시 묘사하지 않습니다.

## 변경 관계

이 문서는 MPD 0.5를 갱신합니다. 0.5의 수량·좌우·숨은 결합 규격은 유지하되 `review`, `ri_binding`, `authority_scope`, `ri_plan`과 RI 산출물 상태를 MPD에서 제거합니다. 이 정보는 Run과 Result Review에서 관리합니다. `authoring_input_image_number`는 `image_number`로 바꾸고 각 Reference에 고정 `id`를 추가합니다.

## 범위

포함: 의류, 갑옷, 신발, 장갑, 장신구, 착용 장비, 휴대 소품, 무기

제외: 얼굴, 눈, 피부, 헤어, 신체 비율, 표정, 자세, 화풍, 배경, 신체에 고정된 날개·꼬리·뿔·추가 팔·의수

교체하거나 벗을 수 있는 외장 장비만 Costume & Props에 넣습니다. 신체에 고정된 부위는 Character에서 다룹니다.

## 작성 규칙

1. Costume & Props MPD 한 개는 동시에 착용하거나 사용하는 한 세트만 설명해야 합니다. `MUST`
2. 함께 쓰지 않는 의상 변형은 별도 MPD로 나눠야 합니다. `MUST`
3. `mpd_number`는 양의 정수여야 하며 여러 MPD를 함께 사용할 때 이 번호순으로 정렬해야 합니다. `MUST`
4. `references`는 MPD 작성 Run에 실제로 첨부하는 이미지 순서대로 기록해야 합니다. `MUST`
5. `image_number`는 1부터 시작해야 하며 같은 MPD 안에서 중복되면 안 됩니다. `MUST`
6. 외부 모델용 Prompt에서는 파일명이나 내부 ID 대신 `N번째 이미지`라고 가리켜야 합니다. `MUST`
7. Reference에서 보이는 형태·색·재질·문양·봉제선과 착장 관계를 자연어로 길게 다시 묘사하면 안 됩니다. `MUST`
8. `clarifications`에는 생성기가 자주 틀리는 수량, 해부학적 좌우, 레이어 관계, 사용자가 알려 준 숨은 결합, 상호 배타적 변형과 소품 사용 관계만 기록해야 합니다. `MUST`
9. 한쪽에만 있는 부품을 반대편에 복제하거나 실제 한 개인 부품을 한 쌍으로 기록하면 안 됩니다. `MUST`
10. 해부학적 좌우와 화면의 좌우를 구분해야 합니다. `MUST`
11. 이미지에서 보이지 않는 구조를 사용자가 정하지 않았다면 값을 만들지 말고 `unknowns`에 남겨야 합니다. `MUST`
12. 직접 관찰한 사실, 사용자 제공값, 추정값과 확인 불가 값을 구분해야 합니다. `MUST`
13. 몸에 고정된 신체 부위인지 착탈식 장비인지 확정할 수 없으면 어느 한쪽으로 단정하지 말고 `unknowns`에 남겨야 합니다. `MUST`
14. 얼굴과 체형과 자세에서 생긴 정보를 Costume & Props의 권위 정보로 기록하면 안 됩니다. `MUST`
15. 같은 사실을 Reference의 자연어 재묘사와 `clarifications`에 중복해서 기록하면 안 됩니다. `MUST`
16. RI나 생성 Preview에서 새로 생긴 디자인을 MPD로 역수입하면 안 됩니다. `MUST`
17. MPD에는 목표 명세와 작성 근거만 기록해야 합니다. 작성·검토 상태, RI 선택, Preview와 결과 판정, 출력 해시는 별도 Run과 Result Review에서 관리합니다. `MUST`

## 보완 정보 선택 기준

`clarifications`는 Reference만으로 생성기가 잘못 읽을 가능성이 높고, 틀렸을 때 의상 구조가 달라지는 사실에만 사용합니다.

- `count`: 부품이나 소품의 정확한 총개수
- `anatomical_side`: 한쪽에만 있는 부품의 해부학적 좌우
- `count_and_side`: 총개수와 해부학적 좌우를 함께 고정
- `layer_relation`: Reference에서 겹침 순서를 혼동하기 쉬운 두 부품의 위아래 관계
- `hidden_attachment`: Reference에서 보이지 않지만 사용자가 알려 준 결합
- `mutually_exclusive_variant`: 함께 착용하지 않는 변형
- `prop_relationship`: 들기, 착용하기, 걸기처럼 소품과 신체 또는 의상의 사용 관계
- `material`: Reference가 애매하고 사용자가 재질을 확정한 경우
- `color`: Reference가 애매하고 사용자가 색을 확정한 경우

보이는 디자인을 전부 항목으로 옮기지 않습니다. Reference가 충분히 전달하는 정보에는 `clarifications`를 만들지 않습니다.

## YAML 산출 규격

<!-- assetprompter-schema-root -->
```yaml
format: assetprompter_mpd
schema_version: "0.6"
id: null
type: costume_props
version: 1
mpd_number: 1
name: null

references: []

costume_set:
  clarifications: []

evidence: []
unknowns: []
```

`id`는 이 MPD의 고정 식별자입니다. `version`은 같은 MPD를 수정할 때 올리는 정수입니다. `mpd_number`는 여러 MPD를 한 작업에 넣을 때 사용하는 정렬 번호입니다.

작성·검토 상태, RI 후보와 채택 상태, RI 패널 계획은 이 YAML에 넣지 않습니다.

## Reference 규격

`references`는 실제 첨부 순서대로 정렬합니다. 번호와 배열 순서가 다르면 출력 전에 고칩니다.

<!-- assetprompter-schema-path: references[] -->
```yaml
- image_number: 1
  id: "{reference_id}"
  path: "{project_relative_path_or_null}"
  sha256: "{sha256_or_null}"
  role: costume_visual_source
  observed_views: [front]
  use_for: [whole_costume_set]
```

- `observed_views`에는 `front`, `three_quarter_front`, `side`, `three_quarter_back`, `back`, `detail`, `sheet`, `unknown`을 사용할 수 있습니다.
- `use_for`에는 이미지에서 실제로 참고할 영역이나 기능을 짧은 식별자로 기록합니다. 예: `whole_costume_set`, `back_wearing_relationships`, `right_arm_equipment`, `prop_detail`.
- `path`와 `sha256`을 아직 알 수 없으면 `null`로 둡니다. 존재하지 않는 값을 만들면 안 됩니다.

## Clarification 규격

한 항목에는 하나의 사실만 기록합니다. 필요 없는 필드는 `null` 또는 빈 목록으로 둡니다.

<!-- assetprompter-schema-path: costume_set.clarifications[] -->
```yaml
- kind: count_and_side
  target: "{component_or_prop_identifier}"
  count: 1
  anatomical_side: right
  related_target: null
  relationship: null
  mutually_exclusive_with: []
  material: null
  color: null
```

- `kind`는 `count`, `anatomical_side`, `count_and_side`, `layer_relation`, `hidden_attachment`, `mutually_exclusive_variant`, `prop_relationship`, `material`, `color` 중 하나입니다. `MUST`
- `count`는 총개수를 기록하는 양의 정수입니다.
- `anatomical_side`는 캐릭터 자신의 좌우를 기준으로 `left`, `right`, `bilateral`, `center`, `none`, `unknown` 중 하나를 사용합니다.
- `related_target`과 `relationship`은 레이어 관계, 숨은 결합이나 소품 사용 관계를 기록할 때만 사용합니다. 레이어 관계의 `relationship`에는 `over`, `under`, `inside`, `outside` 중 하나를 사용합니다.
- `mutually_exclusive_with`는 함께 쓰지 않는 변형의 식별자 목록입니다.
- `material`과 `color`는 Reference가 애매하고 사용자가 값을 확정한 경우에만 사용합니다.
- 해당 `kind`에 필요 없는 필드에는 새 의미를 부여하지 않습니다.

## 근거 규격

`evidence.path`는 MPD 안의 값 하나 또는 `clarifications` 항목 하나를 가리킵니다. 같은 사실을 설명문으로 반복하지 말고 출처와 판독 상태만 기록합니다.

<!-- assetprompter-schema-path: evidence[] -->
```yaml
- path: costume_set.clarifications[0]
  state: observed
  source_reference_ids: ["{reference_id}"]
  confidence: high
  note: "{short_evidence_note_or_null}"
```

- `state`는 `observed`, `user_provided`, `inferred`, `unknown` 중 하나입니다. `MUST`
- `observed`는 Reference에서 직접 확인한 값입니다.
- `user_provided`는 사용자가 이미지 밖의 구조나 정확한 값을 확정한 경우입니다.
- `inferred`는 여러 원본 단서로 보완했지만 직접 확인하지 못한 값입니다. 생성 Preview에서 생긴 내용을 `inferred` 근거로 가져오면 안 됩니다.
- `unknown`은 가림이나 해상도 때문에 값을 확정할 수 없는 경우입니다.
- `source_reference_ids`는 현재 MPD의 `references`에 실제로 있는 ID만 가리켜야 합니다.

## 미확정 대상 규격

<!-- assetprompter-schema-path: unknowns[] -->
```yaml
- target: "{unresolved_area_or_relationship}"
  reason: "{why_it_cannot_be_confirmed}"
```

보이지 않는 후면, 가려진 결합, 신체 부위와 장비의 구분처럼 현재 입력으로 확정할 수 없는 대상을 기록합니다. 예: `back_wearing_relationships`, `hidden_fastening`, `body_part_or_equipment`. RI에 보이지 않는 영역을 새로 만들지 않으며, 생성 Preview가 보완한 결과도 MPD의 확정값으로 바꾸지 않습니다.

## 출력 전 점검

- `mpd_number`가 양의 정수인지 확인합니다.
- `references`가 실제 첨부 순서대로 정렬됐는지 확인합니다.
- `image_number`가 1부터 시작하고 중복되지 않는지 확인합니다.
- `clarifications`가 Reference의 시각 정보를 장문으로 다시 묘사하지 않는지 확인합니다.
- 한쪽 부품의 총개수와 해부학적 좌우가 서로 맞는지 확인합니다.
- 함께 쓰지 않는 변형이 한 세트에 섞이지 않았는지 확인합니다.
- 숨은 결합을 관찰값처럼 기록하지 않았는지 확인합니다.
- `evidence`가 존재하는 경로와 Reference ID만 가리키고, `unknowns.target`이 무엇을 확인하지 못했는지 구체적으로 밝히는지 확인합니다.
- 신체에 고정된 부위가 Costume & Props MPD에 들어오지 않았는지 확인합니다.
- `review`, `ri_binding`, `authority_scope`, `ri_plan`과 출력물 정보가 MPD에 들어오지 않았는지 확인합니다.
