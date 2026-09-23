첨부한 Pose Reference를 다시 그리지 말고, 아래 RI 조립 입력에 따라 원본 crop과 수치 골격을 한 장에 조립하세요.

[RI 조립 입력]

{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}

[Reference 순서]

첨부 이미지는 RI 조립 입력의 reference_ids 순서와 같습니다.
pose.frame.source_reference_id가 가리키는 이미지만 pose source 패널에 사용하세요.

[작업]

1. source_reference_id의 원본을 crop_box_normalized로 기계적으로 자르세요.
2. 원본 crop의 픽셀, 색과 형태를 다시 그리거나 보정하지 마세요.
3. 같은 pose frame에 좌표가 있는 landmarks를 정확히 그리세요.
4. connections는 두 관절점이 모두 있을 때만 그리세요.
5. 무게 중심, 바닥선, 접지와 하중, 앞뒤 관계는 입력에 값이 있을 때만 표시하세요.
6. 해부학적 왼쪽과 오른쪽은 서로 다른 고정 색으로 구분하고 범례를 넣으세요.
7. pose source와 numeric skeleton을 같은 크기의 두 패널로 나란히 배치하세요.
8. 두 패널의 종횡비와 바닥선을 맞추세요.

[금지]

- 원본 Reference 재생성, 회화적 보정, 색 변경과 형태 변경
- 가려졌거나 좌표가 없는 관절의 위치 추정
- Reference의 캐릭터 정체성, 체형, 의상, 표정과 화풍을 Pose 조건으로 재해석
- 입력에 없는 관절, 연결선, 접지점과 앞뒤 관계 추가
- 생성형 마네킹을 Pose RI에 포함

[출력]

한 장의 Pose RI만 출력하세요. 설명문, 별도 마네킹, 장식과 워터마크를 추가하지 마세요.
output_status가 preview_only이면 화면에 상태 문구를 넣지 말고 산출물의 외부 기록에서만 Preview로 취급하세요.
