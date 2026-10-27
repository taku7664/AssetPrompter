# Character Template 작업 규칙

## 적용

- 작업자는 Character MPD, Character RI, 이 폴더의 Template 또는 Prompt 관련 작업을 처음 시작할 때 이 파일을 먼저 읽습니다. `MUST`
- 이 파일은 작업자용 규칙과 사용 절차를 보관합니다. 이미지 판독 모델이나 이미지 생성 모델에 그대로 보내지 않습니다. `MUST`

## 실행용 Prompt와 설명 문서 분리

- `character-mpd-generation-prompt.md`와 `character-ri-generation-prompt.md`에는 해당 모델에 실제로 보낼 문장만 둡니다. `MUST`
- 실행용 Prompt에 `사용법`, `복사할 Prompt`, 결과 판정, 재시도 절차, 링크, 버전 설명과 작업자용 주석을 넣으면 안 됩니다. `MUST`
- 실행용 RI Prompt의 첫 문장은 이미지를 생성하라는 작업 지시여야 합니다. 모델이 문서를 설명하거나 사용법을 답하도록 유도하는 문장을 앞에 두면 안 됩니다. `MUST`
- MPD 작성 규격과 RI 생성·보정·채택 규칙은 상세 Template에 둡니다. 작업자가 알아야 할 반복 규칙과 수동 시험 절차는 이 파일에 둡니다. `MUST`
- 실행용 Prompt를 수정한 뒤에는 파일 전체를 그대로 붙여 넣었을 때 모델이 즉시 본 작업을 수행하는지 다시 읽어 확인합니다. `MUST`

## 수동 시험과 프로그램 실행

- 최종 프로그램은 선택된 Character MPD와 Reference를 읽고 RI Prompt에 자동으로 넣습니다.
- 수동 시험에서만 작업자가 `Character MPD` 자리의 표식을 실제 YAML로 바꿉니다.
- Reference는 MPD의 `references` 순서대로 첨부합니다.
- 수동 시험용 기본 입력 방식은 `direct_reference_mpd`입니다. Reference와 MPD만 사용하며 존재하지 않는 체형 가이드를 가정하지 않습니다.
- 체형 가이드를 실제로 만들고 해시까지 기록한 경우에만 `guided_reference_mpd`를 사용할 수 있습니다.

## Helper와 Validator 호환 규격

- 공용 실행 진입점은 `templates/mpd-ri-helper.bat`이며, 사용자가 MPD Authoring Template을 끌어다 놓으면 Template YAML의 `type`과 `schema_version`을 읽어야 합니다. `MUST`
- Character 폴더에는 `character-mpd-generation-prompt.md`, `character-ri-generation-prompt.md`, `validate-character-mpd.mjs`, `compile-character-ri-input.mjs`를 둡니다. 공용 Helper는 `type: character`를 읽고 이 파일들을 선택합니다. `MUST`
- Character 폴더에 전용 Batch 진입점을 두지 않습니다. 사용자는 `templates/mpd-ri-helper.bat`에 Character MPD Authoring Template을 끌어다 놓습니다. `MUST`
- Helper 작업 중간물은 `temp/helper/character/`에 두며 Template 폴더에 생성하지 않습니다. `MUST`
- MPD 생성 결과는 코드 펜스를 제외했을 때 `format: assetprompter_mpd`로 시작해야 합니다. `MUST`
- Character MPD의 현재 필드 규격은 `character-mpd-authoring-template.md`의 `assetprompter-schema-root`와 `assetprompter-schema-path` 주석이 붙은 YAML 블록에 둡니다. Validator는 이 블록들을 직접 읽어 최상위 필드와 배열 항목 필드를 비교합니다. `MUST`
- MPD 생성 Prompt의 YAML 골격은 Authoring Template의 `assetprompter-schema-root`와 같은 필드 구조를 유지해야 합니다. Validator 회귀 Test로 두 구조를 비교합니다. `MUST`
- RI 생성 Prompt에는 `{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}`를 정확히 한 번 둡니다. 자리표시자를 바꾸려면 Helper도 함께 고쳐야 합니다. `MUST`
- `schema_version`은 문자열로 기록합니다. Validator는 자신보다 높은 버전의 MPD를 낮은 버전으로 바꾸지 않습니다. `MUST`
- 현재 필드를 추가하거나 제거할 때는 Authoring Template의 표시된 YAML 블록을 고칩니다. 배열 항목 규격은 해당 `assetprompter-schema-path: 경로[]` 블록을 고치며, 현재 필드 목록을 Validator 코드에 중복해서 적으면 안 됩니다. `MUST`
- 이전 필드명을 현재 필드로 옮겨야 할 때만 `validate-character-mpd.mjs`의 구버전 이름 변환 규칙과 회귀 Test를 함께 고칩니다. `MUST`
- Validator는 원본 MPD를 덮어쓰지 않고 `.migrated` 파일을 따로 만듭니다. Template에서 빠진 필드는 마이그레이션 결과에서 제거하되 제거 경로와 원래 값을 보고서에 남깁니다. 타입이 충돌하거나 의미를 추측해야 하는 값은 만들지 않고 오류로 남깁니다. `MUST`
- Validator 통과는 YAML 구조, 측정 시점과 수치 관계의 내부 일관성을 확인합니다. Reference와의 시각적 일치나 설정의 정당성을 확인한 것으로 취급하면 안 됩니다. `MUST`

