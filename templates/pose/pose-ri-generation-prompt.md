첨부한 Pose Reference와 아래 RI 조립 입력을 사용해 Pose·Composition 중립 마네킹 RI 한 장을 만드세요.

[RI 조립 입력]

{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}

[작업]

1. composition.canvas.aspect_ratio와 같은 캔버스를 만드세요.
2. composition.pose_subject_id가 가리키는 bbox 안에 중립 마네킹을 배치하세요.
3. pose landmarks와 connections는 마네킹 관절을 구성하는 내부 가이드로만 사용하세요.
4. 앞뒤 관계는 마네킹 부위의 그리기 순서에 반영하세요.
5. 값이 있는 지평선, anchor와 다른 피사체 bbox를 구도 가이드로 표시하세요.
6. 마네킹은 무채색이며 얼굴, 헤어, 의상, 성별 특징과 원본 체형을 복사하지 않아야 합니다.

[금지]

- 최종 RI에 골격점, 골격선과 해부학적 좌우 색 범례 표시
- 원본 Reference 사진을 최종 RI 패널에 복사
- 원본 인물의 얼굴, 의상, 체형과 표정 재현
- 좌표가 없는 관절이나 장면 요소 추정
- 입력에 없는 피사체와 배경 추가
- 제목, 상태 문구, 출처 문구와 워터마크 추가

[출력]

구도 캔버스 안에 중립 마네킹을 배치한 Pose·Composition RI 한 장만 출력하세요. 설명문을 덧붙이지 마세요.
