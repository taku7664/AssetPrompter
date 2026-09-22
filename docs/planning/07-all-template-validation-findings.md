# A–F Template 수동 검증 결과

검증일: 2026-09-23

## 검증 목적

Character, Expression, Costume & Props, Pose, Style, Composition MPD와 RI Template을 실제 자료에 적용해 다음을 확인했습니다.

1. MPD가 Reference 이미지를 장문으로 다시 묘사하지 않는가
2. 각 MPD가 자기 권위 범위만 구조화하는가
3. RI가 원본의 시각 정보를 보존하는가
4. 생성형 AI가 필요한 단계와 필요하지 않은 단계를 구분했는가

검증 파일은 Git에서 제외한 `temp/template-validation/`에 두었습니다.

## 가장 큰 발견

모든 RI를 생성형 AI로 다시 그리면 안 됩니다.

원본 이미지 자체나 원본 crop으로 충분한 Expression, Costume & Props, Pose, Style까지 다시 생성하자 원본에 없던 구조가 생기거나 관절 위치가 바뀌었습니다. MPD의 자연어를 늘려 이를 막는 방식은 원본 이미지를 불완전한 문장으로 복제할 뿐입니다.

따라서 RI 제작 방식을 다음처럼 나눴습니다.

| 종류 | 채택한 RI 제작 방식 | 생성형 AI의 역할 |
| --- | --- | --- |
| Character | 원본과 수치 체형 가이드를 입력해 4면도 생성 후 가이드와 조립 | 의상 제거와 보이지 않는 시점 보완 |
| Expression | 원본 한 장 또는 얼굴의 기계적 crop | 다른 Character에 옮기는 Preview만 선택적으로 생성 |
| Costume & Props | 원본 설정 시트 또는 원본 crop Atlas | 착용 Preview만 선택적으로 생성 |
| Pose | 원본 자세와 수치 골격을 결정론적으로 조립 | 마네킹 Preview만 선택적으로 생성 |
| Style | 원본 Style Reference 또는 원본 묶음 | Calibration Preview만 선택적으로 생성 |
| Composition | MPD 좌표로 직접 그림 | 사용하지 않음 |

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

### Pose

- 사용자가 그린 신체선을 Pose Reference로 사용하고, MPD 좌표로 골격을 직접 그려 한 장에 조립했습니다.
- 골격의 어깨, 팔꿈치, 손목, 골반, 무릎과 발목 좌표는 MPD 값에서 직접 계산했으므로 통과했습니다.
- 생성 마네킹 Preview는 전반적인 중립 자세를 따랐지만 체형이 달라졌고 무릎 높이도 골격과 달라 보였습니다. 자동 관절 측정은 하지 않아 수치 기준 통과 여부는 확인하지 못했습니다.
- 생성 마네킹을 RI에서 제외했기 때문에 이 오차는 Pose RI를 오염시키지 않습니다.

### Style

- Rijksmuseum의 공개 도메인 작품 이미지를 원본 Style RI로 채택했습니다.
- 생성 Calibration Preview는 꽃과 꽃병을 복사하지 않고 흉상, 재질과 실내에 비슷한 유화 채색과 명암을 적용했습니다.
- 세 패널의 표현 방식은 육안상 일관됐습니다. 자동 Style 유사도 평가는 하지 않았으므로 정량 일치도는 확인하지 못했습니다.

사용한 작품: [Still Life with Flowers](https://www.rijksmuseum.nl/en/collection/object/Still-Life-with-Flowers--ea01739fc12ffc3ad42852afe329dade), attributed to Jacob van Walscapelle, 1670–1727, Public Domain.

### Composition

- `2:3` 세로 캔버스에 `bbox x=0.25, y=0.08, width=0.50, height=0.84`인 피사체를 놓는 MPD를 작성했습니다.
- `800×1200` SVG와 PNG를 수치로 직접 그렸습니다.
- 출력 경계 상자는 `(200, 96)`부터 `(600, 1104)`까지이므로 정규화 좌표가 MPD와 정확히 일치합니다.
- 생성형 AI를 사용하지 않았으며 통과했습니다.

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
