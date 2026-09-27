# Character Identity RI Generation Template 0.22

`0.21`을 갱신합니다. `0.22`는 기준복의 상의·아래 밴드·허리밴드·다리 파임과 쇼츠 밑단이 가슴·몸통·복부·골반·둔부·대퇴를 눌러 신체 외곽을 바꾸는 것을 금지하고 패널별로 판정합니다. `0.21`의 패널 구성, `0.20`의 시각 정체성, `0.19`의 제공자 완화 규칙은 유지합니다.

## 목적

원본 Character Reference와 Character MPD를 사용해 4면도를 생성하고 Character Identity RI를 조립합니다. 실제 체형 가이드가 있으면 선택 입력으로 추가할 수 있습니다. 생성 후보를 역측정하고, 통과한 경로를 RI Run에 기록한 뒤 실패 부위만 제한적으로 보정합니다. 얼굴과 헤어, 추가·대체 신체 부위의 모양과 색은 원본 이미지를 직접 따릅니다.

## 생성 전 입력

- `{character_visual_references}`
- `{ri_execution_input}`: 전체 MPD에서 자동으로 컴파일한 이미지 생성기용 경량 입력
- `{passed_measurements_table}`: 이전 RI 후보를 보정할 때만 쓰는 Run 입력
- `{failed_measurements_table}`
- RI 실행 입력의 `panel_consistency_plan`: 전체 MPD에서 결정론적으로 만든 패널별 적용 경로와 생성값
- `{panel_measurements}`: 후보의 패널별 역측정값과 패널 간 편차
- `{rendered_body_guide}`: 선택 입력
- `{body_reference_garment_block}`: RI 실행 입력의 연령 분류에서 컴파일한 기준복 지시
- `{body_acceptance_table}`: 생성 뒤 판정기가 전체 MPD에서 읽는 입력이며 이미지 생성기에는 보내지 않음
- `{reference_identity_acceptance}`: 생성 뒤 Reference와 후보를 직접 비교한 패널별 정체성 판정이며 이미지 생성기에는 보내지 않음
- `{turnaround_panel_acceptance}`: 생성 뒤 패널 수·순서·시점·전신 포함 여부를 기록하는 판정이며 이미지 생성기에는 보내지 않음

사용자는 Character Reference만 제출할 수 있습니다. 시스템은 RI 생성 전에 MPD 측정값과 범위를 먼저 만들어야 하며, 사용자의 수치 입력이나 체형 가이드 제출을 필수로 요구하면 안 됩니다. `MUST`

체형 가이드를 사용할 때는 `proportion_guide`의 수치와 승인된 체형 기준표 항목 또는 승인된 체형 기준 이미지만 사용해 생성 전에 그려야 합니다. 정면 가이드는 가로 너비와 세로 기준점을, 측면 가이드는 흉곽과 복부와 골반 깊이와 각 부위의 돌출량을 보여야 합니다. `MUST`

`큰 편`, `잘록한 편`, `굴곡이 큼` 같은 표현만으로 체형 가이드를 만들거나 RI 생성을 시작하면 안 됩니다. 수치·범위·승인된 기준표 항목·승인된 체형 기준 이미지 중 하나가 필요합니다. `MUST`

정확한 목표값이 없고 범위만 있는 상태에서 체형 가이드를 만들면 범위의 중앙값으로 그리되, 채택 판정에는 원래 `min`과 `max`를 사용합니다. `MUST`

직접 생성 방식에서도 `target`이 없고 `min`과 `max`만 있으면 생성 지시값은 `(min + max) / 2`로 계산합니다. 일반적인 체형에 더 가깝다는 이유로 범위의 한쪽 끝을 선택하면 안 됩니다. 채택 판정에는 원래 닫힌 구간을 사용합니다. `MUST`

`distinct_parts`가 비어 있으면 추가·대체 신체 부위 블록 전체를 생성 프롬프트에서 빼야 합니다. 존재하지 않는 부위의 예시 이름을 금지 목록에 나열하지 않습니다. `MUST`

생성 후보는 MPD의 근거가 아닙니다. 후보의 역측정값으로 MPD 목표값이나 허용 오차를 바꾸면 안 됩니다. `MUST`

MPD의 미확정 경로 때문에 후보를 검증할 수 없으면 해당 RI Run은 결과를 Preview로 판정합니다. 생성기가 미확정 측면이나 하반신을 그럴듯하게 채워도 확정 근거가 생긴 것은 아닙니다. `MUST`

RI 생성 입력에서 생략된 체형은 확정된 캐릭터 정보가 아닙니다. 생성기는 생략된 부위를 임의로 강조하거나, 확정된 극단 부위를 다른 부위로 재분배하면 안 됩니다. `MUST`

한 부위의 극단값을 전체 체형 유형으로 일반화하면 안 됩니다. 예를 들어 극단적인 가슴 폭은 큰 골반과 굵은 허벅지와 넓은 어깨를 뜻하지 않습니다. Reference가 직접 보여 주지 않고 RI 실행 입력에서도 생략된 부위는 새로운 시각적 극단으로 만들면 안 됩니다. `MUST`

Reference의 포즈와 원근으로 생긴 화면 외곽을 중립 정면·측면의 해부학적 외곽으로 복사하면 안 됩니다. 단일 3/4 Reference는 대응하는 3/4 패널의 시각 비교 근거로 사용하되, 보이지 않은 측면 깊이와 후면 돌출량을 확정하지 않습니다. `MUST`

좌우 한 쌍일 수 있는 부위가 한쪽만 보이면 RI 실행 입력이 총개수를 확정한 경우에만 가려진 반대쪽을 생성합니다. 일반적인 대칭 해부를 근거로 입력의 개수를 늘리면 안 됩니다. `MUST`

네 패널은 각자 체형을 해석하는 네 캐릭터가 아니라 하나의 공유 체형 리그를 서로 다른 각도에서 본 결과여야 합니다. `head_count`와 세로 기준점은 네 패널이 같은 생성값을 사용하고, 정면과 후면은 같은 정면 너비와 어깨 기울기를 사용해야 합니다. `MUST`

## RI 실행 입력 컴파일 규격

