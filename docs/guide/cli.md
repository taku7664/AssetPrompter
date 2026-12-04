# 화면 없이 CLI로 작업하기

화면에서 하는 캐릭터·의상·가이드·장면 작업을 터미널 명령으로 똑같이 합니다. 사람이 직접 쳐도 되고, AI 에이전트에게 맡겨도 됩니다. 저장 위치와 검증 규칙은 화면과 같습니다. CLI로 저장한 작업은 화면에서 그대로 열립니다.

## 먼저 알아 둘 것

- CLI와 앱은 **이미지를 만들지 않습니다.** 요청문과 번호가 붙은 첨부 이미지를 폴더로 내려 주고, 생성은 외부 이미지 도구가 합니다.
- 이미지 도구를 쓸 수 없는 환경이면 받은 폴더를 사람에게 넘겨 생성을 부탁하세요. 각 명령의 `next` 항목에 같은 안내가 나옵니다.
- 요청문은 고치지 않고 그대로 넣는 것이 기본입니다. 고쳐서 보냈다면 `run submit`의 `--prompt-file`, `--file-ids`로 실제 보낸 내용을 남기세요.
- 생성 결과는 매번 달라집니다. 조건과 다르면 반려하고 `retry`로 다시 시도하세요. 결과에 맞춰 원래 목표를 낮추지 않습니다.
- 결과 등록은 채택이 아닙니다. 원본과 대조한 검수와 판정이 따로 있어야 장면 조합에 쓸 수 있습니다.
- 검수 저장은 형식만 확인합니다. 그림이 맞는지는 사람이(또는 맡은 에이전트가) 눈으로 대조해 적어야 합니다.

## 실행

앱 서버를 먼저 켭니다.

```powershell
npm run dev
```

다른 터미널에서 명령을 실행합니다. 결과는 JSON이고, `next`에 다음에 할 일이 적혀 있습니다.

```powershell
npm run cli -- help
```

서버 주소가 기본값(`http://127.0.0.1:4317`)과 다르면 `--url` 또는 환경 변수 `ASSETPROMPTER_URL`로 지정합니다.

## 작업 순서

| 단계             | 명령 흐름                                                                                                                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 캐릭터 기준      | `character new` → `character extraction-prompt` → (외부 판독) → `character extraction-apply --reviewed` → `preview` → `run prepare` → `run export` → (외부 생성) → `run submit` → `run outcome` → `review template` → `review save` → `decide` |
| 의상 기준        | `costume new` → `costume extraction-prompt` → (외부 판독) → `costume extraction-apply --reviewed` → (필요하면 `costume side`·`costume unknown`으로 고침) → `preview` → `run prepare` … `decide`                                                |
| 포즈·표정·스타일 | `guide new` → `guide tag-prompt` → (외부 판독) → `guide tag-apply --reviewed` → `preview` → (포즈·표정은 외부 생성) → `guide candidate` → `guide note` → `guide accept`                                                                        |
| 장면 조합        | `scene new` → `scene sources` → `scene add-asset` / `scene add-guide` → `preview` → `run prepare` … `decide`                                                                                                                                   |
| 재시도           | `decide --status rejected` → `retry --save` → 필요한 입력만 고침 → `run prepare`부터 다시                                                                                                                                                      |

전체 옵션은 `npm run cli -- help`에 있습니다.

## 자주 막히는 곳

