# A–F Template 수동 검증 결과

검증일: 2026-09-23

2026년 9월 27일 정정: 아래 Costume & Props의 원본 시트 채택 기록은 당시 시험 결과입니다. 원본 복사와 뒤이은 crop Atlas 시험도 [Costume RI 생성 경로 정정](05-decisions-and-open-questions.md)의 산출 규격을 충족하지 못했습니다. 현재 경로에서는 Helper가 MPD를 검사하고 RI Prompt를 준비하며, 원본 Reference와 Prompt로 3×2 의상 디테일 시트 후보를 생성한 뒤 따로 검수합니다. 당시 시험 결과를 현재 RI 산출 성공으로 해석하지 않습니다.

2026년 9월 27일 정정: 아래 Pose와 Composition 결과도 당시 분리 규격의 시험 기록입니다. 새 규격은 [Pose·Composition 통합 결정](05-decisions-and-open-questions.md)에 따라 자세와 화면 구도를 하나의 중립 마네킹 RI로 조립합니다. 원본과 수치 골격을 최종 RI로 삼거나 별도 Composition RI를 만드는 경로는 폐기했습니다.

2026년 9월 27일 추가 정정: 아래 `Pose·Composition 통합 재검증`의 SVG도 입체 마네킹이 아니라 굵은 골격 도식이므로 반려했습니다. 현재 규격은 [Pose RI 자세·카메라 우선순위 정정](05-decisions-and-open-questions.md)에 따라 Helper가 컴파일한 Prompt와 Pose Reference를 외부 이미지 생성 모델에 전달해 입체 디스플레이 마네킹 후보를 만듭니다. Helper 자체는 이미지를 생성하거나 검수하지 않습니다.

## 검증 목적

Character, Expression, Costume & Props, Pose, Style, Composition MPD와 RI Template을 실제 자료에 적용해 다음을 확인했습니다.

1. MPD가 Reference 이미지를 장문으로 다시 묘사하지 않는가
2. 각 MPD가 자기 권위 범위만 구조화하는가
3. RI가 원본의 시각 정보를 보존하는가
4. 생성형 AI가 필요한 단계와 필요하지 않은 단계를 구분했는가

검증 파일은 Git에서 제외한 `temp/template-validation/`에 두었습니다.

## 가장 큰 발견

모든 RI를 생성형 AI로 다시 그리면 안 됩니다.

초기 검증에서 모든 RI를 같은 생성형 경로로 처리하자 원본에 없던 구조가 생기거나 관절 위치가 바뀌었습니다. MPD의 자연어를 늘려 이를 막는 방식은 원본 이미지를 불완전한 문장으로 복제할 뿐입니다. 이후 각 유형의 산출 목적에 따라 경로를 나눴습니다.

따라서 RI 제작 방식을 다음처럼 나눴습니다.

| 종류 | 채택한 RI 제작 방식 | 생성형 AI의 역할 |
| --- | --- | --- |
| Character | 원본과 수치 체형 가이드를 입력해 4면도 생성 후 가이드와 조립 | 의상 제거와 보이지 않는 시점 보완 |
| Expression | 원본 한 장 또는 얼굴의 기계적 crop | 다른 Character에 옮기는 Preview만 선택적으로 생성 |
| Costume & Props | Helper Prompt와 원본으로 디테일 시트 후보 생성 후 검수 | 디테일 시트 후보 생성 |
| Pose | Helper Prompt와 원본으로 입체 마네킹 후보 생성 후 검수 | 최종 후보 생성 |
| Style | 원본 Style Reference 또는 원본 묶음 | Calibration Preview만 선택적으로 생성 |
| Composition | Pose MPD의 `composition` 블록에 통합 | 별도 RI 없음 |

## 유형별 결과

### Character

- Character 03 원본과 사용자가 그린 신체 가이드를 동시에 입력해 4면도를 다시 생성했습니다.
- 얼굴과 땋은 단발은 이전 시도보다 원본에 가까웠습니다.
- 가장 큰 차이는 가로 체형입니다. 목표 어깨는 두개골 너비의 `1.3`배지만 생성 정면은 체형 가이드보다 눈에 띄게 넓었습니다.
- 머리 대비 전신 높이도 목표 `6.0`등신보다 길어 보였습니다. 이번 기록에서는 자동 관절 측정을 하지 않아 정확한 생성값은 확인하지 못했습니다.
- 후보는 채택하지 않았습니다. Template은 수치와 시각 가이드를 모두 전달했으므로 종료 이유는 `provider_constraint`입니다.

### Expression