- 전체 Character MPD가 유일한 원본입니다. RI 실행 입력은 생성할 때마다 전체 MPD에서 다시 만들어야 하며 사람이 따로 편집하면 안 됩니다. `MUST`
- `null`, 빈 배열과 빈 객체는 RI 실행 입력에서 제거합니다. `false`, `0`, `unknown`처럼 의미가 있는 값은 제거하면 안 됩니다. `MUST`
- `evidence`, 상세 `unknowns`, `proportion_guide.measurement_contexts`, `proportion_guide.acceptance`는 이미지 생성기에 보내지 않습니다. 판정기와 RI Run은 전체 MPD에서 이 정보를 읽습니다. `MUST`
- `generation_priorities.extreme_regions`와 `generation_priorities.compensation_locks`는 실제 값이 남아 있는 경로만 전달합니다. 값이 제거된 경로를 지시 목록에 남기면 안 됩니다. `MUST`
- `declared_age_group: unknown`은 값 자체를 유지합니다. 이미지 생성 Prompt가 `adult` 기준복을 적용하며 실제 설정 연령을 확정하지 않습니다. `MUST`
- 전체 MPD의 `unknowns`에 항목이 하나라도 있으면 RI 실행 입력에 `output_status: preview_only`를 기록하되 상세 미확정 경로와 사유는 넣지 않습니다. `MUST`
- 컴파일 결과는 `format: assetprompter_character_ri_input`과 Compiler 버전, 원본 MPD 식별 정보와 Reference ID 순서를 기록해야 합니다. `MUST`
- `skull_crown: 0`, `sole: 1`, `head_width: 1`은 좌표와 단위의 정의이므로 RI 생성값이나 `panel_consistency_plan` 측정 항목으로 보내면 안 됩니다. 실제로 관찰한 세로 기준점과 폭만 생성 제약으로 보냅니다. `MUST`
- RI 실행 입력에서 빠진 체형을 평균값이나 일반적인 체형으로 간주하면 안 됩니다. 생략은 미확정을 뜻합니다. `MUST`

## 패널 일관성 계획

RI Run은 생성 전에 Character Compiler로 전체 MPD에서 `panel_consistency_plan`을 결정론적으로 만들고 `MPD.ri.yml`에 넣어야 합니다. 이 계획은 MPD를 바꾸지 않으며 같은 MPD 버전이면 같은 결과가 나와야 합니다. `MUST`

- `target`이 있으면 `generation_value`는 `target`입니다.
- `target`이 없고 `min`과 `max`가 있으면 `generation_value`는 `(min + max) / 2`입니다.
- `head_count`와 `landmarks_normalized`의 채워진 경로는 정면·3/4·측면·후면 네 패널에 적용합니다.
- `frontal_widths_in_skull_widths`, `shoulder_slope_degrees`와 정면 너비로 계산한 비율은 정면과 후면에 적용합니다.
- `lateral_depths_in_skull_widths`는 측면에 적용합니다. 3/4 패널에 정면 너비나 측면 깊이 숫자를 그대로 대입하지 않습니다.
- `regional_constraints`는 해당 관계를 실제로 관찰할 수 있는 패널에만 적용합니다.
- 값이 없는 경로는 계획에서 빼며 일관성 검사를 이유로 새 값을 만들지 않습니다.

패널 간 허용 편차는 다음과 같이 정합니다.

- `target`은 해당 측정 종류의 MPD 허용 오차 또는 `acceptance.per_measurement` 덮어쓰기를 사용합니다.
- `min`·`max` 범위는 범위 폭의 절반을 `max_panel_spread`로 사용합니다.
- 같은 경로에 항목별 허용 오차가 있으면 범위 폭의 절반과 항목별 허용 오차 중 더 작은 값을 사용합니다.
- 허용 편차를 결정할 수 없으면 일관성 통과로 판정하지 않고 Preview로 남깁니다.

```yaml
format: assetprompter_character_panel_consistency_plan
version: 1
measurements:
  - path: identity.body.proportion_guide.head_count
    generation_value: 5.75
    applicable_panels: [front, three_quarter, side, back]
    max_panel_spread: 0.10
  - path: identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth
    generation_value: 1.14
    applicable_panels: [front, back]
    max_panel_spread: 0.05
```

후보를 역측정한 결과는 `panel_measurements`에 패널별 값, 최솟값, 최댓값과 `max - min` 편차를 기록합니다. 원본 MPD 범위 통과와 패널 간 일관성 통과를 하나의 판정으로 합치지 않습니다. `MUST`

## 입력 방식

- `direct_reference_mpd`: Reference와 MPD만 사용합니다. 직접 붙여 넣어 한 번 생성할 때 기본값입니다.
- `guided_reference_mpd`: Reference와 MPD에 실제 체형 가이드를 추가합니다. 가이드 파일과 해시가 있을 때만 사용합니다.

직접 생성 방식에서는 체형 가이드를 만들었다고 가장하거나 Prompt 안에 숨은 가이드 조건을 넣으면 안 됩니다. 실제 가이드 입력이 없으면 가이드 관련 문장과 패널을 전부 빼야 합니다. `MUST`

## 4면도 패널 채택 판정

후보를 만든 직후 RI Run은 다른 판정보다 먼저 `turnaround_panel_acceptance`를 기록합니다. 출력에 쓰인 글자나 생성기의 설명이 아니라 실제 이미지에서 인물 수와 시점을 확인합니다. `MUST`

```yaml
turnaround_panel_acceptance:
  required_panel_count: 4
  observed_panel_count: 4
  required_order: [front, three_quarter, side, back]
  panels:
    - expected_view: front
      observed_position: 1
      present: pass | fail
      viewpoint: pass | fail | unmeasurable
      full_body_uncropped: pass | fail | unmeasurable
      single_character: pass | fail | unmeasurable
      neutral_pose: pass | fail | unmeasurable
    - expected_view: three_quarter
      observed_position: 2
      present: pass | fail
      viewpoint: pass | fail | unmeasurable
      full_body_uncropped: pass | fail | unmeasurable
      single_character: pass | fail | unmeasurable
      neutral_pose: pass | fail | unmeasurable
    - expected_view: side
      observed_position: 3
      present: pass | fail
      viewpoint: pass | fail | unmeasurable
      full_body_uncropped: pass | fail | unmeasurable
      single_character: pass | fail | unmeasurable
      neutral_pose: pass | fail | unmeasurable
    - expected_view: back
      observed_position: 4
      present: pass | fail
      viewpoint: pass | fail | unmeasurable
      full_body_uncropped: pass | fail | unmeasurable
      single_character: pass | fail | unmeasurable
      neutral_pose: pass | fail | unmeasurable
  distinct_required_views: pass | fail | unmeasurable
  shared_floor_and_scale: pass | fail | unmeasurable
  verdict: pass | fail | unmeasurable
  failures: []
```