- **체형 조건이 없으면 캐릭터 제출이 막힙니다.** `character extraction-prompt`로 받은 판독 요청문을 외부 서비스에 넣고, 응답 JSON을 `character extraction-apply`로 검토한 뒤 `--reviewed`를 붙여 적용합니다.
- **미확정 체형 항목은 그대로는 채택할 수 없습니다.** 원본 한 장으로 볼 수 없는 측면 굴곡이 여기에 해당합니다. 등신은 신발이나 머리카락이 기준점을 가려도 범위로 오지만, 머리나 발끝이 잘린 원본에서는 미확정으로 옵니다. 원본을 더 등록하거나 `character field <ID> --label <항목> --natural`로 보이지 않는 부분의 보완을 맡긴 뒤 다시 제출합니다. 이 상태로 `decide --status accepted`를 하면 거부 문구 끝에 같은 방법과 명령이 나옵니다. 맡긴 부분은 원본에서 확인한 사실이 아닙니다. 판독 응답의 미확정 이유(`reason`)는 저장본과 검수 목표에만 남고 요청문에는 ‘원본에서 확인되지 않음’으로만 나갑니다.
- **원본에 없는 시점까지 원본과 맞추라는 검수 항목이 나오면 원본의 방향을 적으세요.** `character new`에 `--direction <방향>`을 `--image`와 같은 순서로 붙입니다. 값은 정면, 앞쪽 사선, 좌측면, 우측면, 뒤쪽 사선, 후면 중 하나입니다. 적지 않고 만들었다면 `character extraction-apply --reviewed`가 응답의 `observedFrom`을 방향으로 옮겨 적고 결과의 `directions`에 알려 줍니다. 한 원본의 항목이 모두 같은 방향일 때만 옮깁니다. 방향을 적은 작업의 `review template`에서는 원본에 없는 시점의 얼굴·체형·표식 항목이 ‘다른 시점과 이어지는 …’ 항목으로 나옵니다. 방향이 없는 작업은 이전과 같습니다.
- **가이드는 태그가 비어 있으면 넘어가지 않습니다.** `guide tag-prompt`가 레퍼런스에서 태그를 읽어 달라는 요청문을 줍니다. 받은 응답은 파일로 저장해 `guide tag-apply <ID> --response <파일>`로 넣을 내용을 확인하고, 레퍼런스와 대조한 뒤 `--reviewed`를 붙여 적용합니다. 태그는 가이드 원문에, 포즈·표정 응답의 `[notes]`(좌우·위치·관계 설명)는 ‘관계·범위 보완’에 들어갑니다. `[그룹]` 제목 줄, `[unknowns]`, 범위 밖 그룹은 넣지 않고 `notApplied`에 보여 줍니다. 판독 쪽이 표기를 확신하지 못한 `[unc]` 표현은 기본으로 넣으며 `--skip-uncertain`으로 뺍니다. 이미 적은 내용이 있으면 `--replace`가 있어야 바꿉니다.
- **응답을 가이드 원문에 통째로 붙이지 마세요.** `[comp]` 같은 제목 줄의 대괄호가 약화 문법으로 읽힙니다. 제목 줄이 남아 있으면 `preview guide`와 장면 조합이 몇 행인지 알려 주며 막습니다.
- **스타일은 태그만 넣으면 그림체가 잘 안 나옵니다.** 스타일의 `guide tag-prompt`는 태그와 함께 그림체 설명 문장을 `[style_description]` 아래에 받아 옵니다. `guide tag-apply`가 그 문장을 ‘그림체 설명’ 칸에 넣습니다. 고쳐 쓰려면 `guide set <ID> --supplement-file <파일>`을 씁니다. 장면 요청문에 `[그림체 설명]`으로 나갑니다. 설명을 고치면 채택이 풀리므로 `guide candidate`부터 다시 합니다. 그래도 인물은 맞고 그림체만 다르게 나오면 화면의 ‘결과 후보 N에서 계속’으로 그 결과에서 그림체만 바꿔 다시 그릴 수 있습니다. CLI에는 이 명령이 없습니다. 순서는 [대상별 조합](../design/scene-assembly.md)의 ‘그림체만 바꿔 다시 그리기’에 있습니다.
- **스타일은 새로 그린 이미지를 기준으로 삼을 수 없습니다.** `guide candidate --use-reference` 또는 `--crop-reference`로 원본에서 고릅니다.
- **장면에는 채택한 기준만 넣을 수 있습니다.** `scene sources`가 쓸 수 있는 버전과, 쓸 수 없는 이유를 보여 줍니다. 원본만으로 시험하려면 `scene new --original-trial`과 `scene add-original`을 씁니다.
- **한쪽에만 있는 것은 위치를 적어야 좌우가 지켜집니다.** 귀걸이·한쪽 장갑·칼집은 `costume side <ID> --component <이름> --side right`, 눈밑점·흉터는 `character feature <ID> --label <이름> --value <설명> --evidence <영역> --side right`, 기본 4면도는 `turnaround placement <ID> --name <이름> --side right`로 넣습니다. 좌우는 인물 자신의 몸 기준이고 인물의 오른쪽은 정면에서 화면 왼쪽입니다. 원본에서 반대쪽이 가려져 있었다면 `--opposite unknown`을 붙여 없다고 단정하지 않습니다. 대칭인 것은 적지 않습니다.
- **원본에 있는 소품을 빼려면** 캐릭터 원본을 등록할 때 `--ignore`에 적고, 의상 구성품(`--component`)에 넣지 않고, 포즈 가이드는 `--prop remove`로 만듭니다.
- **의상의 구성품·좌우·보이지 않는 부분은 판독으로 받을 수 있습니다.** `costume new`의 `--use`에 쓸 구성품과 쓰지 않을 물건을 적어 두고(예: `"흰 셔츠, 검은 바지, 벨트, 신발, 귀걸이. 검·칼집은 쓰지 않음"`) `costume extraction-prompt <ID> --dir <폴더>`로 요청문과 원본을 받아 외부 서비스에 넣습니다. 응답 JSON을 파일로 저장해 `costume extraction-apply <ID> --response <파일>`로 넣을 내용을 보고, 원본과 대조한 뒤 `--reviewed`를 붙여 저장합니다. 없는 구성품은 추가되고, 한쪽에만 있는 것은 좌우 조건으로, 뒷면이 보이지 않는 구성품(`backs`)과 앞에서도 보이지 않는 부분(`hidden`)은 미확정 부위로 들어갑니다. 이미 적어 둔 구성품·좌우·미확정은 바꾸지 않습니다. 쓰지 않을 구성품은 `--skip <이름>`, 넣지 않을 `hidden` 문장은 `--skip-hidden <문장>`으로 뺍니다. `hidden` 문장은 생성 요청문에 그대로 실리므로 쓰지 않을 물건의 이름이 든 문장은 빼세요. 응답은 판독 모델이 읽은 값이고 앱이 확인한 사실이 아닙니다. 같은 원본도 받을 때마다 구성품 이름 표기(‘셔츠’/‘흰 셔츠’)와 `hidden` 줄 수가 조금씩 달라집니다.
- **뒷면 자료가 없는 구성품은 시트에 앞면 한 칸만 그립니다.** 새로 만든 의상의 기본입니다. 미확정 부위에 뒷면을 확인할 수 없다고 적고 보완을 맡기지 않은 구성품이 여기에 해당합니다. 이전처럼 ‘자료 없음’ 칸을 두려면 `costume sheet <ID> --empty-back label`, 되돌리려면 `--empty-back omit`을 씁니다. 이전에 저장한 의상은 당시 배치(‘자료 없음’ 칸)를 그대로 유지합니다.

## 검수 파일 채우기

`review template`이 내려 주는 JSON에는 제출 당시 목표(`targets`)와 빈 검수 항목(`review.items`)이 들어 있습니다. 항목마다 실제로 본 부위(`region`), 본 내용(`observation`), 판정(`verdict`)을 적고 `review save`로 저장합니다. 채우지 않은 항목이 있으면 저장이 거부되고, 불일치나 확인 불가가 하나라도 있으면 채택이 거부됩니다.
