# Character Identity RI Generation Template 0.4

## 목적

원본 Character Reference와 MPD 수치로 직접 그린 체형 가이드를 함께 사용해 4면도를 생성하고 Character Identity RI를 조립합니다. 얼굴과 헤어의 모양과 색은 원본 이미지를 직접 따릅니다.

## 생성 전 입력

- `{character_visual_references}`
- `{rendered_body_guide}`
- `{declared_age_group}`
- `{located_features_table}`
- `{hard_constraints_block}`
- `{unknowns_block}`
- `{body_reference_garment_block}`

체형 가이드는 생성 전에 `proportion_guide` 수치만 사용해 결정론적으로 그려야 합니다. `MUST`

## 연령별 기준복

- `adult`: 무늬와 장식이 없는 불투명한 중립 속옷을 사용합니다. `MUST`
- `minor`: 불투명한 반소매 상의와 무릎 길이 하의를 사용합니다. 속옷과 수영복 지시는 넣지 않습니다. `MUST`
- `unknown`: 사용자가 연령 분류를 제공하기 전에는 생성하지 않습니다. `MUST`
- 연령 분류는 기준복만 고르며 체형을 바꾸지 않습니다. `MUST`

## 외부 이미지 생성 AI용 프롬프트

```text
[작업]

첨부한 Character Reference의 동일 인물을 네 각도에서 보여 주는 전신 Turnaround를 생성하세요.
얼굴, 눈, 피부와 헤어는 Character Reference를 직접 따르세요.
신체 비율과 관절 높이와 가로 너비는 첨부한 체형 가이드를 직접 따르세요.

[Reference 역할]

Character Reference: 얼굴, 눈, 피부, 헤어와 확인 가능한 신체 특징
체형 가이드: 머리 대비 전신 높이, 관절 높이, 목·어깨·흉곽·허리·골반 너비와 어깨 기울기

[위치가 중요한 특징]

{located_features_table}

[확인하지 못한 영역]

{unknowns_block}
새 문양과 신체 표식과 비대칭 특징을 추가하지 마세요.

[기준복]

{body_reference_garment_block}
원본 의상과 갑옷과 무기와 장신구를 복사하지 마세요.

[패널]

한 화면을 같은 너비의 세로 패널 네 개로 나누세요.
1. 전신 정면 0도
2. 전신 3/4 약 45도
3. 전신 측면 90도
4. 전신 후면 180도

네 패널의 머리 높이와 발바닥과 카메라 높이를 맞추고 정투영에 가깝게 표현하세요.
중립 직립 자세와 중립 표정, 밝은 단색 배경과 평평한 조명을 사용하세요.

[반드시 유지]

{hard_constraints_block}

[금지]

Reference를 글로 재해석해 얼굴과 헤어를 재디자인하지 마세요.
체형 가이드보다 어깨를 넓히거나 몸통을 길게 만들지 마세요.
패널마다 얼굴과 헤어와 체형을 바꾸지 마세요.
확인하지 못한 신체 표식과 장식을 추가하지 마세요.
성적 분위기와 노출을 강조하지 마세요.
텍스트와 번호와 캡션과 로고와 워터마크를 넣지 마세요.
```

## RI 조립 규칙

1. 입력에 사용한 체형 가이드를 첫 패널에 그대로 둡니다. 다시 생성하면 안 됩니다. `MUST`
2. 가이드 오른쪽에 생성한 정면과 3/4과 측면과 후면을 배치합니다. `MUST`
3. 가이드와 네 시점의 두개골 윗점과 발바닥과 바닥선을 맞춥니다. `MUST`
4. MPD 수치와 가이드 이미지의 역측정값이 일치하는지 확인합니다. `MUST`

## 채택 규칙

- 원본 Reference와 4면도를 나란히 놓고 얼굴과 헤어와 신체 특징을 비교합니다. `MUST`
- 체형 가이드와 각 패널을 겹치거나 같은 눈금에서 비교합니다. `MUST`
- `head_count`는 목표에서 `0.25`등신 이내, 세로 기준점은 `0.03` 이내, 가로 비율은 `0.15` 이내, 어깨 기울기는 `3도` 이내를 통과 기준으로 권장합니다. `SHOULD`
- 기준점을 잴 수 없으면 통과가 아니라 `unmeasurable`로 기록합니다. `MUST`
- 반복 실패 시 MPD를 결과에 맞춰 바꾸지 않고 `provider_constraint`로 끝냅니다. `MUST`

## 생성 뒤 기록

- MPD ID와 버전
- 입력 Reference와 체형 가이드의 해시
- 컴파일된 프롬프트와 생성 설정
- 후보와 조립 RI의 해시
- 원본과 체형 가이드 대비 차이
- 채택 보류 폐기 판단 또는 `provider_constraint`
