# Character Template

이 폴더에는 Character MPD와 Character Identity RI를 만들 때 사용하는 범용 Template을 둡니다.

## 파일

- `character-mpd-authoring-template.md`: 원본 자료에서 Character MPD를 작성하는 규칙과 YAML 골격
- `character-identity-ri-generation-template.md`: 4면도를 생성하고 MPD 수치로 그린 체형 기준 패널과 합쳐 RI를 만드는 규칙

## 현재 범위

Character MPD는 사용자가 제공한 연령 분류와 얼굴과 눈과 헤어와 피부와 체형과 신체 표식을 기록합니다. 연령 분류는 의상 안전 경로에만 사용하며 체형을 바꾸는 근거로 사용하지 않습니다. 의상과 무기와 장신구는 이후 Costume and Props MPD에서 다룹니다.

Character MPD Template과 Character Identity RI Generation Template의 현재 기준 버전은 `0.3`입니다. Character 01과 Character 03 검증으로 세로와 가로 체형 규칙, 연령별 기준복, 실패 판정 절차를 확인했습니다. 생성 수단이 수치를 지키지 못한 결과는 Template 실패로 숨기지 않고 `provider_constraint`로 기록합니다.
