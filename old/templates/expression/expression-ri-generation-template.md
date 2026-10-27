# Expression RI Assembly Template 0.3

## 목적

Expression MPD의 원본 표정 Reference 한 장을 손상 없이 Expression RI 한 장으로 채택합니다. 전체 이미지에서 표정이 너무 작으면 얼굴 영역만 기계적으로 자릅니다. 생성 AI로 표정을 다시 그리지 않습니다.

## 입력

- `{canonical_expression_reference}`
- `{face_crop_box}`
- `{minimum_face_resolution}`

## 조립 규칙

1. 원본에 얼굴이 충분히 크게 보이면 원본 이미지 자체를 RI로 채택해야 합니다. `MUST`
2. 얼굴이 작으면 회전과 원근 보정 없이 직사각형으로 잘라 RI를 만들 수 있습니다. `MAY`
3. 자르기와 무손실 방향 보정 외에 눈썹과 눈과 입과 피부를 다시 그리거나 보정하면 안 됩니다. `MUST`
4. 배경 제거가 얼굴 경계를 바꿀 수 있으면 배경을 그대로 유지해야 합니다. `MUST`
5. 얼굴 해상도나 가림 때문에 표정을 판독할 수 없으면 생성으로 보충하지 말고 `insufficient_reference`로 끝내야 합니다. `MUST`
6. MPD 1개에는 RI 1장만 연결해야 합니다. `MUST`

## 선택적 전이 Preview

표정이 다른 캐릭터에 어떻게 적용되는지 시험하기 위해 생성형 전이 이미지를 만들 수 있습니다. 이 이미지는 Run의 Preview이며 Expression RI가 아닙니다.

- 파일명과 기록에서 `preview`라고 밝혀야 합니다. `MUST`
- MPD의 `selected_ri_id`에 연결하면 안 됩니다. `MUST`
- Preview가 원본 표정과 다르더라도 원본 MPD나 RI를 고치면 안 됩니다. `MUST`

## 채택 규칙

- RI와 원본 Reference를 겹쳤을 때 얼굴 픽셀이 자르기 범위 안에서 달라지지 않아야 합니다. `MUST`
- 얼굴 전체와 표정에 필요한 눈썹, 눈, 볼, 입과 턱이 보여야 합니다. `MUST`
- Contact Sheet와 여러 후보를 한 장에 넣으면 안 됩니다. `MUST`

## 조립 뒤 기록

- Expression MPD ID와 버전
- 원본 Reference 해시
- 원본 사용 또는 자르기 여부와 좌표
- RI 해시와 해상도
- 채택 또는 `insufficient_reference` 판단
