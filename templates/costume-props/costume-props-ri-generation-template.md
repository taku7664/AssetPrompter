# Costume & Props RI Assembly Template 0.3

## 목적

의상 원본 Reference의 관찰 가능한 영역만 골라 한 장의 Costume & Props RI로 조립합니다. 생성 AI로 의상과 소품을 다시 그리지 않습니다.

## 입력

- `{costume_visual_references}`
- `{component_source_map}`
- `{crop_boxes}`

## 조립 규칙

1. 원본이 이미 판독 가능한 설정 시트이면 원본 자체를 RI로 채택해야 합니다. `SHOULD`
2. 여러 Reference가 필요하면 원본 영역을 자르고 크기만 조정해 한 장의 Atlas로 배치할 수 있습니다. `MAY`
3. 각 crop은 MPD의 레이어 또는 부품 ID와 원본 Reference ID를 기록해야 합니다. `MUST`
4. 형태와 색과 문양과 재질을 다시 그리거나 빈 뒷면과 내부 구조를 생성하면 안 됩니다. `MUST`
5. 원본에 없는 시점은 `unknowns`로 남겨야 합니다. `MUST`
6. Atlas 안에서 같은 부품을 실수로 중복해 개수가 바뀌지 않게 해야 합니다. `MUST`

## 선택적 착용 Preview

Character Identity RI에 의상을 입힌 생성형 이미지는 최종 합성을 시험하는 Preview입니다. Costume & Props RI가 아닙니다.

- Preview에서 새로 생긴 장식과 구조를 Costume MPD로 역수입하면 안 됩니다. `MUST`
- 원본과 다른 결과는 해당 Run의 생성 실패로 기록해야 합니다. `MUST`

## 채택 규칙

- RI의 모든 픽셀은 원본 Reference의 전체 이미지 또는 명시한 crop에서 와야 합니다. `MUST`
- MPD의 레이어와 부품 ID가 적어도 한 원본 영역에 연결돼야 합니다. `MUST`
- 수량과 해부학적 좌우가 원본과 MPD 양쪽에 맞아야 합니다. `MUST`
- 새로 그린 뒷면과 내부와 대체형이 없어야 합니다. `MUST`

## 조립 뒤 기록

- Costume & Props MPD ID와 버전
- 원본 Reference ID와 해시
- crop 좌표와 부품 대응표
- RI 해시와 해상도
- 누락되거나 확인하지 못한 영역
