# Costume & Props RI Assembly Template 0.9

## 목적

Costume & Props MPD에 연결한 원본 Reference를 그대로 채택하거나, 원본의 관찰 영역을 crop/Atlas로 조립해 후속 생성에서 의상·장비·액세서리·소품을 빠르게 판독할 수 있는 RI를 만듭니다.

Reference와 RI가 형태·색·재질·문양·봉제선과 눈에 보이는 착장 관계의 본체입니다. MPD는 수량·좌우·레이어 관계와 사용자가 알려 준 숨은 결합을 보완합니다. RI를 만들기 위해 원본에 없는 디자인을 생성하지 않습니다.

## 변경 관계

이 문서는 RI Production Template 0.8을 갱신합니다. 0.8에서 Generated Detail Reference Pack을 RI 후보로 다룬 규칙은 폐기합니다. 생성형 Detail Sheet는 RI가 아니라 선택적 Preview로 분리합니다.

## 입력

- 검증된 Costume & Props MPD
- Helper를 사용했다면 `MPD.ri.yml`의 원본 연결, 보완 정보와 미확정 영역. 이 파일의 `assembly_path: null`과 `crops: []`는 아직 경로와 좌표를 정하지 않았다는 뜻입니다.
- MPD의 `references` 순서와 같은 원본 Costume Reference
- 각 Reference에서 사용할 전체 이미지 또는 crop 좌표
- 여러 crop을 조립할 때 부품과 원본 영역의 대응표

작업자는 Reference의 실제 순서와 `image_number`가 같은지 먼저 확인합니다. 순서가 다르면 RI를 조립하기 전에 MPD 또는 입력 순서를 고칩니다. `MUST`

## 조립 경로

### A. 원본 설정 시트 채택

원본이 의상 전체와 주요 부품을 충분히 판독할 수 있는 설정 시트라면 원본 자체를 RI로 채택해야 합니다. `SHOULD`

원본 시트에 이미 있는 정면·후면·부위 확대와 분리 부품을 다시 생성하거나 다시 그리면 안 됩니다. `MUST`

### B. 원본 crop/Atlas 조립

원본 한 장에서 의상이 작게 보이거나 여러 Reference에 정보가 나뉘어 있으면 원본 영역을 직사각형으로 자르고 크기만 조정해 한 장의 Atlas로 조립할 수 있습니다. `MAY`

crop/Atlas는 원본의 관찰 영역을 읽기 쉽게 배치하는 수단입니다. 원본에 없는 후면, 내부 구조, 가려진 부품의 전체 형태와 대체 변형을 보완하는 수단이 아닙니다. `MUST`

## crop 규격

각 crop은 원본 Reference와 픽셀 좌표, 적용 대상을 기록합니다.

```yaml
- crop_id: upper_front
  source_reference_id: "{reference_id}"
  source_rect_pixels: {x: 0, y: 0, width: 0, height: 0}
  use_for: [upper_garment, layer_relationships]
  resize:
    width: null
    height: null
    preserve_aspect_ratio: true
```

- `source_rect_pixels`는 원본 파일의 왼쪽 위를 `(0, 0)`으로 둔 정수 좌표입니다.
- crop이 원본 경계를 넘으면 안 됩니다. `MUST`
- 크기를 바꿀 때 종횡비를 유지해야 합니다. `MUST`
- 회전, 원근 보정, 인페인팅, 색 보정, 윤곽 수정과 재생성을 적용하면 안 됩니다. `MUST`
- 배경 제거가 의상 외곽이나 반투명 재질을 바꿀 수 있으면 배경을 그대로 유지해야 합니다. `MUST`

## Atlas 조립 규칙

1. 각 셀은 원본 전체 이미지 또는 기록한 crop만 사용해야 합니다. `MUST`
2. MPD의 주요 부품과 소품은 적어도 한 셀에서 판독할 수 있어야 합니다. `MUST`
3. 한쪽에만 있는 부품은 Atlas 안에서 중복해 총개수가 달라 보이지 않게 해야 합니다. `MUST`
4. 셀을 뒤집어 반대쪽 부품처럼 사용하면 안 됩니다. `MUST`
5. 레이어 관계를 보여 주는 crop은 관계를 판단하는 데 필요한 두 부품을 함께 포함해야 합니다. `MUST`
6. 같은 crop을 여러 번 배치해야 한다면 중복 배치임을 조립 기록에 남겨야 합니다. `MUST`
7. 원본에 없는 시점과 가려진 면은 빈칸을 생성으로 채우지 말고 미확정 영역으로 기록해야 합니다. `MUST`
8. 원본의 글자와 워터마크를 지우기 위해 주변 픽셀을 다시 만들면 안 됩니다. 배포 권한과 사용 범위는 별도로 확인합니다. `MUST`

