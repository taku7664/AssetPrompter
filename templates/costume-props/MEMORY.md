# Costume & Props Template 작업 규칙

## 적용

- 작업자는 Costume & Props MPD, Costume & Props RI, 이 폴더의 Template 또는 Prompt 관련 작업을 처음 시작할 때 이 파일을 먼저 읽습니다. `MUST`
- 이 파일은 작업자용 규칙과 사용 절차를 보관합니다. 이미지 판독 모델이나 이미지 생성 모델에 그대로 보내지 않습니다. `MUST`

## 문서 역할 분리

- `costume-props-mpd-generation-prompt.md`에는 이미지 판독 모델에 실제로 보낼 문장만 둡니다. `MUST`
- `costume-props-preview-generation-prompt.md`에는 선택적 생성 Preview 시험에 실제로 보낼 문장만 둡니다. `MUST`
- 실행용 Prompt에 사용법, 결과 판정, 재시도 절차, 링크, 버전 변경 설명과 작업자용 주석을 넣으면 안 됩니다. `MUST`
- MPD 작성 규격과 RI 조립·검수·채택 규칙은 상세 Template에 둡니다. 작업자가 알아야 할 반복 규칙과 이전 검증 사례의 지위는 이 파일에 둡니다. `MUST`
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

## RI 조립 원칙

- 공용 Helper는 MPD 0.6을 검사하고 `MPD.ri.yml`을 준비합니다. 원본 채택 또는 crop/Atlas 경로는 작업자가 실제 Reference를 보고 정합니다. `MUST`
- 판독 가능한 원본 설정 시트는 다시 생성하지 않고 그대로 RI로 채택할 수 있습니다.
- 여러 Reference의 관찰 영역을 한 장에서 빠르게 비교해야 하면 원본 픽셀을 자르고 크기만 조정해 Atlas로 조립할 수 있습니다.
- crop/Atlas는 원본에 없는 후면, 내부 구조와 분리 형태를 만들어 주지 않습니다. 보이지 않는 영역은 `unknown`으로 남깁니다. `MUST`
- RI의 모든 시각 정보는 원본 전체 이미지 또는 좌표를 기록한 crop에서 와야 합니다. 재그리기, 인페인팅, 색 보정과 생성 보완을 RI에 섞으면 안 됩니다. `MUST`
- 원본을 잘라 놓았지만 판독성이 나아지지 않았다면 원본 자체를 RI로 유지합니다. crop을 만들었다는 이유만으로 더 좋은 RI라고 보고하면 안 됩니다. `MUST`
- RI 선택과 조립 기록에는 MPD, 원본 Reference와 해시, crop 좌표, 배치, RI 해시와 확인하지 못한 영역을 연결합니다. `MUST`

## 생성 Preview 원칙

- 원본에 없는 후면이나 분리 부품을 시각화해 검토할 필요가 있을 때만 Generated Detail Sheet를 Preview로 만들 수 있습니다.
- Preview는 원본과 MPD를 대체하지 않으며 RI ID나 채택 RI 상태를 받지 않습니다. `MUST`
- 생성으로 보완한 영역은 `inferred` 또는 `mixed`로 기록합니다. `source_supported`는 원본과 주요 정보가 맞는다는 뜻일 뿐 픽셀이 같다는 뜻이 아닙니다.
- 핵심 수량·좌우·레이어 관계와 국소 세부 일치를 따로 판정합니다. `MUST`
- 사용자가 Preview의 추정 디자인을 새 설정으로 승인하면 그 이미지를 새 승인 Reference로 등록하고 새 MPD 또는 새 버전에서 계보를 다시 시작합니다. 기존 RI의 원본 정보였던 것처럼 승격하면 안 됩니다. `MUST`

## 결과 판정과 기록

- 원본 Reference와 RI 또는 Preview를 나란히 놓거나 같은 눈금으로 겹친 뒤 가장 큰 차이부터 기록합니다. `MUST`
- Preview 패널 판정은 `source_supported`, `inferred`, `mixed`, `contradicted` 중 하나를 사용합니다. `MUST`
- 수량·좌우·레이어·소품 관계와 국소 세부 일치는 따로 판정합니다. 핵심 구조가 맞아도 버클·리벳·스트랩·문양·봉제선·여밈이 다르면 그 차이를 별도로 기록합니다. `MUST`
- 핵심 부품의 수량·좌우·레이어·소품 관계가 원본이나 MPD와 충돌하면 `structural_mismatch`입니다.
- 입력이나 출력이 차단되어 결과 이미지가 없으면 `provider_constraint`입니다.
- 한 번만 생성하는 시험에서는 자동으로 Prompt를 바꾸거나 재시도하지 않습니다.
- Preview 기록에는 입력 이미지와 해시, MPD 경로와 버전, 실제 Prompt와 해시, 출력과 해시, 비교 이미지와 패널별 판정을 연결합니다. `MUST`
