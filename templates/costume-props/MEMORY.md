# Costume & Props Template 작업 규칙

## 적용

- 작업자는 Costume & Props MPD, Costume & Props RI, 이 폴더의 Template 또는 Prompt 관련 작업을 처음 시작할 때 이 파일을 먼저 읽습니다. `MUST`
- 이 파일은 작업자용 규칙과 사용 절차를 보관합니다. 이미지 판독 모델이나 이미지 생성 모델에 그대로 보내지 않습니다. `MUST`

## 문서 역할 분리

- `costume-props-mpd-generation-prompt.md`에는 이미지 판독 모델에 실제로 보낼 문장만 둡니다. `MUST`
- `costume-props-ri-generation-prompt.md`에는 이미지 생성 모델에 실제로 보낼 RI 후보 생성 지시만 둡니다. `MUST`
- `costume-props-preview-generation-prompt.md`에는 선택적 생성 Preview 시험에 실제로 보낼 문장만 둡니다. `MUST`
- 실행용 Prompt에 사용법, 결과 판정, 재시도 절차, 링크, 버전 변경 설명과 작업자용 주석을 넣으면 안 됩니다. `MUST`
- MPD 작성 규격과 RI 후보 생성·검수·채택 규칙은 상세 Template에 둡니다. 작업자가 알아야 할 반복 규칙과 이전 검증 사례의 지위는 이 파일에 둡니다. `MUST`
- 생성 Preview Prompt를 RI 생성 Prompt라고 부르면 안 됩니다. Preview는 RI가 아닙니다. `MUST`

## 입력 순서

- 여러 MPD를 함께 사용할 때는 `mpd_number` 오름차순으로 정렬합니다. `MUST`
- 각 MPD의 `references`는 MPD 작성 Run에 실제로 첨부하는 이미지 순서대로 정렬합니다. `MUST`
- `image_number`는 1부터 시작하며 같은 MPD 안에서 중복되면 안 됩니다. `MUST`
- 외부 모델용 Prompt에서는 파일명이나 내부 ID 대신 `1번째 이미지`, `2번째 이미지`처럼 실제 첨부 순서로 가리킵니다. `MUST`
- 이미지 순서가 바뀌면 MPD의 번호도 실제 Run에 맞춰 다시 기록합니다. 과거 Run의 번호를 현재 Run에 그대로 가져오면 안 됩니다. `MUST`

## MPD 작성 원칙

- Costume & Props MPD 한 개는 동시에 착용하거나 사용하는 한 세트만 설명합니다. 함께 쓰지 않는 변형은 별도 MPD로 나눕니다. `MUST`
- Reference가 형태·색·재질·문양·봉제선과 눈에 보이는 착장 관계를 전달합니다. MPD가 이를 긴 자연어로 다시 묘사하면 안 됩니다. `MUST`
- `clarifications`에는 수량, 해부학적 좌우, 생성기가 혼동하기 쉬운 레이어 관계, 사용자가 알려 준 숨은 결합, 상호 배타적 변형과 소품 사용 관계만 기록합니다. `MUST`
- 한쪽에만 있는 부품을 반대편에 복제하면 안 됩니다. 좌우는 캐릭터 자신의 해부학적 좌우로 기록합니다. `MUST`
- 이미지에서 보이지 않는 구조를 사용자가 정하지 않았다면 값을 만들지 말고 `unknowns`에 남깁니다. `MUST`
- 관찰값, 사용자 제공값, 추정값과 확인 불가 값을 `observed`, `user_provided`, `inferred`, `unknown`으로 구분합니다. `MUST`
- 몸에 고정된 신체 부위와 착탈식 장비를 구분합니다. 확정할 수 없으면 Costume 또는 Character 중 하나로 단정하지 말고 `unknowns`에 남깁니다. `MUST`
- MPD에는 목표 명세와 작성 근거만 기록합니다. 작성·검토 상태, RI 선택, Preview와 결과 판정, 출력 해시는 별도 Run과 Result Review에 기록합니다. `MUST`
- 생성 결과에 맞춰 MPD의 수량, 좌우, 레이어 관계와 미확정 값을 바꾸면 안 됩니다. `MUST`

## RI 후보 생성 원칙

