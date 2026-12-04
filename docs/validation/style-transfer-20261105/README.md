# 다른 화풍 적용 시험 · 흑백 펜화

## 입력과 결과

- 내용 기준: `content-blue-coat.png` — 파란 코트, 접은 주황 우산, 서 있는 인물.
- 화풍 기준: `style-reference-ink.jpg` — 다운로드 폴더의 흑백 펜화. 선·해칭·여백만 참고.
- 생성 결과: `result-ink-preview.png` — 두 이미지를 따로 역할 지정해 생성한 시험 이미지 한 장.

## 생성 요청문

> Use case: style-transfer. Produce one full-body illustration. Image 1 is the CONTENT image: preserve its single short dark-haired person, blue hooded coat silhouette, relaxed upright pose, left hand holding a closed umbrella at the side, framing and proportions. Image 2 is the STYLE image only: recreate its stark monochrome hand-drawn manga pen treatment, thin varied black ink strokes, energetic short hatch marks in shadows, areas left as bare white paper, sparse line-only construction, no filled gray or colored surfaces. Convert all content of Image 1 into black ink on plain white paper. The coat and umbrella remain recognizable by outlines and hatching, but all blue/orange/pink/beige color is removed. Do not import Image 2's face, hair design, close-up framing, handwritten number, spiral binding, page edge, or pose. Do not add text. Keep the entire person and umbrella visible, including both feet. Avoid smooth vector outlines, painterly shading, gradients, color, or a photographed sketchbook.

## 직접 비교

- 유지: 인물 한 명, 코트·우산·부츠, 서 있는 자세와 전신 구도.
- 전환: 색면을 없애고 흰 바탕의 검은 펜선과 짧은 해칭으로 표현.
- 가져오지 않음: 화풍 기준의 얼굴 클로즈업, 페이지 번호, 스프링 제본.
- 차이: 결과의 선이 기준 펜화보다 더 촘촘하고 정돈돼 있습니다. 화풍의 완전 일치나 반복 안정성은 확인하지 않았습니다.

이 파일은 생성 시험 기록입니다. 앱의 스타일 기준 이미지로 채택하거나 저장본을 바꾸지 않았습니다.
