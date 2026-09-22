# Style RI Assembly Template 0.3

## 목적

Style MPD에 연결한 원본 Style Reference를 그대로 모아 Style RI를 만듭니다. 생성 Calibration 이미지는 Style 전이 검증용 Preview로 분리합니다.

## 입력

- `{style_visual_references}`
- `{reference_scope_table}`
- `{crop_boxes}`

## 조립 규칙

1. Reference가 한 장이면 원본 자체를 Style RI로 채택할 수 있습니다. `MAY`
2. Reference가 여러 장이면 원본 또는 명시한 crop을 같은 크기의 셀에 배치해야 합니다. `MUST`
3. 각 셀은 MPD의 Reference ID와 `copy_scope`에 연결돼야 합니다. `MUST`
4. 색 보정과 재채색과 필터와 재생성을 적용하면 안 됩니다. `MUST`
5. 서로 충돌하는 표현 범위를 한 셀처럼 합성하면 안 됩니다. `MUST`

## 선택적 Calibration Preview

표현 방식이 다른 주제물에서도 유지되는지 시험하려면 중립 흉상, 재질 샘플과 환경을 생성할 수 있습니다. 이 결과는 Preview이며 Style RI가 아닙니다.

- Preview는 원본 Reference와 나란히 비교해야 합니다. `MUST`
- 원본의 특정 꽃, 인물, 의상과 사물을 복사하면 실패입니다. `MUST`
- Preview 결과를 보고 Style MPD에 장문 설명을 추가하면 안 됩니다. `MUST`

## 채택 규칙

- Style RI의 모든 픽셀이 원본 또는 명시한 crop에서 와야 합니다. `MUST`
- 모든 Reference의 출처와 사용 범위와 해시가 추적돼야 합니다. `MUST`
- 크기 조정 때문에 원본 종횡비가 찌그러지면 안 됩니다. `MUST`

## 조립 뒤 기록

- Style MPD ID와 버전
- 원본 Reference 출처와 해시
- crop과 배치 좌표
- Style RI 해시와 해상도
- Calibration Preview를 만들었다면 별도 Run ID와 판독 결과