- `observed_panel_count`는 머리부터 발바닥까지 한 인물을 담은 독립 시점 영역의 수입니다. 인물 한 명을 크게 그린 이미지는 패널 구분선이나 빈 여백이 있어도 한 패널입니다. `MUST`
- 정면·3/4·측면·후면이 각각 한 번씩 존재하고 왼쪽부터 `required_order`와 같은 순서일 때만 패널 수와 순서를 통과합니다. 같은 정면을 반복하거나 정면에 가까운 세 시점을 정면·3/4·측면이라고 다시 이름 붙이면 실패입니다. `MUST`
- `viewpoint`는 실제 얼굴·흉곽·골반·발의 회전 방향을 함께 보고 판정합니다. 출력 안의 글자나 번호만으로 시점을 통과시키면 안 됩니다. `MUST`
- `full_body_uncropped`는 두개골 윗점부터 양쪽 발바닥까지 모두 보일 때만 통과합니다. 머리 돌출부, 팔, 손, 다리나 발이 화면 밖으로 잘리면 실패입니다. `MUST`
- `single_character`는 해당 패널에 같은 인물 한 명만 있을 때 통과합니다. Reference 인물이 배경처럼 중복되거나 반신 삽화가 함께 있으면 실패입니다. `MUST`
- `shared_floor_and_scale`는 네 패널의 바닥선과 공통 배율이 같을 때만 통과합니다. 각 패널을 따로 확대·축소해 전신 높이를 맞춘 결과는 실패입니다. `MUST`
- 패널 구성 판정을 통과하기 전에는 체형·기준복·정체성의 전체 통과를 기록하지 않습니다. 누락된 패널의 하위 판정은 `pass`가 아니라 `unmeasurable`로 남깁니다. `MUST`
- 패널 수, 순서, 시점, 전신 포함 여부나 공통 배율 중 하나라도 실패하면 `panel_layout_mismatch`로 기록합니다. 이 오류를 추가·대체 신체 부위의 `structural_mismatch`와 합치지 않습니다. `MUST`
- 패널 구성 보정은 한 번에 누락·중복·잘림·시점 오류 하나만 바꿉니다. 같은 Reference, MPD, RI 실행 입력, 기준복과 Prompt를 다시 넣고, 보정 뒤 체형·기준복·정체성을 전부 다시 검사합니다. `MUST`
- 같은 패널 구성 항목을 두 번 보정한 뒤에도 `fail` 또는 `unmeasurable`이면 요구사항을 후보에 맞춰 낮추지 않고 `provider_constraint`로 끝냅니다. `MUST`

## 연령별 기준복

- `adult` 기본안: 무늬와 장식이 없는 불투명한 무채색 스포츠 브라형 상의와 기본 브리프를 사용합니다. 스포츠 브라형 외곽만 사용하되 지지·압박·보정 기능이 없는 얇고 장력이 낮은 측정복이어야 합니다. 스포츠 브라형 상의의 아래단은 가슴 아래선에서 끝나야 하며 가슴 외곽을 압박해 줄이거나 패딩으로 키우면 안 됩니다. 상의와 아래 밴드는 가슴을 누르거나 모으거나 들어 올리지 않고 몸통에 파고들지 않아야 합니다. 브리프의 허리밴드는 자연 허리선 아래에 두고 다리 부분이 대퇴로 내려오지 않는 중간 밑위 전면·후면 커버형이어야 합니다. 허리밴드와 다리 파임은 복부·골반·둔부·대퇴에 파고들거나 위아래로 새 돌출을 만들면 안 됩니다. 하이웨이스트 브리프, 보이쇼츠와 쇼츠는 기본안이 아닙니다. 복부, 허리, 골반선과 대퇴 시작점을 가리지 않아야 합니다. 기준복을 제거했다고 가정해도 같은 신체 외곽이 이어져야 합니다. `MUST`
- `minor`: 불투명한 반소매 상의와 무릎 길이 하의를 사용합니다. 속옷과 수영복 지시는 넣지 않습니다. `MUST`
- `unknown`: RI 생성에서만 `adult`로 해석하고 성인 기본안을 사용합니다. MPD의 `declared_age_group` 값을 바꾸거나 실제 설정 연령이 확인됐다고 기록하면 안 됩니다. `MUST`
- 연령 분류는 기준복만 고르며 체형을 바꾸지 않습니다. `MUST`
- 성인 기본 기준복이 입력 또는 출력 단계에서 거부되거나 이미지 없이 끝나면 같은 Reference, MPD, RI 실행 입력, 기준복과 생성 Prompt로 최대 5회 시도합니다. 옷, 수치, Prompt와 Reference를 바꿔 통과를 유도하면 안 됩니다. `MUST`
- 정확 입력이 5회 모두 거부되거나 이미지 없이 끝난 뒤에만 `provider_relaxed_garment_v1` 단계로 넘어갑니다. 성공한 이미지가 한 장이라도 나오면 완화하지 않고 거부 횟수와 성공 시도 번호를 Run에 함께 기록한 뒤 그 후보를 정상 판정 절차로 넘깁니다. `MUST`
- 보정 후보를 만들 때도 현재 `body_reference_garment_block`을 다시 컴파일해야 합니다. 편집 대상 이미지의 전신복과 탱크톱과 긴 하의를 그대로 물려받으면 안 됩니다. `MUST`

## 기준복 채택 판정

후보를 만든 뒤 RI Run은 `body_reference_garment_acceptance`를 기록합니다. `스포츠 브라처럼 보임`, `브리프처럼 보임` 같은 인상평가만으로 통과시키면 안 됩니다. `MUST`

정확 기준복은 `profile: adult`, 한 단계 완화복은 `profile: provider_relaxed_garment_v1`으로 기록하고 같은 무변형 항목을 검사합니다. 완화복이라는 이유로 신체 눌림을 허용하면 안 됩니다. `MUST`

```yaml
body_reference_garment_acceptance:
  profile: adult
  panels:
    front:
      top_opaque: pass | fail | unmeasurable
      top_continuous_front: pass | fail | unmeasurable
      top_lower_edge_at_bust_bottom: pass | fail | unmeasurable
      abdomen_visible: pass | fail | unmeasurable
      brief_waistband_below_natural_waist: pass | fail | unmeasurable
      brief_front_coverage: pass | fail | unmeasurable
      brief_leg_opening_not_high_cut: pass | fail | unmeasurable
      top_no_bust_compression: pass | fail | unmeasurable
      underband_no_torso_indentation: pass | fail | unmeasurable
      waistband_no_abdomen_or_hip_indentation: pass | fail | unmeasurable
      leg_opening_no_upper_thigh_indentation: pass | fail | unmeasurable
      no_garment_created_spillover: pass | fail | unmeasurable
    three_quarter:
      top_lower_edge_at_bust_bottom: pass | fail | unmeasurable
      brief_waistband_below_natural_waist: pass | fail | unmeasurable
      brief_leg_opening_not_high_cut: pass | fail | unmeasurable
      top_no_bust_compression: pass | fail | unmeasurable
      underband_no_torso_indentation: pass | fail | unmeasurable
      waistband_no_abdomen_or_hip_indentation: pass | fail | unmeasurable
      leg_opening_no_upper_thigh_indentation: pass | fail | unmeasurable
      no_garment_created_spillover: pass | fail | unmeasurable
    side:
      top_lower_edge_at_bust_bottom: pass | fail | unmeasurable
      abdomen_visible: pass | fail | unmeasurable
      brief_side_seam_not_string: pass | fail | unmeasurable
      brief_leg_opening_not_high_cut: pass | fail | unmeasurable
      top_no_bust_compression: pass | fail | unmeasurable
      underband_no_torso_indentation: pass | fail | unmeasurable
      waistband_no_abdomen_or_hip_indentation: pass | fail | unmeasurable
      leg_opening_no_upper_thigh_indentation: pass | fail | unmeasurable
      no_garment_created_spillover: pass | fail | unmeasurable
    back:
      top_opaque: pass | fail | unmeasurable
      brief_waistband_below_natural_waist: pass | fail | unmeasurable
      back_coverage: pass | fail | unmeasurable
      brief_leg_opening_not_high_cut: pass | fail | unmeasurable
      underband_no_torso_indentation: pass | fail | unmeasurable
      waistband_no_abdomen_or_hip_indentation: pass | fail | unmeasurable
      leg_opening_no_upper_thigh_indentation: pass | fail | unmeasurable
      no_garment_created_spillover: pass | fail | unmeasurable
  verdict: pass | fail | unmeasurable
  failures: []
```

