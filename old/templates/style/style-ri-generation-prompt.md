첨부한 Style Reference를 다시 그리지 말고, 아래 RI 조립 입력에 따라 원본 또는 crop을 한 장의 Style RI로 조립하세요.

[RI 조립 입력]

{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}

[Reference 순서]

첨부 이미지는 RI 조립 입력의 reference_ids 순서와 같습니다.
각 이미지는 같은 ID의 crop_box_normalized와 copy_scope에만 연결하세요.

[작업]

1. 각 Reference를 crop_box_normalized로 기계적으로 자르세요.
2. Reference가 한 장이고 crop이 원본 전체면 원본을 그대로 출력하세요.
3. Reference가 여러 장이면 image_number 순서대로 왼쪽에서 오른쪽, 위에서 아래로 같은 크기 셀에 배치하세요.
4. 셀 수에 맞는 가장 작은 직사각형 격자를 사용하세요. 열 수는 행 수보다 하나 이상 많아지지 않게 하세요.
5. 각 crop은 종횡비를 유지한 채 셀 안에 전부 보이게 맞추고, 남는 영역만 중립 회색 여백으로 두세요.
6. 이미지 위에 ID, copy_scope, 번호, 캡션과 범례를 쓰지 마세요. 순서와 범위는 외부 RI 조립 입력이 보존합니다.

[금지]

- 원본 Reference 재생성, 회화적 보정, 색 변경, 재채색, 필터, 선명화와 노이즈 제거
- 여러 Reference를 한 이미지처럼 혼합하거나 평균냄
- 셀을 채우려고 원본 종횡비를 바꾸거나 지정한 crop 밖을 임의로 자름
- Reference의 캐릭터, 헤어, 의상, 사물, 표정, 자세, 구도와 배경 내용을 Style 조건으로 다시 해석
- 생성형 Calibration Preview를 Style RI에 포함
- 텍스트, 번호, 캡션, 로고와 워터마크 추가

[출력]

한 장의 Style RI만 출력하세요. 설명문과 별도 Preview를 추가하지 마세요.
output_status가 preview_only이면 이미지 안에 상태 문구를 넣지 말고 산출물의 외부 기록에서만 Preview로 취급하세요.