- 원본 Character 01의 표정 얼굴 영역을 `x=300, y=0, width=450, height=450` 픽셀로 잘라 RI 한 장을 만들었습니다.
- crop은 원본 픽셀을 다시 그리지 않으므로 통과했습니다.
- 같은 표정을 Character 03 얼굴로 옮긴 생성 Preview도 시험했습니다.
- Preview는 엄한 표정은 전달했지만 Character 범위 밖인 머리 리본을 함께 가져왔습니다. 얼굴과 헤어도 원본 Character 03과 완전히 같지 않아 RI로 채택하지 않았습니다.
- Expression MPD 1개, 원본 Reference 1장, 채택 RI 1장 관계를 유지했습니다.

### Costume & Props

- Character 03 원본이 이미 정면, 착용 예시, 무기 구조를 함께 보여 주는 설정 시트이므로 원본 자체를 RI로 채택했습니다.
- 생성 Detail Sheet Preview는 가장 크게 실패했습니다. 원본의 짙은 어깨 망토를 투명한 레이스 숄로 바꾸고, 꽃무늬와 장갑과 무기 외곽을 새로 설계했습니다.
- MPD의 레이어와 개수와 좌우 정보만으로 원본의 모든 형태를 복원하려 해서는 안 된다는 점을 확인했습니다.

### Pose — 폐기된 원본·골격 조립 경로

- 사용자가 그린 신체선을 Pose Reference로 사용하고, MPD 좌표로 골격을 직접 그려 한 장에 조립했습니다.
- 골격의 어깨, 팔꿈치, 손목, 골반, 무릎과 발목 좌표는 MPD 값에서 직접 계산했으므로 통과했습니다.
- 생성 마네킹 Preview는 전반적인 중립 자세를 따랐지만 체형이 달라졌고 무릎 높이도 골격과 달라 보였습니다. 자동 관절 측정은 하지 않아 수치 기준 통과 여부는 확인하지 못했습니다.
- 생성 마네킹을 RI에서 제외했기 때문에 이 오차는 Pose RI를 오염시키지 않습니다.

### Style

- Rijksmuseum의 공개 도메인 작품 이미지를 원본 Style RI로 채택했습니다.
- 생성 Calibration Preview는 꽃과 꽃병을 복사하지 않고 흉상, 재질과 실내에 비슷한 유화 채색과 명암을 적용했습니다.
- 세 패널의 표현 방식은 육안상 일관됐습니다. 자동 Style 유사도 평가는 하지 않았으므로 정량 일치도는 확인하지 못했습니다.