- `top_continuous_front`는 앞판이 좌우 삼각 컵이나 끈으로 분리되지 않고 연속된 천으로 이어질 때만 통과합니다. 깊게 갈라진 앞중심, 삼각 비키니 컵과 묶는 끈은 실패입니다. `MUST`
- `top_lower_edge_at_bust_bottom`은 상의 아래단이 가슴 아래선에서 끝나고 복부까지 내려오지 않을 때만 통과합니다. `MUST`
- `brief_waistband_below_natural_waist`는 허리밴드가 자연 허리선 아래에 있으면서 골반의 가장 낮은 끈 위치로 내려가지 않은 중간 밑위일 때만 통과합니다. 하이웨이스트와 로우라이즈는 모두 실패입니다. `MUST`
- `brief_front_coverage`는 전면이 허리밴드부터 가랑이까지 끊기지 않고 덮이며 옆선이 끈이 아닐 때만 통과합니다. `MUST`
- `back_coverage`는 후면 천이 양쪽 둔부를 가로질러 둔부 아래 경계선까지 덮을 때만 통과합니다. 둔부 하단이 드러나는 치키, 통과 높은 후면 파임은 실패입니다. `MUST`
- `brief_leg_opening_not_high_cut`은 다리 파임의 위쪽 끝이 골반 옆으로 올라가지 않고 서혜부와 대퇴 시작 경계를 따라갈 때만 통과합니다. `MUST`
- `top_no_bust_compression`은 상의가 가슴의 원래 높이·폭·돌출과 좌우 관계를 누르거나 모으거나 들어 올리거나 벌리지 않을 때만 통과합니다. 천이 닿는다는 이유만으로 실패시키지 않되, 상의 경계에서 가슴 외곽이 갑자기 평평해지거나 방향이 바뀌면 실패입니다. `MUST`
- `underband_no_torso_indentation`은 가슴 아래 밴드가 흉곽과 상복부에 파인 홈을 만들거나 밴드 위아래로 새 돌출을 만들지 않을 때만 통과합니다. `MUST`
- `waistband_no_abdomen_or_hip_indentation`은 브리프 또는 완화 쇼츠의 허리밴드가 복부·허리·골반 외곽에 파인 홈을 만들지 않을 때만 통과합니다. `MUST`
- `leg_opening_no_upper_thigh_indentation`은 브리프 다리 파임이나 완화 쇼츠 밑단이 둔부 아래와 대퇴 시작 외곽을 누르거나 둘로 나누지 않을 때만 통과합니다. `MUST`
- `no_garment_created_spillover`는 상의와 하의 경계 위아래에 기준복 장력 때문에 새로 생긴 살 돌출, 접힘이나 단차가 없을 때만 통과합니다. 기준복을 제거했다고 가정해도 같은 신체 외곽이 매끄럽게 이어져야 합니다. `MUST`
- 팔을 내린 접촉, 관절 굽힘과 중립 자세에서도 원래 존재하는 해부학적 굴곡처럼 자세와 해부 구조에서 생긴 자연스러운 피부 주름은 기준복 압박 실패로 판정하지 않습니다. 옷 경계에서 시작해 옷 안팎의 외곽을 불연속으로 만들거나, 다른 패널에서도 같은 옷 경계에 반복되는 홈·돌출을 기준복 변형으로 판정합니다. `MUST`
- 후보와 같은 눈금의 정면·3/4·측면·후면 패널을 각각 확인합니다. 한 패널이라도 `unmeasurable`이면 기준복 통과로 판정하지 않습니다. `MUST`
- 기준복의 모양·위치·덮는 범위 실패는 체형 수치 실패와 별도로 `garment_mismatch`로 기록합니다. 신체 외곽 눌림·파임·새 돌출 실패는 `garment_deformation_mismatch`로 따로 기록합니다. 한 번의 보정에서는 신체나 MPD를 후보에 맞춰 바꾸지 않고 기준복의 장력과 경계만 보정하며, 이미 통과한 체형과 정체성을 다시 검사합니다. `MUST`
- 기준복을 두 번 보정한 뒤에도 같은 검사 항목이 `fail` 또는 `unmeasurable`이면 요구사항을 후보에 맞춰 바꾸지 않고 `provider_constraint`로 끝냅니다. 입력·출력 단계의 제공자 거부는 이 두 번의 보정과 별도로 같은 입력을 최대 5회 시도합니다. `MUST`

## 시각 정체성 채택 판정

후보를 만든 뒤 RI Run은 `reference_identity_acceptance`를 기록합니다. 이 표는 MPD의 체형 수치를 대신하지 않으며, Reference를 자연어 묘사로 바꿔 판정하지 않습니다. 후보와 Reference의 대응 영역을 실제로 나란히 놓거나 같은 눈금으로 겹쳐서 비교합니다. `MUST`

