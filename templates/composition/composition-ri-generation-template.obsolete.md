# Composition Guide RI Generation Template 0.1

> **폐기됨 — 2026-09-27**
>
> Pose & Composition Display Mannequin RI 0.6이 이 규격을 대체합니다. 별도 Composition RI는 만들지 않습니다. 새 작업에는 이 파일을 사용하지 마세요.

## 목적

Composition MPD의 정규화 수치를 사람이 바로 비교할 수 있는 가이드 이미지로 변환합니다. 이 RI는 생성 AI가 아니라 결정론적 렌더러가 그려야 합니다.

## 컴파일 입력

- `{canvas_aspect_ratio}`
- `{subjects_block}`
- `{horizon_block}`
- `{anchors_block}`
- `{negative_space_block}`

## 렌더링 규칙

1. 출력 캔버스는 MPD의 종횡비를 그대로 따라야 합니다. `MUST`
2. 피사체마다 `bbox`, 중심점, 식별자를 그려야 합니다. `MUST`
3. 화면 여백과 `headroom`, `footroom`, `lead_room`을 치수선으로 표시해야 합니다. `MUST`
4. `horizon.visible`이 `true`이면 지평선과 기울기를 표시해야 합니다. `MUST`
5. 모든 `anchors`를 종류별 기호와 식별자로 표시해야 합니다. `MUST`
6. 숫자에서 직접 계산한 위치만 그려야 하며 시각적 균형을 위해 임의로 옮기면 안 됩니다. `MUST`
7. 캐릭터의 외모와 의상과 자세와 화풍을 그리면 안 됩니다. `MUST`
8. 피사체는 반투명 단색 직사각형이나 단순 타원으로만 표시해야 합니다. `SHOULD`

## 권장 출력 구성

- 캔버스 테두리
- 화면 중앙선과 3분할선
- 피사체별 경계 상자와 중심점
- 지평선
- 주요 기준점
- 상단 또는 측면의 수치 범례

## 채택 규칙

- 출력 이미지에서 다시 잰 모든 경계 상자 좌표가 MPD 값과 정규화 기준 `0.005` 이내여야 합니다. `MUST`
- 종횡비가 MPD와 정확히 같아야 합니다. `MUST`
- MPD에 없는 장면 요소가 없어야 합니다. `MUST`
- 생성형 미리보기와 다르더라도 수치 가이드가 MPD와 맞으면 Composition RI를 유지해야 합니다. `MUST`

## 선택 보조 미리보기

사람이 실제 장면을 상상하기 어렵다면 별도의 생성형 미리보기를 만들 수 있습니다. 보조 미리보기는 다음 조건을 지켜야 합니다.

- 파일명과 기록에서 `preview`라고 밝혀야 합니다. `MUST`
- Composition RI ID를 부여하면 안 됩니다. `MUST`
- 보조 미리보기의 배치 오차를 이유로 MPD 수치를 바꾸면 안 됩니다. `MUST`
- 채택과 폐기 판단의 근거로 단독 사용하면 안 됩니다. `MUST`

## 생성 뒤 기록

- Composition MPD ID와 버전
- 렌더러 이름과 버전
- 출력 캔버스 크기
- Composition RI 해시
- 좌표 역측정 결과
- 채택 보류 폐기 판단과 이유