사용한 작품: [Still Life with Flowers](https://www.rijksmuseum.nl/en/collection/object/Still-Life-with-Flowers--ea01739fc12ffc3ad42852afe329dade), attributed to Jacob van Walscapelle, 1670–1727, Public Domain.

### Composition — 폐기된 별도 RI 경로

- `2:3` 세로 캔버스에 `bbox x=0.25, y=0.08, width=0.50, height=0.84`인 피사체를 놓는 MPD를 작성했습니다.
- `800×1200` SVG와 PNG를 수치로 직접 그렸습니다.
- 출력 경계 상자는 `(200, 96)`부터 `(600, 1104)`까지이므로 정규화 좌표가 MPD와 정확히 일치합니다.
- 생성형 AI를 사용하지 않았으며 통과했습니다.

## 2026년 9월 27일 폐기된 Pose 0.5 SVG 재검증 기록

- Wikimedia Commons의 [Jookpub pose reference - Standing 136](https://commons.wikimedia.org/wiki/File:Jookpub_pose_reference_-_Standing_136.jpg)을 실제 Reference로 사용했습니다. 원본은 `1280×1920` JPEG이며 CC BY 3.0으로 표시돼 있습니다.
- Pose MPD 0.4에는 `pose_frame` 관절 좌표와 `2:3` 최종 캔버스, `bbox x=0.25, y=0.08, width=0.50, height=0.84`인 Pose 피사체를 함께 기록했습니다.
- 당시 공용 Helper가 MPD 검사, RI 입력 컴파일과 마네킹 조립을 모두 통과해 `800×1200` SVG를 만들었습니다. 좌표 역측정 최대 오차는 `1.1102230246251565e-16`이었습니다.
- 당시 후보에는 원본 사진, 관절점, 뼈대 선과 좌우 범례가 없고, 화면 구도 안의 중립 회색 도식만 남았습니다.
- 원본과 나란히 비교했을 때 접은 오른팔, 내린 왼팔, 교차한 다리, 양발 위치와 기울어진 머리축은 같은 방향으로 보였습니다. 처음 산출물에서는 머리와 몸통이 끊기고 머리 기울기가 사라졌으나, 목 부품과 `head_top → chin` 회전을 추가한 뒤 다시 조립했습니다.
- 마네킹 몸통은 원본의 곡면 실루엣을 재현하지 않는 단순 사각형에 가깝습니다. 이번 RI는 체형이 아니라 관절과 화면 배치를 전달하므로 이 차이는 남겼습니다.
- 중심 질량과 발바닥 접촉·하중을 확정하지 못했으므로 Run의 승인 상태는 `preview_only`입니다. Helper의 `visual_result_checked`는 자동 검사가 시각 일치를 판정하지 않는다는 뜻으로 `false`를 유지했습니다.

이 SVG는 입체 마네킹 규격을 충족하지 않으므로 채택 기록이 아니라 폐기 근거입니다.

## 2026년 9월 27일 Pose 0.7 외부 생성 사용자 시나리오

- 공용 Helper를 `pose-jookpub-standing-136` MPD로 다시 실행했습니다. `verification-report.json`은 Validator, RI Compiler와 Prompt 조립만 통과했으며 `visual_result_checked: false`를 유지했습니다.
- 첫 두 이미지는 Prompt 우선순위를 찾기 위한 진단 Preview입니다. `RI.candidate-01.png`의 SHA-256은 `4946BF8C3C9F7DAA6EBEA5463737AFB083E838167C459ECABA7AADCE21ABD0B0`, `RI.candidate-02.png`는 `0C60474541D37EED282B32DF2BD86AF56C7ECCB336EB603EC72BC3C65CF7A64B`입니다. 두 번째 Preview는 화면 중심이 나아졌지만 Helper Prompt 원문을 그대로 쓴 후보가 아니므로 RI 채택 대상에서 제외했습니다.
- Pose RI `0.7` Prompt로 Helper를 다시 실행한 뒤, 생성된 `RI.prompt.txt` 원문과 Pose Reference를 가공하지 않고 이미지 생성 모델에 전달해 `RI.candidate-03.png`를 만들었습니다. SHA-256은 `B03D1C014C85D27656952D3B6F4D02B1E2106E70615DD169422BC3C34440ED84`입니다.
- 원본과 세 결과를 `comparison-reference-vs-candidates-01-03.png`에 같은 크기로 나란히 놓고 비교했습니다.
- 후보 03은 연속된 인체 부피, 곡면 몸통, 손가락·발가락과 흰색 수지 재질을 충족했습니다.
- 가장 큰 차이는 원본의 강한 고각과 상체 원근 단축이 약해진 점입니다. 골반 이동과 다리의 앞뒤 교차도 원본보다 줄었습니다. 표면 조건 통과로 이 자세 차이를 덮을 수 없습니다.
- 마네킹 외곽 bbox와 관절 중심의 자동 역측정은 구현하지 않았습니다. 따라서 수치 허용 오차 통과를 확인하지 못했습니다.
- MPD 자체에도 중심 질량과 발 접촉·하중 미확정값이 남아 `output_status: preview_only`입니다. 후보 03은 `rejected_pose_mismatch / preview_only`로 기록했으며 채택 RI는 없습니다.
- 후보 03을 편집 대상으로 두고 같은 Helper Prompt와 원본 Reference를 유지한 채 고각·상체 단축·골반 이동·다리 깊이 관계만 보정해 후보 04를 만들었습니다. SHA-256은 `4A2C66C977DC2027C4D027D3F1C02D32719C70C90E5EFF97FE958940AB1090E7`입니다.
- 후보 04는 후보 03보다 고각, 상체 원근 단축과 양발 방향이 원본에 가까우며 마네킹 외형 조건도 유지했습니다. 다만 자동 bbox·관절 역측정을 하지 않았고 MPD 미확정값도 남아 있으므로 `best_preview / approval_blocked_by_unknowns`입니다. 채택 RI는 아직 없습니다.

## 형식 검사

- A–F MPD 샘플 6개를 YAML 파서로 검사했고 모두 통과했습니다.
- 모든 MPD Authoring Template의 YAML 예시 블록을 검사했고 모두 통과했습니다.
- 첫 검사에서는 Costume 샘플의 대괄호가 든 경로에 따옴표가 없어 파서가 실패했습니다. 문자열로 고친 뒤 전체 검사를 처음부터 다시 실행해 통과했습니다.

## 폐기한 Reference

웹에서 찾은 Wikimedia Commons의 `Standing pose.jpg`는 CC0였지만 발이 화면 아래에서 잘리고 배경 구조물과 인물이 겹쳤습니다. Pose 판독 자료로 부적합해 사용하지 않았습니다.

## 다음 판단

- MPD 편집 화면은 긴 설명문보다 Reference 선택, crop, 적용 범위와 구조화 값 편집을 중심으로 설계해야 합니다.
- RI 생성기는 하나의 공통 이미지 생성 단계가 아니라 `원본 채택`, `crop/Atlas 조립`, `수치 가이드 렌더링`, `생성형 보완` 네 경로를 구분해야 합니다.
- 생성형 Preview의 실패를 MPD 값으로 역수입하면 안 됩니다.
- Character의 가로·세로 비율 준수는 현재 생성 수단의 미해결 한계입니다.