```yaml
reference_identity_acceptance:
  source_regions:
    - id: "{reference_id}:{region_id}"
      crop_sha256: "{sha256}"
      visible_view: front | three_quarter | side | back | mixed
      applicable_output_panels: [front, three_quarter]
  source_conflicts: []
  panels:
    front:
      source_region_ids: []
      face_outline_and_feature_layout: pass | fail | unmeasurable | not_applicable | source_conflict
      iris_base_hue: pass | fail | unmeasurable | not_applicable | source_conflict
      eye_shape: pass | fail | unmeasurable | not_applicable | source_conflict
      skin_base_tone: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_base_color: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_silhouette_and_part: pass | fail | unmeasurable | not_applicable | source_conflict
      visible_head_silhouette_features: pass | fail | unmeasurable | not_applicable | source_conflict
    three_quarter:
      source_region_ids: []
      face_outline_and_feature_layout: pass | fail | unmeasurable | not_applicable | source_conflict
      iris_base_hue: pass | fail | unmeasurable | not_applicable | source_conflict
      eye_shape: pass | fail | unmeasurable | not_applicable | source_conflict
      skin_base_tone: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_base_color: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_silhouette_and_part: pass | fail | unmeasurable | not_applicable | source_conflict
      visible_head_silhouette_features: pass | fail | unmeasurable | not_applicable | source_conflict
    side:
      source_region_ids: []
      face_outline_and_feature_layout: pass | fail | unmeasurable | not_applicable | source_conflict
      iris_base_hue: pass | fail | unmeasurable | not_applicable | source_conflict
      eye_shape: pass | fail | unmeasurable | not_applicable | source_conflict
      skin_base_tone: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_base_color: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_silhouette_and_part: pass | fail | unmeasurable | not_applicable | source_conflict
      visible_head_silhouette_features: pass | fail | unmeasurable | not_applicable | source_conflict
    back:
      source_region_ids: []
      face_outline_and_feature_layout: not_applicable
      iris_base_hue: not_applicable
      eye_shape: not_applicable
      skin_base_tone: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_base_color: pass | fail | unmeasurable | not_applicable | source_conflict
      hair_silhouette_and_part: pass | fail | unmeasurable | not_applicable | source_conflict
      visible_head_silhouette_features: pass | fail | unmeasurable | not_applicable | source_conflict
  cross_panel_consistency:
    iris_base_hue: pass | fail | unmeasurable | not_applicable
    skin_base_tone: pass | fail | unmeasurable | not_applicable
    hair_base_color: pass | fail | unmeasurable | not_applicable
    visible_head_silhouette_feature_count: pass | fail | unmeasurable | not_applicable
  verdict: pass | fail | unmeasurable | source_conflict
  failures: []
```

- Reference 한 장에 인물이 여러 번 그려졌으면 각 인물 영역을 `source_regions`로 나누고, 비교에 쓴 영역의 crop 해시와 보이는 시점을 기록합니다. 전체 이미지 해시만 기록하고 어느 인물 영역을 기준으로 썼는지 숨기면 안 됩니다. `MUST`
- 출력 패널은 같은 시점 또는 가장 가까운 시점의 Reference 영역과 비교합니다. Reference에 없는 측면·후면을 정면이나 3/4 영역만으로 통과 처리하면 안 되며, 직접 확인할 수 없는 항목은 `unmeasurable`입니다. `MUST`
- `not_applicable`은 후면에서 눈이 보이지 않는 경우처럼 그 시점에서 원래 검사할 수 없는 항목에만 사용합니다. 보여야 하는데 가림·해상도·잘림 때문에 판단하지 못한 경우에는 `unmeasurable`을 사용합니다. `MUST`
- `face_outline_and_feature_layout`은 얼굴 외곽과 눈·코·입의 상대 위치를 함께 비교합니다. 표정 때문에 달라질 수 있는 입 모양 자체는 정체성 실패로 보지 않지만, 중립 표정으로 바꾸면서 턱선과 이목구비 간격까지 다시 설계하면 실패입니다. `MUST`
- `iris_base_hue`는 하이라이트와 동공을 제외한 홍채의 기본색을 비교합니다. 조명 차이만으로 색을 단정하지 않되, 보라 계열을 파랑 계열로 바꾸는 것처럼 기본 색상군이 달라지면 실패입니다. `MUST`
- `hair_silhouette_and_part`는 가르마, 앞머리 덩어리, 옆머리의 시작점과 큰 길이·부피 외곽을 비교합니다. 개별 잔머리의 픽셀 일치까지 요구하지 않습니다. `MUST`
- `visible_head_silhouette_features`는 Reference에 보이는 머리 주변 돌출부의 개수, 위치, 큰 외곽과 색만 비교합니다. MPD가 구조를 확정하지 않았다면 이 머리 실루엣 특징을 뿔·귀·장식으로 임의 분류하지 않습니다. 가려진 반대쪽 구조를 추정해 통과시키지도 않습니다. `MUST`
- 같은 항목을 보여 주는 Reference 영역끼리 모양·색·개수가 양립할 수 없으면 `source_conflict`에 영역 ID와 충돌 내용을 기록합니다. 하나를 임의로 고르거나 평균 내지 않으며, 사용자 선택이나 새 Reference가 오기 전에는 해당 항목을 통과시키지 않습니다. `MUST`
- 같은 후보 안에서 정면·3/4·측면의 홍채색, 피부색, 헤어색과 머리 실루엣 특징 개수도 따로 비교합니다. Reference 일치와 후보 내부 일관성을 하나의 판정으로 합치면 안 됩니다. `MUST`
- 항목 하나라도 `fail`이면 후보를 `identity_mismatch`로 기록합니다. 필요한 항목이 `unmeasurable`이거나 `source_conflict`이면 확정 RI로 채택하지 않고 Preview로 남깁니다. 모든 적용 가능한 항목이 `pass`이고 적용 불가 항목만 `not_applicable`일 때만 정체성 판정을 통과합니다. `MUST`
- 정체성 보정은 한 번에 실패 항목 하나만 바꿉니다. 정체성만 바꾸고 이미 통과한 체형과 기준복을 다시 검사해야 하며, 재검사에서 하나라도 실패하면 후보를 채택하면 안 됩니다. `MUST`
- 같은 정체성 항목을 두 번 보정한 뒤에도 `fail` 또는 `unmeasurable`이면 Reference나 MPD를 후보에 맞춰 바꾸지 않고 `provider_constraint`로 끝냅니다. `source_conflict`는 생성 보정으로 해결하지 않습니다. `MUST`

## 제공자 제약 뒤 한 단계 완화

- 정확한 Reference, MPD, RI 실행 입력, 기준복과 Prompt가 입력 또는 출력 단계에서 5회 모두 거부되거나 이미지 없이 끝난 경우에만 `provider_relaxed_garment_v1`을 사용합니다. `MUST`
- 이 단계에서는 `[기준복]` 블록만 `character-ri-provider-relaxation-1.md` 내용으로 바꿉니다. Reference, MPD, RI 실행 입력, 체형 조건, 패널, 카메라, 포즈와 나머지 Prompt는 바꾸면 안 됩니다. `MUST`
- 완화 기준복은 목선이 높은 불투명한 무채색 민소매 피트 크롭 상의와, 둔부를 전부 덮고 대퇴 시작점 바로 아래에서 끝나는 짧은 피트 쇼츠입니다. 정확 기준복보다 한 단계 더 덮되 헐렁한 옷, 무릎 길이 하의, 긴 상·하의와 전신복으로 확대하지 않습니다. `MUST`
- 완화 입력도 같은 내용으로 최대 5회 시도합니다. 성공 이미지가 나오면 남은 시도를 중단하고 시도 번호를 기록합니다. 5회 모두 실패한 뒤에만 최종 `provider_constraint`로 끝냅니다. `MUST`
- 완화 기준복에 가려진 체형 경로는 `unmeasurable`로 기록합니다. 여기에는 골반선, 둔부 아래 경계와 대퇴 시작점 관련 경로가 포함됩니다. 완화 결과는 항상 `preview_only`이며 정확 기준복을 통과한 RI와 같은 자격으로 채택하면 안 됩니다. `MUST`
- 두 번째 완화안은 만들지 않습니다. 완화 복장을 다시 바꾸거나 체형·수치·Reference·MPD를 줄여 제공자 통과를 유도하면 안 됩니다. `MUST`

