# UI 자산

Kenney의 Fantasy UI Borders 1.0에서 가져온 이미지입니다. JroAIChat에 보관된 원본 이미지와 바이트가 같습니다.

- 출처: https://kenney.nl/assets/fantasy-ui-borders
- 사용 조건: CC0. 함께 보관한 `License.txt`를 확인하세요.
- `panel-border-000.png`: 작업실 패널과 대화상자에 사용합니다. 모서리 12px을 유지하는 테두리 이미지로 표시합니다.
- `panel-border-001.png`: 일반 버튼과 파일 선택 버튼에 사용합니다. 원본 모서리 12px을 잘라 화면에서는 6px로 표시합니다.
- `divider-003.png`: 작업실 제목 옆과 기존 하단의 구분 장식으로 사용합니다.

`src/ui/reference-theme.css`에서 JroAIChat의 `apps/web/src/theme.css`에 있는 공통 색상·프레임·제목 장식을 현재 작업실에 연결합니다. 이미지 전체를 버튼 크기로 늘리지 않고 `border-image`로 모서리를 보존합니다. 작은 닫기·도움말 버튼과 데이터 분류 표시에는 장식 테두리를 쓰지 않습니다. 원래 라이선스 문구는 유지하고 텍스트 줄바꿈과 빈 줄 공백만 저장소 규칙에 맞췄습니다.

`WorkspaceHeader.tsx`는 캐릭터·의상·가이드·장면의 제목과 작업실 이동을 같은 구조로 표시합니다. 전환 링크에도 버튼 테두리를 사용하고 현재 작업실을 강조합니다. 내부 편집 패널의 전체 레이아웃까지 레퍼런스와 일치시켰다는 뜻은 아닙니다.
