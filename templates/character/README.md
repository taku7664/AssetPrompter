# Character Template

이 폴더에는 Character MPD와 Character Identity RI를 만들 때 사용하는 범용 Template을 둡니다.

## 파일

- `character-mpd-authoring-template.md`: 원본 자료에서 Character MPD를 작성하는 규칙과 YAML 골격
- `character-identity-ri-generation-template.md`: 4면도를 생성하고 MPD 수치로 그린 체형 기준 패널과 합쳐 RI를 만드는 규칙

## 현재 범위

원본 Reference는 얼굴과 눈과 헤어와 피부의 시각 정보 본체입니다. Character MPD는 사용자가 제공한 연령 분류와 체형 수치, 신체 특징의 개수와 좌우와 위치만 보완합니다. 연령 분류는 기준복을 고를 때만 사용하며 체형을 바꾸는 근거로 사용하지 않습니다. 의상과 무기와 장신구는 Costume and Props MPD에서 다룹니다.

Character MPD Template과 Character Identity RI Generation Template의 현재 기준 버전은 `0.4`입니다. `0.4`는 `0.3`의 체형 수치 규칙을 유지하면서 얼굴과 헤어의 장문 묘사를 없애고 원본 이미지와 체형 가이드를 생성 입력에 직접 사용합니다. 생성 수단이 수치를 지키지 못한 결과는 `provider_constraint`로 기록합니다.