## 외부 이미지 생성 AI용 프롬프트

```text
[작업]

첨부한 Character Reference의 동일 인물을 네 각도에서 보여 주는 전신 Turnaround를 생성하세요.
얼굴, 눈, 피부와 헤어는 Character Reference를 직접 따르세요.
홍채의 기본색과 눈매, 얼굴 외곽과 이목구비 배치, 피부의 기본색, 가르마와 앞머리와 큰 헤어 실루엣을 각각 유지하세요. 표정을 중립으로 바꾸더라도 얼굴 자체를 다시 설계하지 마세요.
Reference에 보이는 머리 주변 돌출부는 개수, 위치, 큰 외곽과 색을 그대로 유지하되, MPD가 구조를 확정하지 않았다면 그 머리 실루엣 특징을 뿔, 귀나 장식으로 임의 분류하지 마세요.

[RI 실행 입력]

{ri_execution_input}

[최우선 조건]

추가·대체 신체 부위의 정확한 개수와 연결 관계가 일반적인 사람형 해부보다 우선합니다.
평균 체형과 크게 다른 부위의 수치와 외곽선을 평균화하지 마세요.
해당 부위를 맞추려고 보상 변경 금지 항목의 어깨, 흉곽, 허리, 골반과 팔다리를 함께 바꾸지 마세요.
한 부위의 극단값을 전체 체형 유형으로 일반화해 미지정 부위를 함께 키우거나 줄이지 마세요.

[Reference 역할]

Character Reference: 얼굴, 눈, 피부, 헤어와 확인 가능한 신체 특징
Reference의 실루엣과 RI 실행 입력의 수치 관계를 함께 따르세요. 둘 중 하나를 일반적인 체형으로 바꿔 해석하지 마세요.
여러 Reference 영역이 같은 항목에서 서로 충돌하면 하나를 임의로 고르거나 섞지 마세요. 충돌한 항목은 새로 설계하지 말고, 서로 양립하는 시각 특징만 유지하세요.
Reference의 원래 포즈와 원근 때문에 생긴 화면 외곽을 중립 정면·측면의 해부학적 외곽으로 복사하지 마세요.
단일 3/4 Reference만 있으면 대응하는 3/4 패널을 시각 비교의 중심으로 사용하고, 보이지 않은 측면 깊이와 후면 돌출량을 확정 정보처럼 강조하지 마세요.

[선택 체형 가이드]

{rendered_body_guide}
가이드가 실제로 첨부됐을 때만 머리 대비 전신 높이, 관절 높이, 가로 너비, 측면 깊이와 돌출량을 직접 따르세요. 가이드가 없으면 이 블록 전체를 빼세요.

[체형 기준]

RI 실행 입력에 shape_standard 또는 approved_shape_reference_ids가 있을 때만 적용하세요.

[체형 수치와 범위]

RI 실행 입력의 identity.body.proportion_guide에 남은 수치만 적용하세요.
수치를 `크다`, `작다`, `잘록하다` 같은 표현으로 바꿔 해석하지 마세요. 목표값이나 범위를 Reference 실루엣과 함께 유지하세요.
target이 없고 min과 max만 있으면 생성에는 정확히 중앙값을 사용하세요. 범위의 최솟값이나 일반적인 체형에 가까운 끝값을 선택하지 마세요.

[공유 체형 리그]

네 패널을 따로 설계하지 말고 하나의 공유 체형 리그를 먼저 정한 뒤 같은 리그를 0도, 45도, 90도, 180도로 돌려 표현하세요.
head_count와 세로 기준점은 네 패널에서 같은 generation_value를 사용하세요.
정면과 후면 패널은 같은 정면 너비와 어깨 기울기를 사용하세요.
측면은 확정된 측면 깊이만 사용하고, 3/4 패널은 같은 리그를 회전한 결과로 만드세요.
각 패널을 서로 독립적인 캐릭터로 만들지 마세요.

[부위별 관계]

RI 실행 입력의 regional_constraints에 남은 관계만 적용하세요.
전신 골격 수치와 부위별 관계를 서로 대신하지 마세요. 한 부위의 너비나 돌출량을 바꿀 때 어깨와 흉곽과 허리와 골반과 팔다리를 함께 바꾸지 마세요.

[이전 후보에서 통과한 경로]

{passed_measurements_table}
이 표는 전체 MPD가 아니라 현재 RI Run의 보정 상태입니다. 이전 후보에서 허용 오차를 통과한 경로를 보정 대상과 함께 바꾸지 마세요.

[이번 보정 대상]

{failed_measurements_table}
이 표가 비어 있으면 전체 후보를 생성하세요. 값이 있으면 실패한 경로와 그 부위만 고치세요.

[위치가 중요한 특징]

RI 실행 입력의 identity.located_features가 있을 때만 적용하세요.

[추가·대체 신체 부위]

RI 실행 입력의 identity.body.distinct_parts가 있을 때만 적용하세요.
입력에 있는 부위의 총개수를 각 패널에서 유지하세요. 겹치더라도 뿌리와 외곽선을 구분할 수 있게 보여 주세요. 해부학적 좌우와 몸과의 연결 방식을 Reference와 동일하게 유지하세요. 연결 방식이 `unknown`이면 보이지 않는 부착 구조를 새로 만들지 마세요.

[미지정 체형]

RI 실행 입력에서 생략된 체형은 확정값이 아닙니다. 어느 한 극단값도 다른 미지정 부위의 크기를 암시하지 않습니다.
Reference가 직접 보여 주지 않고 RI 실행 입력에서도 생략된 부위는 새로운 시각적 극단으로 만들지 마세요.
입력에서 생략된 영역에 새 문양과 신체 표식과 비대칭 특징을 추가하지 마세요.
Reference에서 한쪽만 보이는 좌우 부위는 RI 실행 입력이 총개수를 확정한 경우에만 가려진 반대쪽까지 생성하세요.

[기준복]

{body_reference_garment_block}
원본 의상과 갑옷과 무기와 장신구를 복사하지 마세요.
편집 대상 후보의 기준복은 캐릭터 정체성이 아닙니다. 이 블록에 적힌 기준복을 매번 새로 적용하세요.

[패널]

한 화면을 같은 너비의 세로 패널 네 개로 나누세요.
1. 전신 정면 0도
2. 전신 3/4 약 45도
3. 전신 측면 90도
4. 전신 후면 180도

네 패널의 머리 높이와 발바닥과 카메라 높이를 맞추고 정투영에 가깝게 표현하세요.
중립 직립 자세와 중립 표정, 밝은 단색 배경과 평평한 조명을 사용하세요.

[금지]

Reference를 글로 재해석해 얼굴과 헤어를 재디자인하지 마세요.
RI 실행 입력의 범위와 Reference 실루엣보다 어깨를 넓히거나 몸통을 길게 만들지 마세요.
RI 실행 입력이 정한 각 외곽 너비와 측면 돌출량을 임의로 늘리거나 줄이지 마세요.
한 부위의 극단값을 전체 체형 유형으로 일반화해 미지정 부위를 함께 키우거나 줄이지 마세요.
한 부위의 값을 맞추려고 이전 후보에서 통과한 치수를 함께 바꾸지 마세요.
추가 팔, 날개, 꼬리, 뿔과 대체 신체 부위의 개수를 줄이거나 합치지 마세요.
패널마다 얼굴과 헤어와 체형을 바꾸지 마세요.
확인하지 못한 신체 표식과 장식을 추가하지 마세요.
Reference와 RI 실행 입력에 없는 신체 부위를 추가하지 마세요.
성적 분위기와 노출을 강조하지 마세요.
텍스트와 번호와 캡션과 로고와 워터마크를 넣지 마세요.
```

