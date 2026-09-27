# Costume & Props RI Generation Template 1.1

## 목적과 변경 관계

Costume Reference와 검증된 MPD를 사용해 의상의 부위별 디테일 시트 한 장을 생성합니다. 이 시트는 검수 전 RI 후보이며, Helper가 준비한 Prompt를 이미지 생성 모델에 전달한 뒤 만듭니다.

`Updates: Costume & Props RI Assembly Template 1.0`

`Obsoletes: crop Atlas를 최종 RI로 삼는 경로`

`Sunset: 2026-09-27`

원본 시트 복사와 crop Atlas는 판독·비교 자료로 쓸 수 있지만 새 RI 산출물은 아닙니다. 사용자가 제시한 3×2 이미지는 출력 구성 예시이지 모델에 첨부할 Reference가 아닙니다. `MUST`

## 입력과 Helper 경로

1. Costume Reference만 MPD의 `references` 순서대로 이미지 생성 모델에 첨부합니다. `MUST`
2. Helper는 MPD 생성 Prompt를 준비하고 사용자가 받은 MPD를 검증한 뒤 `MPD.ri.yml`을 컴파일합니다. 이어 RI 생성 Prompt에 이 입력을 삽입해 `RI.prompt.txt`를 만듭니다. `MUST`
3. 이미지 생성 모델에는 Costume Reference와 `RI.prompt.txt`만 전달합니다. 사용자 출력 예시나 Preview 후보를 디자인 Reference로 섞지 않습니다. `MUST`
4. 사용자에게 crop 좌표·계획 YAML을 요구하지 않습니다. Helper가 원본 crop SVG를 RI로 조립하지 않습니다. `MUST`

## 시트 구성

- 가로 3열×세로 2행의 여섯 패널을 사용합니다. 각 패널의 부위를 크게 그려 세부를 판독할 수 있어야 합니다. `MUST`
- 윗줄은 상체 앞면, 상체 뒷면, 허리·착용 장비를 보여 줍니다. 아랫줄은 팔·장갑, 하의·다리·신발, 분리된 의상·소품 구성품을 보여 줍니다. `MUST`
- 해당 의상에 없는 부위는 Reference와 MPD에 있는 중요한 부위로 대체합니다. 없는 부품을 만들거나 빈칸·작은 전신 반복으로 채우지 않습니다. `MUST`
- 정면·후면·분리 부품은 한 의상 세트의 형태, 색, 재질, 무늬와 부품 수가 서로 맞아야 합니다. `MUST`
- 얼굴·체형·헤어·배경보다 의상 구조를 우선합니다. 원본 인물의 신체 정체성을 새 RI의 요구사항으로 가져오지 않습니다. `MUST`
- `unknowns`에 해당하는 보이지 않는 구조는 최소한으로 연결합니다. 그 부분은 원본에서 관찰한 사실이 아니라 생성 추정이므로 결과 검수에서 따로 표시합니다. `MUST`

## 컴파일과 결과 판정

Compiler는 검증된 MPD에서 Reference의 순서·경로·해시, `clarifications`, `evidence`, `unknowns`를 `MPD.ri.yml`에 옮깁니다. 원본의 시각 정보를 긴 문장으로 재서술하거나 빈 공간을 새 설정으로 확정하지 않습니다. `MUST`

생성 직후 원본 Reference와 후보를 나란히 비교해 수량·좌우·레이어·색·재질·무늬·여밈·봉제선을 확인합니다. 출력 구성 예시와는 디자인이 아니라 패널 구성과 부위 판독성을 비교합니다. 가장 큰 차이를 먼저 기록하고 관찰과 추정을 구분합니다. `MUST`

Run에는 원본 Reference → MPD → `MPD.ri.yml` → `RI.prompt.txt` → 후보 이미지의 경로와 해시를 남깁니다. Result Review에는 패널별 원본 일치, 추정 영역, 실패 항목과 승인 여부를 기록합니다. Helper 검증 통과와 이미지 생성 성공만으로 채택 RI라고 선언하지 않습니다. `MUST`
