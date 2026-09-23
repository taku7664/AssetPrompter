# MPD와 RI Template

이 폴더에는 AssetPrompter가 다루는 여섯 종류의 MPD와 RI 작성 규격이 있습니다.

| 종류 | MPD 한 개가 설명하는 대상 | RI 형태 | 현재 버전 |
| --- | --- | --- | --- |
| [Character](character/README.md) | 한 캐릭터의 시각 정체성과 체형 | 4면도와 선택 체형 가이드 | MPD 0.10 / RI 0.12 |
| [Expression](expression/README.md) | 표정 Reference 한 장 | 원본 또는 얼굴 crop 한 장 | MPD 0.2 / RI 0.3 |
| [Costume & Props](costume-props/README.md) | 의상과 소품 한 세트 | 원본 시트 또는 crop Atlas | MPD 0.2 / RI 0.3 |
| [Pose](pose/README.md) | 한 자세 | 원본 자세와 수치 골격 | MPD 0.2 / RI 0.3 |
| [Style](style/README.md) | 일관된 표현 규칙 하나 | 원본 Style Reference 묶음 | MPD 0.2 / RI 0.3 |
| [Composition](composition/README.md) | 화면 구도 하나 | 수치로 직접 그린 가이드 | 0.1 |

## 공통 원칙

- Reference와 RI는 형태와 색과 질감 같은 시각 정보의 본체입니다.
- MPD는 이미지 연결 관계와 적용 범위, 개수와 좌우, 좌표와 비율처럼 합성기가 따로 알아야 할 값만 기록합니다.
- 이미지를 자연어로 길게 다시 묘사하지 않습니다.
- MPD는 사용자가 지정한 정보와 Reference에서 판독한 정보만 확정값으로 기록합니다.
- 보이지 않거나 확인할 수 없는 정보는 `null` 또는 `unknowns`로 남깁니다.
- 사용자가 적지 않은 값이 산출에 꼭 필요하면 추정값임을 밝히고 별도 확인 대상으로 둡니다.
- 각 MPD의 권위 범위는 해당 Template이 정합니다. Character 0.10은 같은 고정 범위를 MPD마다 반복하지 않습니다. 아직 개편하지 않은 다른 Template에는 `authority_scope`가 남아 있습니다.
- RI는 해당 MPD를 사람이 빠르게 판독하기 위한 기준 이미지입니다.
- 프로그램은 MPD와 채택한 RI 한 장의 연결을 별도 자산 기록으로 관리합니다. Character MPD 0.10에는 후속 산출물 ID를 넣지 않습니다. 아직 개편하지 않은 다른 Template에는 `ri_binding`이 남아 있습니다.
- 원본을 보존한 crop과 Atlas를 제외한 생성형 후보와 보조 Preview는 RI가 아닙니다.
- 생성형 AI가 MPD를 반복해서 지키지 못해도 MPD를 결과물에 맞춰 고치지 않습니다. 해당 Run을 실패로 기록합니다.

## 합성 우선순위

여러 MPD를 함께 쓸 때 각 항목은 담당 MPD에서만 가져옵니다.

| 항목 | 권위가 있는 MPD |
| --- | --- |
| 신체, 얼굴, 머리 | Character |
| 표정 | Expression |
| 의상, 장비, 액세서리, 소품 | Costume & Props |
| 관절 배치, 체중, 접지 | Pose |
| 선, 채색, 명암, 재질 표현 | Style |
| 화면 배치, 여백, 지평선 | Composition |

담당 MPD가 없으면 다른 MPD나 Reference에서 그 항목을 임의로 끌어오지 않습니다.
