# Pose & Composition Mannequin RI Template 0.5

`Updates: Pose RI Assembly 0.4`

`Obsoletes: Composition Guide RI 0.1`

## 목적

Pose의 관절 관계와 Composition의 화면 배치를 한 장에서 확인할 수 있는 중립 마네킹 RI를 만듭니다. 골격은 마네킹을 배치하는 내부 수치 가이드이며 최종 RI에 노출하지 않습니다.

## 입력

- 검증을 통과한 Pose MPD 0.4
- `compile-pose-ri-input.mjs`가 만든 RI 조립 입력
- Pose 원본 Reference

## 조립 규칙

1. 출력 캔버스는 `composition.canvas.aspect_ratio`를 그대로 따라야 합니다. `MUST`
2. `composition.pose_subject_id`가 가리키는 bbox 안에 Pose 마네킹을 배치해야 합니다. `MUST`
3. `pose_frame`의 landmark를 bbox 안으로 선형 매핑하고 연결 관계로 마네킹 관절을 구성해야 합니다. `MUST`
4. 골격점, 골격선, 해부학적 좌우 색 범례를 최종 RI에 표시하면 안 됩니다. `MUST`
5. 마네킹은 얼굴, 헤어, 의상, 성별 특징과 원본 체형을 복사하지 않는 무채색 중립 인체여야 합니다. `MUST`
6. 가려졌거나 좌표가 없는 관절을 추정해 추가하면 안 됩니다. `MUST`
7. MPD에 있는 앞뒤 관계는 마네킹 부위의 그리기 순서에 반영해야 합니다. `MUST`
8. 지평선, 다른 피사체 bbox와 anchor는 Composition 값이 있을 때만 표시해야 합니다. `MUST`
9. 원본 Reference는 자세 판독 근거로만 사용하고 최종 RI 패널에 복사하지 않습니다. `MUST`
10. 원본 Reference를 찾지 못하거나 해시가 다르거나 pose subject가 없으면 조립을 중단해야 합니다. `MUST`

## 출력

한 장의 캔버스에 다음을 표시합니다.

- 중립 마네킹
- 마네킹이 들어가는 pose subject bbox
- 화면 3분할선
- 값이 있는 지평선과 anchor
- 다른 피사체의 단순 배치 상자

제목, 상태 문구, 출처 문구, 원본 사진과 수치 골격 패널은 넣지 않습니다.

## 채택 규칙

- landmark를 출력 bbox에서 역측정했을 때 MPD `pose_frame` 값과 x, y 각각 `0.005` 이내여야 합니다. `MUST`
- 마네킹 bbox는 `composition.subjects[].bbox`와 정규화 기준 `0.005` 이내여야 합니다. `MUST`
- 캔버스 종횡비와 지평선과 anchor가 MPD 값과 같아야 합니다. `MUST`
- 마네킹에 골격 표시나 원본 인물의 외형 정보가 남아 있으면 반려해야 합니다. `MUST`
- RI 조립 입력에 `output_status: preview_only`가 있으면 미확정 항목을 해결하기 전까지 승인하면 안 됩니다. `MUST`

## 조립 뒤 기록

- Pose MPD ID, Schema 버전과 MPD 버전
- RI Compiler와 Assembler 버전
- 원본 Reference와 최종 RI SHA-256
- 캔버스 크기와 pose subject bbox
- landmark 좌표 역측정 결과
- 채택, 반려 또는 Preview 상태와 판정 이유