## MPD 작성 원칙

- 가능하면 모호한 표현보다 수치나 확실한 표기를 사용해 허용 오차를 줄입니다. `SHOULD`
- `큰 편`, `잘록한 편`, `굴곡이 큼` 같은 표현은 사람용 요약으로만 사용할 수 있으며 생성 조건과 채택 기준으로 사용하면 안 됩니다. `MUST`
- 수치로 확정할 근거가 부족하면 값을 만들지 말고 범위, 승인된 체형 기준표 항목 또는 체형 기준 이미지를 사용합니다. `MUST`
- 불확실성을 이유로 체형 수치나 범위를 평균 체형 쪽으로 이동하면 안 됩니다. `MUST`
- 사용자가 몸에 붙는 의상을 입은 Reference의 외곽을 목표로 지정했으면 `contour_basis: user_target`으로 기록합니다. 이를 해부학적 사실이라고 주장하면 안 됩니다. `MUST`
- Reference 제출을 기본 흐름으로 삼습니다. 시스템이 측정값과 범위를 만들며 사용자의 수치 입력은 선택적 덮어쓰기입니다.
- 체형 가이드는 MPD 필드가 아니라 RI 생성 Run의 선택 입력으로 기록합니다.
- MPD 후보의 작성·검토·병합 상태와 RI 후보의 통과·실패 경로는 MPD가 아니라 각 Run에 기록합니다. `MUST`
- 같은 사실을 자유문장과 구조화 필드에 중복해서 기록하지 않습니다. `distinct_parts`의 구조 정보와 Schema가 이미 정한 필드 관계를 별도 제약문이나 경로 필드로 반복하지 않습니다. `MUST`
- 생성 후보에 맞춰 MPD 목표값이나 허용 오차를 바꾸면 안 됩니다. `MUST`

## RI 생성 원칙

