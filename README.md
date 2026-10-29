# AssetPrompter

캐릭터·의상 기준 자료를 편집하고, 생성 요청문과 참조 이미지를 정리하는 로컬 웹앱입니다. 이미지 생성은 외부 서비스에서 직접 진행합니다. 생성 이미지의 체형·의상 일관성은 아직 확보하지 못했습니다.

## 실행

Windows에서는 루트의 **AssetPrompter.cmd**를 더블클릭하세요. 필요한 화면을 빌드하고 서버가 준비되면 브라우저를 엽니다. 실행 중인 서버가 있으면 해당 화면을 엽니다. 실행 창을 닫으면 새로 시작한 서버가 종료됩니다.

독립 실행형 exe는 아닙니다. Node.js 24.14 이상이 필요합니다. 처음 설치할 때 저장소에서 다음 명령을 한 번 실행하세요.

```powershell
npm ci
```

접속 주소는 http://127.0.0.1:4317 입니다. 다른 포트는 PORT 환경 변수로 지정합니다. 개발 중에는 `npm run dev`, 터미널에서 일반 실행은 `npm run build` 후 `npm start`를 사용하세요.

## 폴더

| 위치 | 내용 |
| --- | --- |
| AssetPrompter.cmd | 더블클릭 실행 |
| data/ | 저장한 작업·이미지·DB |
| src/ · server/ · public/ | 앱 화면·서버·정적 자산 |
| scripts/ | 실행 보조 코드 |
| docs/guide/ | 사용법과 제출 예시 |
| docs/design/ | 제품·화면·데이터 설계 |
| docs/development/ | 구현 계획과 작업 기록 |
| docs/validation/ | 보관한 검증 근거와 이미지 |
| tests/ | 자동 검사 |
| .cache/ | 임시 파일과 테스트 실행 결과 |
| dist/ · node_modules/ | 빌드 결과와 설치한 의존성 |
| old/ | 이전 작업물 보관 |

`data/`는 사용자 자료입니다. 캐시와 구분해 보관하세요. 루트 설정 파일은 빌드와 검사에 사용합니다.

[상세 사용법](docs/guide/running.md) · [캐릭터 사용 순서](docs/guide/character-user-workflow.md) · [문서 목록](docs/README.md)