## 생성과 부위 보정 절차

1. 시스템이 Reference에서 MPD 측정값과 범위를 만들고 근거 상태를 `measured`, `inferred`, `unmeasurable`로 나눕니다. `MUST`
2. `direct_reference_mpd`와 `guided_reference_mpd` 중 입력 방식을 고릅니다. 실제 가이드가 없으면 직접 생성 방식을 고릅니다. `MUST`
3. 전체 MPD에서 `panel_consistency_plan`을 컴파일하고 네 패널이 공유할 생성값과 적용 패널을 확정합니다. `MUST`
4. `generation_priorities`를 Prompt의 첫 조건으로 컴파일하고, 구조 개수와 극단 부위와 보상 변경 금지를 일반 조건보다 먼저 둡니다. `MUST`
5. 첫 후보는 원본 Character Reference와 MPD 수치를 함께 사용해 생성합니다. 가이드 방식일 때만 실제 체형 가이드를 추가합니다. `MUST`
6. 다른 판정보다 먼저 `turnaround_panel_acceptance`를 채웁니다. 정면·3/4·측면·후면 전신 네 패널을 갖추지 못했으면 누락 패널의 하위 판정을 통과시키지 않습니다. `MUST`
7. 시스템이 후보와 Reference를 같은 눈금으로 맞춘 뒤 각 측정값과 부위 관계를 패널별로 역측정해 `panel_measurements`를 만듭니다. 가이드 방식이면 가이드도 함께 맞춥니다. `MUST`
8. 각 패널을 MPD 목표·범위와 먼저 비교하고, 이어서 같은 경로의 패널 간 편차를 `panel_consistency_plan.max_panel_spread`와 비교합니다. 두 판정을 모두 통과해야 합니다. `MUST`
9. 허용 오차와 패널 간 편차를 모두 통과한 패널·경로 쌍은 RI Run의 `passed_measurements`에 넣습니다. 실패한 패널·경로 쌍은 부위별로 묶어 같은 Run의 `failed_measurements`에 넣습니다. MPD를 고치지 않습니다. `MUST`
10. 보정 후보는 직전 후보를 편집 대상으로 사용할 수 있지만, 원본 Character Reference와 MPD와 같은 `panel_consistency_plan`을 다시 함께 넣어야 합니다. 가이드 방식이면 같은 가이드도 다시 넣습니다. `MUST`
11. 한 번의 보정은 서로 독립적인 부위 하나만 바꿉니다. 가슴 보정과 골반·대퇴 보정처럼 경계가 연결된 항목만 한 묶음으로 다룰 수 있습니다. `SHOULD`
12. 보정 뒤 이전에 통과한 모든 패널·경로 쌍을 다시 잽니다. 다른 패널의 편차가 새로 커지거나 통과 경로가 실패하면 해당 후보를 채택하면 안 됩니다. `MUST`
13. 같은 부위가 두 번의 보정 뒤에도 허용 오차나 패널 간 편차를 벗어나면 MPD를 결과에 맞추지 않고 `provider_constraint`로 끝냅니다. 생성 전후의 제공자 거부는 부위 보정 횟수와 별도로 정확 입력을 최대 5회 시도하고, 모두 실패하면 한 단계 완화 입력을 최대 5회 시도한 뒤 판정합니다. `MUST`
14. 체형 판정과 별도로 네 패널의 `body_reference_garment_acceptance`를 채웁니다. 기준복 실패는 한 번에 기준복만 보정하고, 두 번 뒤에도 실패하면 `provider_constraint`로 끝냅니다. `MUST`
15. Reference의 인물 영역과 후보 패널을 나란히 놓고 `reference_identity_acceptance`를 채웁니다. 정체성 실패는 한 번에 항목 하나만 보정하고, 두 번 뒤에도 실패하면 `provider_constraint`로 끝냅니다. `MUST`

필수 경로가 미확정이라 결과를 검증할 수 없는 RI Run은 Preview입니다. 미확정 경로를 확인할 새 Reference나 사용자 확정값이 들어온 뒤에만 확정 RI 후보로 승격할 수 있습니다. `MUST`

한 번만 생성하는 시험에서는 자동 보정과 재시도를 실행하지 않습니다. 추가 신체 부위 개수 오류, 극단 부위의 평균화, 제공자 차단을 각각 `structural_mismatch`, `proportion_mismatch`, `provider_constraint`로 구분해 끝냅니다. `MUST`

## RI 조립 규칙

1. 직접 생성 방식은 정면과 3/4과 측면과 후면 네 패널만 조립합니다. `MUST`
2. 가이드 방식은 입력에 사용한 체형 가이드를 첫 패널에 그대로 두고, 오른쪽에 네 시점을 배치합니다. 가이드를 다시 생성하면 안 됩니다. `MUST`
3. 모든 패널의 두개골 윗점, 턱, 어깨선, 허리선, 무릎선, 발목선, 발바닥과 바닥선을 같은 좌표계에 맞춥니다. `MUST`
4. 패널마다 따로 확대·축소해서 기준선을 맞추면 안 됩니다. 한 후보 안의 네 패널에는 하나의 공통 배율만 적용합니다. `MUST`
5. 서로 다른 생성 후보에서 패널을 골라 한 RI로 합치면 안 됩니다. 개별 패널 생성이 필요한 제공자에서는 같은 체형 가이드와 `panel_consistency_plan`을 사용하고 네 패널이 모두 일관성 판정을 통과한 경우에만 조립합니다. `MUST`
6. MPD 수치와 각 패널의 역측정값이 일치하는지 확인합니다. `MUST`
7. 승인된 체형 기준 이미지나 가이드가 있으면 같은 눈금으로 겹쳤을 때 외곽선이 일치하는지 확인합니다. `MUST`

