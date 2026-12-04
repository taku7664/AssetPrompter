/** 화면을 보지 못하는 사용자와 AI가 순서를 놓치지 않게 흐름과 명령을 함께 적습니다. */
export const HELP = `AssetPrompter CLI — 화면 없이 같은 작업을 합니다.

실행: npm run cli -- <명령> [옵션]
서버: 먼저 npm run dev로 앱 서버를 실행하세요. 주소는 --url 또는 ASSETPROMPTER_URL로 바꿉니다. (기본 http://127.0.0.1:4317)
결과는 JSON으로 출력하며, next 항목에 다음에 할 일을 적어 둡니다.

이 CLI와 앱은 이미지를 만들지 않습니다.
  요청문과 번호가 붙은 이미지를 받아 외부 이미지 도구에 그대로 넣으세요.
  이미지 도구를 쓸 수 없으면 받은 폴더를 사람에게 넘겨 생성을 부탁하세요.
  생성 결과는 매번 달라집니다. 조건과 다르면 반려하고 retry로 다시 시도하세요.
  결과 등록은 채택이 아닙니다. 원본과 대조한 검수와 판정이 따로 필요합니다.

흐름
  1. 캐릭터 기준   character new → character extraction-prompt → (외부 판독) → character extraction-apply
                   → preview → run prepare → run export → (외부 생성) → run submit → run outcome
                   → review template → review save → decide
  2. 의상 기준     costume new → costume extraction-prompt → (외부 판독) → costume extraction-apply --reviewed
                   → (필요하면 costume side / unknown / constraint로 고침) → preview → run prepare … decide
  3. 포즈·표정·스타일 기준
                   guide new → guide tag-prompt → (외부 판독) → guide tag-apply --reviewed → preview → (포즈·표정은 외부 생성) → guide candidate → guide note → guide accept
  4. 장면 조합     scene new → scene sources → scene add-asset / add-guide → preview → run prepare … decide
  채택한 기준만 장면 조합에 쓸 수 있습니다. 원본만으로 시험하려면 scene new --original-trial과 scene add-original을 쓰세요.

공통 (종류: character | costume | guide | scene | turnaround)
  health                                   서버 연결 확인
  image add <파일>...                      이미지 등록 (바이트를 그대로 보관)
  image get <파일 ID> --out <파일>         등록한 이미지 내려받기
  list <종류>                              저장한 작업 목록
  versions <종류> <ID>                     저장 버전 목록
  get <종류> <ID> [--revision n] [--out 파일]   저장본 읽기
  put <종류> --file <파일> [--revision n]  JSON 전체를 새 버전으로 저장 (세부 편집용)
  schema <종류>                            저장 형식(JSON Schema)
  preview <종류> <ID> [--max-characters n] 요청문·오류·첨부 순서 확인

캐릭터
  character new --name <이름> --image <파일> --role <사용할 특징> [--ignore <가져오지 않을 특징>] [--direction <방향>]
                (이미지가 여러 장이면 --image/--role/--ignore/--direction을 같은 순서로 반복)
                --direction: 원본이 인물을 보여 주는 방향. 정면, 앞쪽 사선, 좌측면, 우측면, 뒤쪽 사선, 후면 중 하나.
                적어 두면 원본에 없는 시점은 원본 일치가 아니라 다른 시점과 이어지는지로 검수합니다.
                적지 않아도 extraction-apply --reviewed가 판독 응답의 관찰 방향을 옮겨 적습니다.
  character extraction-prompt <ID> [--dir 폴더]      판독 요청문과 원본 받기
  character extraction-apply <ID> --response <파일> [--reviewed]
                --reviewed 없이 실행하면 검토할 조건만 보여 주고 저장하지 않습니다.
  character field <ID> --label <항목 이름> [--natural | --no-natural] [--side <위치> [--opposite absent|unknown] | --no-side]
                --natural: 원본에서 확인할 수 없는 항목의 보이지 않는 부분을 생성기에 맡깁니다. 미확정 항목은 이 표시 없이는 채택할 수 없습니다.
                --side: 항목의 인물 기준 위치를 정하거나(--no-side로 지움) 고칩니다.
  character feature <ID> --label <이름> --value <설명> --evidence <원본에서 본 영역> [--evidence-image <번호>]
                [--side <위치> [--opposite absent|unknown]]
                눈밑점·흉터처럼 고유 특징 한 항목을 추가합니다. 위치를 정하면 4면도 요청문과 검수 목표에 시점마다 풀어 적습니다.

인물 기준 위치 (--side)
  left | right | center | bilateral. 좌우는 인물 자신의 몸 기준이며, 인물의 오른쪽은 정면에서 화면 왼쪽입니다.
  left·right는 그쪽에만 있다는 뜻입니다. 원본에서 반대쪽을 볼 수 없어 없다고 단정할 수 없으면 --opposite unknown을 붙이세요.
  대칭인 것은 적지 않습니다. 적지 않은 항목에는 좌우 문장이 나가지 않습니다.

의상
  costume new --name <이름> --image <파일> [--use <참고할 부분>] [--component <구성품>]...
                --use에 쓸 구성품과 쓰지 않을 물건을 적어 두면 판독 요청문에 그대로 실립니다.
                --component 없이 만들고 판독 응답으로 구성품을 채울 수 있습니다.
  costume extraction-prompt <ID> [--dir 폴더]        구성품·좌우·보이지 않는 부분을 읽어 달라는 판독 요청문과 원본 받기
  costume extraction-apply <ID> --response <파일> [--skip <구성품>]... [--skip-hidden <문장>]... [--reviewed]
                --reviewed 없이 실행하면 넣을 내용만 보여 주고 저장하지 않습니다. 원본과 대조한 뒤 --reviewed를 붙이세요.
                없는 구성품은 추가하고, 한쪽에만 있는 것은 좌우 조건으로, 뒷면이 보이지 않는 구성품과
                앞에서도 보이지 않는 부분은 미확정 부위로 넣습니다. 이미 적어 둔 값은 바꾸지 않습니다.
                --skip: 넣지 않을 구성품. --skip-hidden: 넣지 않을 '보이지 않는 부분' 문장("구성품: 문장"도 됩니다).
  costume component <ID> [--add <이름>]... [--remove <이름>]...
  costume unknown <ID> --component <이름> --reason <이유> [--action block] [--natural]
  costume side <ID> --component <이름> --side <위치> [--opposite absent|unknown] | --clear
                [--source observed|specified|inferred] [--evidence <영역> --evidence-image <번호>] [--required]
                귀걸이·한쪽 장갑·칼집처럼 한쪽에만 있는 구성품의 위치를 정합니다. 장면 요청문에 한 줄로 이어집니다.
  costume constraint <ID> --component <이름> --value '<JSON>' [--source observed|specified|inferred]
                [--evidence <영역> --evidence-image <번호>] [--required] [--accepted]
                value 예: {"kind":"count","count":2} {"kind":"side","side":"right"} {"kind":"color","value":"검정"}
  costume panel <ID> --component <이름> --side front|back --title <보여 줄 면>
  costume sheet <ID> --empty-back omit|label
                뒷면 자료가 없는 구성품을 앞면 한 칸만 그릴지(omit, 새 의상의 기본) '자료 없음' 칸으로 둘지(label) 고릅니다.
                뒷면 자료가 없다는 것은 미확정 부위에 뒷면을 확인할 수 없다고 적고 보완을 맡기지 않은 경우입니다.
                새 버전으로 저장하며 그 버전의 검수 목표가 함께 바뀝니다. 이전 버전의 채택은 그대로 남고 새 버전은 다시 제출·검수합니다.

기본 4면도
  turnaround placement <ID> --name <이름> --side <위치> [--opposite absent|unknown] | --remove <이름>
                한쪽에만 있는 것의 위치를 적습니다. 요청문의 [좌우 위치] 구역에 시점마다 풀어 적습니다.
                작업 생성과 그 밖의 편집은 get/put으로 합니다. 기본 4면도에는 검수 기록이 없습니다.

가이드
  guide new --kind pose|style|expression --name <이름> --target <적용 대상>
            --image <파일> --region <참고할 영역> [--text <태그> | --text-file 파일]
            [--supplement <보완>] [--prop none|remove|keep]   (--prop은 포즈에서 필수)
  guide tag-prompt <ID> [--reference 번호] [--scope 가져올 특징] [--ignore 뺄 특징] [--dir 폴더]
            레퍼런스에서 태그를 판독해 달라는 요청문과 원본 받기 (포즈=구도·포즈, 스타일=스타일, 표정=표정 그룹)
            스타일은 그림체 설명 문장도 함께 받습니다.
  guide tag-apply <ID> --response <응답 파일> [--reviewed] [--skip-uncertain] [--replace]
            판독 응답에서 태그는 가이드 원문에, 좌우·위치·관계 설명([notes])이나 그림체 설명은 보완문에 넣습니다.
            응답의 [그룹] 제목 줄은 넣지 않습니다. --reviewed 없이 실행하면 넣을 내용만 보여 줍니다.
            --skip-uncertain: 표기를 확신하지 못한 [unc] 표현을 뺍니다. --replace: 이미 적은 내용을 바꿉니다.
  guide set <ID> [--name] [--target] [--text|--text-file] [--supplement|--supplement-file] [--prop] [--region]...
  guide candidate <ID> --use-reference <번호> | --crop-reference <번호> --area 왼쪽,위,너비,높이 | --image <파일>...
  guide note <ID> --candidate <번호> --note <레퍼런스와 비교한 내용>
  guide accept <ID> --candidate <번호>      비교 기록이 있어야 채택합니다.
  guide unaccept <ID>

장면
  scene new --name <이름> --goal <목표>|--goal-file <파일> --subject <대상>... [--original-trial]
  scene sources [--all]                     선택할 수 있는 자료와 선택할 수 없는 이유 (기본은 쓸 수 있는 버전과 최근 버전만)
  scene set <ID> [--name] [--goal|--goal-file] [--subject <추가 대상>]...
  scene add-asset <ID> --asset <자료 ID> --subject <대상> [--revision n]
  scene add-guide <ID> --guide <가이드 ID> [--revision n] [--subject <대상>]... [--reviewed]
                --subject를 생략하면 장면 전체에 적용합니다. --reviewed는 원래 대상과 이번 적용 범위를 확인했다는 표시입니다.
                이미 넣은 가이드를 다시 지정하면 버전만 바꿉니다. (재시도에서 고친 가이드로 교체)
  scene add-original <ID> --kind character|costume --asset <자료 ID> --subject <대상> [--confirm-originals]
  scene exclude-component <ID> --asset <의상 ID> --component <구성품> --reason <이유>

제출·결과 (종류: character | costume | scene)
  run prepare <종류> <작업 ID> [--revision n]          저장 버전으로 제출 준비
  run export <종류> <제출 ID> --dir <폴더>             요청문과 번호 이미지 받기
  run submit <종류> <제출 ID> --service <도구> [--model 이름] [--note 메모]
             [--prompt-file 실제 보낸 문구] [--file-ids 실제 첨부 순서(쉼표)]
  run outcome <종류> <제출 ID> --image <결과 파일>... | --no-image <이유>
  run show <종류> <제출 ID>

검수·판정·재시도
  review targets <종류> <제출 ID>                      제출 당시 검수 목표
  review template <종류> <제출 ID> [--candidate 번호] [--out 파일]
  review save <종류> <제출 ID> --file <파일>
  decide <종류> <제출 ID> --status accepted|rejected|preview --reason <근거>
  retry <종류> <제출 ID> [--save] [--out 파일] [--review-revision n]
`;