- 의상 RI 후보는 원본 Costume Reference와 검증된 MPD를 바탕으로 이미지 생성 모델이 만든 부위별 디테일 시트입니다. 원본 복사본과 crop Atlas는 판독·비교 자료일 뿐 새 RI 산출물이 아닙니다. `MUST`
- 공용 Helper는 MPD 0.6을 검사해 `MPD.ri.yml`을 만들고, RI 생성 Prompt에 삽입해 `RI.prompt.txt`를 준비합니다. Helper의 Prompt 경로는 이미지를 생성하거나 결과를 승인하지 않습니다. `MUST`
- 이미지 생성 모델에는 MPD의 `references` 순서대로 원본 Costume Reference만 이미지로 첨부하고 `RI.prompt.txt`를 전달합니다. 사용자가 제시한 출력 예시는 패널 구성과 판독성을 비교하는 기준일 뿐 디자인 Reference로 첨부하지 않습니다. `MUST`
- 출력은 3열×2행 여섯 패널에서 상체 앞·뒤, 허리·장비, 팔·장갑, 하의·다리·신발, 분리된 의상·소품을 각각 크게 보여 줍니다. 해당 세트에 없는 부위는 실제 있는 주요 부위로 대체하고, 작은 전신을 반복하거나 없는 부품으로 칸을 채우지 않습니다. `MUST`
- 원본에서 보이지 않는 후면·내부·분리 형태는 관찰 사실이 아닙니다. 꼭 표현해야 한다면 보이는 구조를 최소한으로 이어 그리고, 결과 검수에서 추정 영역으로 따로 표시합니다. 새 장식·여밈·소품·변형을 만들면 안 됩니다. `MUST`
- Helper 검증 통과와 이미지 생성 성공은 RI 후보 생성 단계입니다. 원본과 대조해 패널별 차이와 추정 영역을 검수하고 사용자 승인 여부를 별도 Result Review에 남기기 전에는 채택 RI로 보고하면 안 됩니다. `MUST`

## 생성 Preview 원칙

- 별도 Preview 시험이 필요할 때는 Preview Prompt를 사용합니다. RI 생성 Prompt로 만든 후보와 Preview를 파일명·Run에서 구분합니다. `MUST`
- Preview는 원본과 MPD를 대체하지 않으며 RI ID나 채택 RI 상태를 받지 않습니다. `MUST`
- 생성으로 보완한 영역은 `inferred` 또는 `mixed`로 기록합니다. `source_supported`는 원본과 주요 정보가 맞는다는 뜻일 뿐 픽셀이 같다는 뜻이 아닙니다.
- 핵심 수량·좌우·레이어 관계와 국소 세부 일치를 따로 판정합니다. `MUST`
- 사용자가 Preview의 추정 디자인을 새 설정으로 승인하면 그 이미지를 새 승인 Reference로 등록하고 새 MPD 또는 새 버전에서 계보를 다시 시작합니다. 기존 RI의 원본 정보였던 것처럼 승격하면 안 됩니다. `MUST`

## 결과 판정과 기록

- 원본 Reference와 RI 또는 Preview를 나란히 놓거나 같은 눈금으로 겹친 뒤 가장 큰 차이부터 기록합니다. `MUST`
- RI 후보와 Preview의 패널 판정은 `source_supported`, `inferred`, `mixed`, `contradicted` 중 하나를 사용합니다. `MUST`
- 수량·좌우·레이어·소품 관계와 국소 세부 일치는 따로 판정합니다. 핵심 구조가 맞아도 버클·리벳·스트랩·문양·봉제선·여밈이 다르면 그 차이를 별도로 기록합니다. `MUST`
- 핵심 부품의 수량·좌우·레이어·소품 관계가 원본이나 MPD와 충돌하면 `structural_mismatch`입니다.
- 입력이나 출력이 차단되어 결과 이미지가 없으면 `provider_constraint`입니다.
- 한 번만 생성하는 시험에서는 자동으로 Prompt를 바꾸거나 재시도하지 않습니다.
- RI Run에는 원본 Reference → MPD → `MPD.ri.yml` → `RI.prompt.txt` → 후보 이미지의 경로와 해시를 연결합니다. Result Review에는 원본 일치, 추정 영역과 승인 여부를 남깁니다. `MUST`
- Preview 기록에는 입력 이미지와 해시, MPD 경로와 버전, 실제 Prompt와 해시, 출력과 해시, 비교 이미지와 패널별 판정을 연결합니다. `MUST`
