# Style RI Assembly Template 0.4

## 목적

Style MPD에 연결한 원본 Style Reference 또는 명시한 crop을 다시 그리지 않고 한 묶음으로 조립합니다. 생성 Calibration 이미지는 Style 전이 검증용 Preview로만 분리합니다.

## 입력

- 검증을 통과한 Style MPD
- MPD에서 컴파일한 Style RI 조립 입력
- `reference_ids` 순서대로 첨부한 원본 Reference

## 조립 규칙

1. Reference가 한 장이고 crop이 원본 전체면 원본 자체를 Style RI로 채택할 수 있습니다. `MAY`
2. crop이 지정됐으면 정규화 좌표로 기계적으로 잘라야 합니다. `MUST`
3. Reference가 여러 장이면 `image_number` 순서의 같은 크기 셀에 원본 또는 crop을 배치해야 합니다. `MUST`
4. 셀 안에서는 종횡비를 유지하고 남는 영역만 중립색 여백으로 둬야 합니다. 찌그러뜨리거나 임의로 잘라 채우면 안 됩니다. `MUST`
5. 이미지 위에 Reference ID, `copy_scope`, 캡션과 표식을 덧그리지 않습니다. 셀과 범위의 연결은 RI 조립 입력과 Run 기록이 보존합니다. `MUST`
6. 색 보정, 재채색, 필터, 선명화, 노이즈 제거와 생성형 보완을 적용하면 안 됩니다. `MUST`
7. 서로 다른 Reference를 한 이미지처럼 혼합하거나 평균내면 안 됩니다. `MUST`
8. Reference의 인물과 사물과 구도를 Style 조건으로 다시 해석하면 안 됩니다. `MUST`

## 선택적 Calibration Preview

표현 방식이 다른 주제에서도 유지되는지 시험하려면 중립 흉상, 재질 샘플과 환경을 생성할 수 있습니다. 이 결과는 Preview이며 Style RI가 아닙니다.

- Preview는 원본 Style RI와 나란히 비교해야 합니다. `MUST`
- 원본의 특정 인물, 꽃, 의상, 사물과 구도를 복사하면 실패입니다. `MUST`
- 필수 Style 범위와 선택 Style 범위를 따로 판정해야 합니다. `MUST`
- Preview에서 새로 생긴 표현을 MPD나 RI로 가져오면 안 됩니다. `MUST`
- 자동 Style 유사도 평가가 없다면 정량적으로 일치했다고 보고하면 안 됩니다. `MUST`

## 채택 규칙

- Style RI의 이미지 내용은 원본 또는 명시한 crop과 기계적 크기 조정에서만 와야 합니다. `MUST`
- 모든 Reference의 출처, 사용 범위, crop, `copy_scope`, 우선순위와 해시를 추적할 수 있어야 합니다. `MUST`
- 원본 종횡비가 바뀌거나 Reference 순서가 달라지면 채택하지 않습니다. `MUST`
- `unknowns`가 남은 조립 입력은 `Preview`로만 다루며 확정 RI로 채택하지 않습니다. `MUST`

## 조립 뒤 기록

- Style MPD ID, Schema 버전과 MPD 버전
- 원본 Reference의 첨부 순서, 경로, 출처, 사용 범위와 SHA-256
- Reference별 crop, 셀 배치와 `copy_scope`
- Style RI 파일의 SHA-256과 해상도
- Calibration Preview를 만들었다면 별도 Run ID, 입력, 결과와 사람의 판독
