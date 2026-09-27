# AssetPrompter 기획 문서

이 폴더에는 AssetPrompter의 제품 방향과 검증 계획을 정리합니다. 지금은 제품 MVP를 만들기 전 단계입니다. 사람이 활성 MPD와 RI 작업을 수행하되, 반복 가능한 형식 검사와 RI 실행 입력 준비에는 검증 보조 Script를 사용합니다.

## 현재 결정

- Character 선행 검증을 마쳤고 기존 A–F Template 전체 검증까지 확장했습니다. 이후 Pose와 Composition을 합쳐 현재 활성 유형은 다섯 가지입니다.
- 제품 UI와 자산 관리 프로그램은 아직 만들지 않습니다.
- Character, Costume & Props, Pose와 Style에는 MPD Validator와 RI Compiler가 있습니다. 공용 Helper는 Pose의 입체 디스플레이 마네킹과 Costume & Props의 3×2 디테일 시트를 만들 생성 Prompt를 준비합니다. Helper가 이미지를 직접 생성하거나 채택하지는 않습니다. 이 도구들은 제품 MVP 범위를 확정한 결과가 아닙니다.
- 사람이 전체 작업을 통제하며, 생성형 보완이 필요한 단계에서만 외부 AI와 이미지 생성 서비스를 사용합니다.
- 수동 작업 중 반복되는 판단과 불편을 기록한 뒤 프로그램 MVP를 정합니다.
- Reference와 RI가 전달할 시각 정보를 MPD 자연어로 중복하지 않습니다.
- 생성형 AI는 원본 채택이나 결정론적 조립으로 해결할 수 없는 단계에만 사용합니다.

## 문서 구성

| 문서 | 역할 |
| --- | --- |
| [제품 방향](01-product-direction.md) | 제품이 해결하려는 문제와 하지 않는 일을 설명합니다 |
| [수동 검증 계획](02-manual-validation.md) | 프로그램을 만들기 전에 수행할 실제 제작 실험을 정의합니다 |
| [핵심 개념](03-core-concepts.md) | Template MPD RI Run 등 주요 개념의 경계를 정합니다 |
| [프로그램 MVP 경계](04-software-mvp-boundary.md) | 수동 검증 뒤 정할 프로그램 범위와 판단 기준을 설명합니다 |
| [결정과 미정 사항](05-decisions-and-open-questions.md) | 확정한 내용과 아직 정하지 않은 내용을 분리합니다 |
| [Character 수동 검증 결과](06-character-validation-findings.md) | 두 사례의 실제 생성 결과와 MVP에 주는 시사점을 기록합니다 |
| [A–F Template 수동 검증 결과](07-all-template-validation-findings.md) | 전체 Template의 실제 MPD와 RI 산출 결과와 개편 근거를 기록합니다 |

## 문서 관리 원칙

- 이 폴더의 문서는 구현 명세가 아닙니다. 검증을 통해 바뀔 수 있는 제품 기획입니다.
- 검증에서 확인한 사실과 아직 확인하지 않은 기대를 구분합니다.
- Template과 Schema가 구체화되면 별도 명세 문서에서 관리합니다.
- 같은 내용을 여러 문서에 반복하지 않습니다. 각 문서는 위 표의 역할만 맡습니다.

## 원본 자료

- [AssetPrompter 기획서 v1.9](https://docs.google.com/document/d/1T4BM4I2FQTf6V2bHruhgiMvJcRZBJbMmADUwV2-P-Uw/edit)
- [Google Drive 작업 폴더](https://drive.google.com/drive/folders/1DCUDILu-u_p0Fmwp3HuXobx9PN2r2n7l)

원본 기획서의 세부 아이디어를 모두 확정 사항으로 옮기지는 않았습니다. 현재 단계에서 필요한 방향과 검증 범위만 추렸습니다.
