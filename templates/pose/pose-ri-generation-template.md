# Pose RI Assembly Template 0.4

## 목적

Pose Reference의 원본 crop과 MPD 수치로 직접 그린 골격 가이드를 나란히 배치해 Pose RI를 만듭니다. 생성형 AI로 Reference나 골격을 다시 그리지 않습니다.

## 입력

- 검증을 통과한 Pose MPD
- `compile-pose-ri-input.mjs`가 만든 RI 조립 입력
- RI 조립 입력의 `reference_ids` 순서로 정렬한 원본 Reference

## 조립 규칙

1. `pose.frame.source_reference_id`가 가리키는 원본을 `crop_box_normalized`로 기계적으로 잘라야 합니다. `MUST`
2. 원본 crop의 픽셀을 다시 그리거나 회화적으로 보정하면 안 됩니다. `MUST`
3. 골격 가이드는 좌표가 있는 `landmarks`와 두 끝점이 모두 있는 `connections`만 수치로 직접 그려야 합니다. `MUST`
4. `occluded`, `out_of_frame`, `unknown` 관절을 추정 위치에 그리면 안 됩니다. `MUST`
5. 무게 중심, 바닥선, 접지와 하중, 앞뒤 관계는 MPD에 값이 있을 때만 표시해야 합니다. `MUST`
6. 원본 crop과 골격 가이드는 같은 종횡비와 바닥선을 유지해 나란히 배치해야 합니다. `MUST`
7. 해부학적 왼쪽과 오른쪽을 서로 다른 고정 색으로 표시하고 범례를 넣어야 합니다. `MUST`
8. Reference의 체형과 의상과 얼굴을 Pose의 권위 정보로 취급하면 안 됩니다. `MUST`
9. 조립기는 Reference를 찾지 못하거나 crop 범위가 잘못됐거나 연결선이 없는 관절을 참조하면 중단해야 합니다. `MUST`

## 출력 패널

한 화면을 같은 크기의 두 패널로 나눕니다.

1. `pose source`: 원본 Reference crop
2. `numeric skeleton`: 같은 pose frame에 그린 수치 골격

골격 패널에는 다음 항목만 표시합니다.

- 관절점 ID 또는 짧은 범례
- 연결선
- 무게 중심
- 바닥선과 접지점
- 해부학적 좌우 색 범례
- 필요한 앞뒤 관계

## 선택적 마네킹 Preview

생성형 마네킹은 자세 전이 가능성을 시험하는 Preview일 뿐 Pose RI가 아닙니다.

- Preview에서 새로 생긴 관절 위치나 손발 모양을 MPD나 RI로 가져오면 안 됩니다. `MUST`
- Preview가 관절 좌표를 벗어나도 MPD와 골격 가이드를 바꾸면 안 됩니다. `MUST`
- 좌표가 있는 주요 관절점의 최대 절대 차이가 `0.05`를 넘으면 Preview Run을 실패로 기록해야 합니다. `SHOULD`

## 채택 규칙

- 골격 가이드의 관절점을 역측정했을 때 MPD 값과 x, y 각각 `0.005` 이내여야 합니다. `MUST`
- 좌우와 앞뒤와 접지 관계가 MPD와 같아야 합니다. `MUST`
- 원본 crop에 재생성, 보정, 색 변경과 형태 변경이 없어야 합니다. `MUST`
- RI 조립 입력에 `output_status: preview_only`가 있으면 미확정 항목을 해결하기 전까지 채택 RI로 승인하면 안 됩니다. `MUST`

## 조립 뒤 기록

- Pose MPD ID, Schema 버전과 MPD 버전
- RI 조립 입력 Compiler 버전
- 원본 Reference와 골격 가이드의 SHA-256
- 사용한 crop과 패널 정렬 좌표
- 좌표 역측정 결과
- 최종 RI SHA-256
- 채택, 반려 또는 Preview 상태와 판정 이유