- Reference가 얼굴, 눈, 피부, 헤어와 시각적 형태의 본체입니다. MPD는 수치와 개수와 연결 관계를 보완합니다.
- 전체 MPD는 저장용 원본이며 Helper가 `MPD.ri.yml`을 매번 다시 컴파일합니다. 사람이 RI 실행 입력을 따로 편집하거나 원본 MPD 대신 보관하면 안 됩니다. `MUST`
- RI 실행 입력에서는 `null`, 빈 배열과 빈 객체, `evidence`, 상세 `unknowns`, 측정 환경과 채택용 허용 오차를 제거합니다. 실제 값이 없는 경로를 가리키는 극단 부위와 보상 변경 금지 경로도 제거합니다. `MUST`
- 전체 MPD에 미확정 항목이 있으면 상세 사유 대신 `output_status: preview_only`만 RI 실행 입력에 남깁니다. `MUST`
- Character Compiler는 같은 MPD에서 `panel_consistency_plan`을 만들어 `MPD.ri.yml`에 넣습니다. 네 패널은 이 계획의 같은 생성값을 공유합니다. `MUST`
- `skull_crown: 0`, `sole: 1`, `head_width: 1`은 정규화 기준 정의일 뿐 관찰한 체형값이 아닙니다. Compiler 0.3부터 RI 실행 입력과 패널 일관성 계획에서 제거합니다. `MUST`
- 파생 비율은 원본 치수에서 계산해야 합니다. 원본 치수가 없으면 사용자가 비율 자체를 지정하고 `evidence.state: user_provided`로 기록한 경우에만 허용합니다. `MUST`
- `target`이 있으면 그대로 사용합니다. `target`이 없고 `min`과 `max`만 있으면 생성값은 `(min + max) / 2`로 계산합니다.
- RI 생성 입력에서 생략된 체형은 확정된 캐릭터 정보가 아닙니다. 생략된 부위를 임의로 강조하거나, 확정된 극단 부위를 다른 부위로 재분배하면 안 됩니다. `MUST`
- 한 부위의 극단값을 전체 체형 유형으로 일반화하면 안 됩니다. 예를 들어 극단적인 가슴 폭은 큰 골반과 굵은 허벅지와 넓은 어깨를 뜻하지 않습니다. `MUST`
- Reference가 직접 보여 주지 않고 RI 실행 입력에서도 생략된 부위는 새로운 시각적 극단으로 만들면 안 됩니다. `MUST`
- 단일 3/4 Reference의 화면 외곽을 정면 너비와 측면 깊이로 동시에 확장하면 안 됩니다. `contour_basis: user_target`도 시점과 투영의 한계를 없애지 않습니다. `MUST`
- 네 패널은 하나의 공유 체형 리그를 회전한 결과여야 합니다. `head_count`와 세로 기준점은 네 패널이 같은 생성값을 사용하고, 정면과 후면은 같은 정면 너비와 어깨 기울기를 사용합니다. `MUST`
- RI Run은 패널별 역측정값과 같은 경로의 패널 간 편차를 기록합니다. 각 패널이 MPD 범위 안에 들어와도 패널 간 편차가 계획의 `max_panel_spread`를 넘으면 채택하지 않습니다. `MUST`
- 서로 다른 후보의 패널을 섞거나 패널마다 따로 확대·축소해서 체형 편차를 숨기면 안 됩니다. `MUST`
- 한쪽만 보이는 좌우 부위는 RI 실행 입력이 총개수를 확정한 경우에만 가려진 반대쪽까지 생성합니다. 일반적인 대칭 해부로 개수를 늘리지 않습니다. `MUST`
- 추가·대체 신체 부위의 개수와 연결 관계를 일반적인 사람형보다 먼저 지킵니다.
- `extreme_regions`의 수치를 평균화하지 않습니다. 해당 부위를 맞추려고 `compensation_locks`의 어깨, 흉곽, 허리, 골반과 팔다리를 함께 바꾸지 않습니다.
- 성인 기본 기준복은 장식 없는 불투명한 무채색 스포츠 브라형 상의와 중간 밑위 전면·후면 커버형 기본 브리프입니다. 상의는 가슴 아래선에서 끝나고 브리프 허리밴드는 자연 허리선 아래에 있어야 하며, 하이웨이스트 브리프·보이쇼츠·쇼츠로 바꾸면 안 됩니다. `MUST`
- 성인 기본 기준복을 제공자가 거부하거나 이미지가 없으면 같은 Reference, MPD, RI 입력, 기준복과 Prompt를 바꾸지 않고 최대 5회 시도합니다. 다섯 번 모두 실패하면 한 단계 완화안으로 넘어갑니다. `MUST`
- 성인 기준복은 패널별 `body_reference_garment_acceptance`로 판정합니다. 스포츠 브라형 상의의 연속 앞판과 아래단, 브리프의 중간 밑위 허리밴드와 전후면 덮는 범위와 다리 파임을 각각 기록합니다. 한 패널이라도 재지 못하면 통과가 아닙니다. `MUST`
- 정확 기준복과 한 단계 완화복은 가슴·몸통·복부·골반·둔부·대퇴의 원래 외곽을 누르거나 파고들거나 새 돌출을 만들면 안 됩니다. 상의, 아래 밴드, 허리밴드, 다리 파임과 쇼츠 밑단을 패널별로 검사합니다. `MUST`
- 기준복이 신체 외곽을 바꾼 결과는 `garment_deformation_mismatch`입니다. 신체나 MPD를 후보에 맞추지 않고 기준복의 장력과 경계만 보정한 뒤 체형과 정체성을 다시 검사합니다. `MUST`
- 기준복은 체형과 별도로 한 번에 기준복만 보정합니다. 두 번 뒤에도 같은 항목이 실패하면 후보에 맞춰 기준을 낮추지 않고 `provider_constraint`로 끝냅니다. `MUST`
- 정확한 유저 시나리오가 같은 입력으로 5회 모두 제공자 제약에 걸리면 `provider_relaxed_garment_v1`을 한 번만 사용합니다. 기준복 블록만 높은 목선의 민소매 피트 크롭 상의와 짧은 피트 쇼츠로 바꾸고, Reference·MPD·체형·패널·나머지 Prompt는 유지합니다. `MUST`
- 완화 결과는 가려진 체형 경로를 `unmeasurable`로 남긴 `preview_only`입니다. 완화 입력도 5회 모두 실패하면 최종 `provider_constraint`로 끝내며 두 번째 완화안은 만들지 않습니다. `MUST`
- RI 후보는 체형과 기준복뿐 아니라 패널별 `reference_identity_acceptance`도 통과해야 합니다. 얼굴 외곽과 이목구비 배치, 홍채 기본색, 눈매, 피부 기본색, 헤어색과 실루엣, Reference에 보이는 머리 실루엣 특징을 대응 영역과 직접 비교합니다. `MUST`
- Reference 한 장에 인물이 여러 번 그려졌으면 비교에 쓴 영역과 crop 해시를 기록합니다. 영역끼리 같은 정체성 항목이 충돌하면 임의로 고르거나 섞지 않고 `source_conflict`로 남깁니다. `MUST`
- MPD가 머리 주변 돌출부의 구조를 확정하지 않았다면 RI 판정에서도 뿔·귀·장식으로 분류하지 않습니다. 보이는 개수, 위치, 큰 외곽과 색만 비교합니다. `MUST`
- RI 후보는 다른 판정보다 먼저 `turnaround_panel_acceptance`를 통과해야 합니다. 정면·3/4·측면·후면 전신 네 패널의 수, 순서, 실제 시점, 잘림 여부와 공통 배율을 확인합니다. `MUST`
- 정면 한 장, 중복 시점, 잘린 전신이나 패널별로 따로 확대·축소한 결과는 `panel_layout_mismatch`입니다. 누락된 패널의 체형·기준복·정체성은 통과가 아니라 `unmeasurable`입니다. `MUST`
- 미성년자 기준복은 장식 없는 불투명한 무채색 반소매 상의와 무릎 길이 하의입니다.
- `declared_age_group: unknown`은 RI 생성에서만 `adult`로 해석하고 성인 기본 기준복을 적용합니다. MPD의 필드값 자체를 바꾸거나 실제 설정 연령이 확인됐다고 기록하면 안 됩니다. `MUST`
- 연령 분류는 기준복만 정하며 체형을 바꾸는 근거로 사용하지 않습니다.

## 결과 판정과 기록

- 추가·대체 신체 부위의 개수나 연결이 다르면 `structural_mismatch`입니다.
- MPD 수치가 허용 오차를 벗어나거나 극단 부위가 평균화되면 `proportion_mismatch`입니다.
- 정확 입력과 한 단계 완화 입력이 각각 5회 모두 차단되어 이미지가 없으면 최종 `provider_constraint`입니다.
- 미확정 경로 때문에 결과를 검증할 수 없으면 해당 RI Run에서 Preview로 판정합니다. 이 상태를 MPD에 기록하지 않습니다.
- 한 번만 생성하는 시험에서는 자동으로 Prompt를 바꾸거나 재시도하지 않습니다.
- 원본 Reference와 결과를 나란히 놓거나 같은 눈금으로 겹친 뒤 가장 큰 차이부터 기록합니다. `MUST`
