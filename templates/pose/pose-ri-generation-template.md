# Pose RI Assembly Template 0.3

## 목적

Pose Reference와 MPD 좌표로 직접 그린 골격 가이드를 나란히 배치해 Pose RI를 만듭니다. 생성 마네킹은 RI의 필수 요소가 아닙니다.

## 입력

- `{pose_visual_reference}`
- `{rendered_skeleton_guide}`
- `{reference_crop_box}`

## 조립 규칙

1. Pose Reference는 원본 그대로 사용하거나 자세가 보이는 범위만 기계적으로 잘라야 합니다. `MUST`
2. 골격 가이드는 `landmarks_normalized`, `z_order`, 접지점과 무게 중심을 수치로 직접 그려야 합니다. `MUST`
3. 원본 자세와 골격 가이드의 프레임과 바닥선을 맞춰 나란히 배치해야 합니다. `MUST`
4. 가려진 관절은 가이드에서 추정 관절처럼 보이게 그리면 안 됩니다. `MUST`
5. Reference의 체형과 의상과 얼굴을 Pose 권위 정보로 취급하면 안 됩니다. `MUST`

## 선택적 마네킹 Preview

생성형 마네킹은 자세 전이 가능성을 시험하는 Preview입니다. Pose RI가 아닙니다.

- Preview가 관절 좌표를 벗어나도 MPD와 골격 가이드를 바꾸면 안 됩니다. `MUST`
- 주요 관절점 차이가 `0.05`를 넘으면 Preview Run을 실패로 기록해야 합니다. `SHOULD`

## 채택 규칙

- 골격 가이드의 좌표를 역측정했을 때 MPD 값과 `0.005` 이내여야 합니다. `MUST`
- 좌우와 앞뒤와 접지 관계가 MPD와 같아야 합니다. `MUST`
- 원본 crop에 회화적 보정이나 재생성이 없어야 합니다. `MUST`

## 조립 뒤 기록

- Pose MPD ID와 버전
- 원본 Reference와 골격 가이드의 해시
- crop과 정렬 좌표
- 좌표 역측정 결과
- 최종 RI 해시