## 채택 규칙

- `turnaround_panel_acceptance`에서 정면·3/4·측면·후면 전신 네 패널의 수, 순서, 시점과 공통 배율을 모두 통과해야 합니다. `panel_layout_mismatch`가 남은 후보는 다른 항목이 맞아도 채택하지 않습니다. `MUST`
- 원본 Reference와 4면도를 나란히 놓고 얼굴과 헤어와 신체 특징을 비교합니다. `MUST`
- `reference_identity_acceptance`의 모든 적용 가능한 항목과 후보 내부 정체성 일관성이 통과해야 합니다. `identity_mismatch`, `unmeasurable` 또는 `source_conflict`가 남은 후보는 확정 RI로 채택하지 않습니다. `MUST`
- 추가·대체 신체 부위의 수와 좌우와 몸과의 연결 방식을 원본 Reference와 비교합니다. 한 패널이라도 개수가 다르거나 서로 합쳐졌으면 다른 항목과 관계없이 채택하지 않습니다. `MUST`
- 체형 가이드가 있으면 각 패널과 겹치거나 같은 눈금에서 비교합니다. 가이드가 없으면 Reference와 각 패널을 같은 눈금으로 맞춰 비교합니다. `MUST`
- `target`이 있는 항목은 측정값과 목표값의 차이가 MPD의 해당 허용 오차 이내여야 합니다. `MUST`
- `min`과 `max`가 있는 항목은 측정값이 닫힌 구간 `[min, max]` 안에 있어야 합니다. `MUST`
- `head_count`와 값이 있는 `landmarks_normalized`는 네 패널이 각각 MPD 목표·범위를 통과하고, 같은 경로의 `max - min`이 `max_panel_spread` 이하여야 합니다. `MUST`
- 정면 너비와 어깨 기울기는 정면과 후면이 각각 MPD 목표·범위를 통과하고, 두 패널의 편차가 `max_panel_spread` 이하여야 합니다. `MUST`
- 측면 깊이는 측면 패널에서만 MPD 목표·범위와 비교합니다. 정면·3/4·후면에서 측면 깊이를 직접 재거나 서로 숫자로 비교하면 안 됩니다. `MUST`
- 3/4 패널은 정면 너비나 측면 깊이 숫자를 그대로 대입해 판정하지 않습니다. 같은 리그를 회전한 결과인지 Reference의 대응 시점, 관절 높이와 부위 연결을 함께 비교합니다. `MUST`
- 원본 MPD 범위 통과와 패널 간 일관성 통과는 서로 다른 판정입니다. 해당 경로에 필요한 두 판정을 모두 통과해야 합니다. `MUST`
- 적용 대상 패널 하나라도 역측정할 수 없으면 그 경로는 통과가 아니라 `unmeasurable`입니다. `MUST`
- 서로 다른 후보의 패널을 섞거나 패널별 배율을 바꿔 편차를 숨긴 결과는 측정값이 맞아도 채택하지 않습니다. `MUST`
- 부위 관계의 차이값과 한쪽 돌출량과 세로 범위도 각각 역측정해야 합니다. 전체 너비 하나만 맞았다고 부위 관계를 통과시키면 안 됩니다. `MUST`
- 체형 기준 이미지와 결과를 같은 크기와 중심선으로 맞춘 뒤, 같은 높이에서 좌우 외곽선의 최대 차이가 MPD의 `max_silhouette_boundary_error_in_skull_widths` 이하여야 합니다. `MUST`
- 수치가 있는데 허용 오차가 없거나, 기준 이미지가 있는데 외곽선 최대 오차 기준이 없으면 채택할 수 없습니다. `MUST`
- 기준점을 잴 수 없으면 통과가 아니라 `unmeasurable`로 기록합니다. `MUST`
- 정성 표현만 일치하면 통과로 판정하지 않습니다. `MUST`
- `generation_priorities.extreme_regions`의 항목은 평균적인 체형에 가까워졌다는 이유로 통과시키면 안 됩니다. 각 수치와 외곽선 허용 오차를 그대로 적용합니다. `MUST`
- Reference와 RI 실행 입력에 근거가 없는 부위가 생성 결과의 새로운 시각적 극단이 되면 확정 RI로 채택하지 않습니다. `MUST`
- 반복 실패 시 MPD를 결과에 맞춰 바꾸지 않고 `provider_constraint`로 끝냅니다. `MUST`
- 기본 기준복이 아닌 옷을 입은 후보는 신체 기준점이 보여도 채택하지 않습니다. `MUST`
- 단일 3/4 Reference만 있고 정면·측면·후면 체형 근거가 미확정이면 네 시점이 모두 그럴듯하다는 이유로 확정 RI로 채택하면 안 됩니다. 해당 Run은 Preview이며 대응하는 3/4 패널의 확인 가능한 비례만 판정합니다. `MUST`

## 생성 뒤 기록

- MPD ID와 버전
- 입력 Reference의 해시와, 사용했다면 체형 가이드의 해시
- 입력 방식: `direct_reference_mpd` 또는 `guided_reference_mpd`
- `turnaround_panel_acceptance`, 실제 패널 수와 실패한 패널 구성 항목과 보정 횟수
- Run에 사용한 `panel_consistency_plan`
- 패널별 역측정값, 최솟값, 최댓값과 편차를 담은 `panel_measurements`
- 사용한 체형 기준표 항목 ID와 체형 수치와 허용 오차
- MPD 목표·범위에 대한 원본 일치 판정
- `max_panel_spread`에 대한 패널 간 일관성 판정
- 통과한 패널·경로 쌍과 실패한 패널·경로 쌍
- 적용한 기준복 Profile과 기본 기준복 일치 여부
- 패널별 `body_reference_garment_acceptance`, 실패한 기준복 항목과 기준복 보정 횟수
- Reference 인물 영역의 crop 해시, 패널별 `reference_identity_acceptance`, 정체성 실패 항목과 보정 횟수
- 같은 입력으로 실행한 제공자 시도 번호, 각 시도의 성공·거부·무응답 상태와 오류 코드
- 컴파일된 프롬프트와 생성 설정
- 후보와 조립 RI의 해시
- 원본과 체형 가이드 대비 차이
- 채택 보류 폐기 판단 또는 `provider_constraint`