## 채택 규칙

- RI의 모든 시각 정보가 원본 전체 이미지 또는 기록한 crop에서 와야 합니다. `MUST`
- 원본과 RI의 대응 영역을 겹쳤을 때 크기 조정 외에 픽셀이 달라지면 안 됩니다. `MUST`
- MPD가 고정한 수량, 해부학적 좌우와 레이어 관계가 Atlas 배치 때문에 달라 보이면 안 됩니다. `MUST`
- 의상 전체와 주요 부품을 판독할 수 없는 crop 묶음은 RI로 채택하면 안 됩니다. 원본 자체가 더 읽기 쉬우면 원본을 유지합니다. `MUST`
- 원본에서 확인하지 못한 영역은 `unknown`으로 남겨야 합니다. `MUST`
- RI 선택과 승인 상태는 MPD가 아니라 Run과 Result Review에 기록해야 합니다. `MUST`

## 선택적 생성 Preview

원본에 없는 후면이나 분리 부품을 시각화해 사용자가 추정 디자인을 검토해야 할 때는 [`costume-props-preview-generation-prompt.md`](costume-props-preview-generation-prompt.md)로 Generated Detail Sheet를 만들 수 있습니다. 이 출력은 Preview이며 Costume & Props RI가 아닙니다.

- 파일명과 기록에서 `preview`라고 밝혀야 합니다. `MUST`
- RI ID를 부여하거나 채택 RI로 연결하면 안 됩니다. `MUST`
- 원본과 나란히 놓고 가장 큰 차이부터 기록해야 합니다. `MUST`
- 각 패널은 `source_supported`, `inferred`, `mixed`, `contradicted` 중 하나로 판정해야 합니다. `MUST`
- 핵심 수량·좌우·레이어 관계와 국소 세부 일치를 따로 판정해야 합니다. `MUST`
- Preview에서 새로 생긴 후면·내부·분리 형태를 MPD나 RI로 역수입하면 안 됩니다. `MUST`

사용자가 Preview의 추정 디자인을 새 설정으로 승인하면 해당 이미지를 새 승인 Reference로 등록합니다. 그 뒤 새 MPD 또는 새 버전에서 계보를 다시 시작하고, 새 Reference의 원본 또는 crop으로 RI를 만듭니다. 기존 RI가 원래부터 그 정보를 담았던 것처럼 상태만 바꾸면 안 됩니다. `MUST`

## 조립 뒤 기록

```yaml
costume_ri_assembly_run:
  template_version: "0.9"
  mpd:
    path: "{mpd_path}"
    schema_version: "0.6"
    version: 1
    mpd_number: 1
  input_references:
    - id: "{reference_id}"
      image_number: 1
      path: "{path}"
      sha256: "{sha256}"
  assembly_path: original_reference
  crops: []
  output:
    path: "{path}"
    sha256: "{sha256}"
    width: 0
    height: 0
  unknown_regions: []
  review_status: approved
```

`assembly_path`는 `original_reference` 또는 `source_crop_atlas` 중 하나입니다.

결과 기록은 다음 계보를 끊지 않고 연결해야 합니다. `MUST`

입력 Reference → MPD → crop과 배치 기록 → RI → Result Review → 승인 상태

## 출력 전 점검

- 원본 설정 시트가 충분한데 불필요하게 crop/Atlas를 만들지 않았는지 확인합니다.
- RI의 모든 시각 정보가 원본 전체 이미지 또는 기록한 crop에서 왔는지 확인합니다.
- crop 좌표가 원본 경계 안에 있고 종횡비가 유지됐는지 확인합니다.
- 주요 의상·장비·소품과 레이어 관계를 판독할 수 있는지 확인합니다.
- 단일 비대칭 부품의 총개수와 해부학적 좌우가 MPD와 맞는지 확인합니다.
- 원본에 없는 후면·내부·분리 형태를 RI에 만들지 않았는지 확인합니다.
- 확인하지 못한 영역을 `unknown`으로 남겼는지 확인합니다.
- 생성 Preview를 RI나 채택 RI로 기록하지 않았는지 확인합니다.
- RI 선택과 결과 판정이 MPD에 들어가지 않았는지 확인합니다.
