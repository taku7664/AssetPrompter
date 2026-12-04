# 작은 검 독립 반복 1 · 손 모양을 바꾼 무소품 바탕

2026-11-05, Asia/Seoul. `reference.png` 한 장과 앱 요청문 `app-exported-pose-prompt-axis-diagnostic-20261105.txt`로 만든 독립 반복 1 `repeat-1-default.png`에서 시작했다. 기본 결과는 손이 길이 방향 자루 대신 가로 가드를 잡아 실패했다. 이 문서는 실패한 결과를 살리는 선택형 보정의 **진단**이며, 앱 기본 생성이 성공했다는 기록이 아니다.

## 가설과 조건

- 가설: 축의 좌우 위치만 바꿔도 파지가 실패한 이유는 `repeat-1-body.png`의 손이 원통을 감싸는 모양이 아니기 때문이다. 무소품 바탕의 손 모양을 먼저 바꾸면 같은 축에서 손과 자루가 더 자연스럽게 만난다.
- 고정: 같은 원본, 기본 생성 결과 `repeat-1-default.png`, 소품을 지운 뒤 체형을 중립화한 `repeat-1-body.png`, 앱의 `소품 축 보정` 기능, 날·가드 형태, 굵기 2.5%, 손잡이 길이 6.5. 축의 화면 지정점은 가드 `(520,339)`, 검 끝 `(776,400)`으로 직전 오른쪽 후보와 같다. 이 숫자는 이번 화면의 진단 좌표이며 제품 기본값이 아니다.
- 변경: `repeat-1-body.png`를 참조해 검은 없는 상태로 손만 빈 원통 파지 형태로 그리도록 이미지 생성 도구에 요청했다. 출력이 `repeat-1-open-grip-base.png`다. 기존 바탕에서 손의 위치와 모양이 실제로 일부 달라졌으므로 손 모양 이외의 픽셀 일치를 증명하지는 않는다.
- 예상: 자루가 손 안의 빈 공간을 지나가며 손가락이 자루 앞에 놓이고, 나머지 자세와 프레임은 바탕과 같다.
- 실제: 앱에서 이 바탕을 선택하고 같은 축을 지정한 `repeat-1-open-grip-axis-unadopted.png`는 앞선 좌우 축 후보보다 자루가 손 안으로 들어왔다. 하지만 손 안쪽에 밝은 테두리가 생기고 손잡이 끝이 손목 뒤로 가려진다. 파지의 화면 품질을 합격으로 판정하지 않았다.
- 다음 행동: 손을 앞에 놓는 현재 마스크가 빈 공간과 테두리를 함께 복사하는지 점검한다. 접촉부가 보이는 결과를 만들기 전까지 이 후보를 채택하지 않는다. 같은 원본의 독립 반복 2·3도 아직 최종 보정과 판정을 끝내지 않았다.

## 실제 사용 흐름

아래 따옴표는 실제 사용자 발언이 아니라 조작하면서 적은 사용자 관점 혼잣말이다.

| 조작 | 사용자 관점 혼잣말 | 실행 결과 |
| --- | --- | --- |
| 저장된 포즈 가이드 열기 | “반복 1의 원본 출력과 바탕이 이미 있으니 이어서 고치겠습니다.” | `포즈 진단 · 앱 기본 출력 검 파지 복구 2026-11-05` 버전 3을 열고 4단계로 이동했다. |
| 손 모양 바탕 등록 | “주먹 안에 자루가 들어갈 공간을 만든 그림을 먼저 넣겠습니다.” | `repeat-1-open-grip-base.png`를 결과 11로 넣고 중간 바탕이라고 메모했다. |
| 축과 손 지정 | “원본 검의 가드와 끝을 찍고, 빈 손 그림을 바탕으로 쓰겠습니다.” | 결과 7을 원본 출력으로 고르고 결과 11을 바탕으로 선택했다. 확대 화면에서 가드와 끝을 찍고 `손 영역 드래그`로 손을 앞에 합성했다. |
| 결과 판정·저장 | “손은 자루 근처에 왔지만 접촉면이 지저분해서 아직 못 쓰겠습니다.” | 결과 12를 등록하고 미채택 메모를 남겼다. 가이드 버전 4 저장 표시를 확인했다. 저장한 가이드를 새 작업에서 다시 여는 검증은 이번 후보에는 아직 하지 않았다. |

## 여섯 기준의 현재 판정

| 기준 | 결과 12 |
| --- | --- |
| 고유 체형 제거 | 회색 중립 몸통을 유지한다. 보이는 범위 통과. |
| 자세·카메라·배치 | 한쪽 다리를 든 큰 자세와 대각선 소품 배치는 유지한다. 관절과 시점의 정밀 일치는 미확인. |
| 길이 방향 파지 | 자루가 손 안으로 들어왔으나 접촉부에 밝은 테두리가 남는다. 미통과. |
| 소품 연결과 방향 | 손잡이·가드·칼날이 한 축으로 이어진다. 보이는 범위 통과. |
| 관통·변형 | 손 안쪽 합성 경계가 보인다. 미통과. |
| 화면 잘림 | 서 있는 다리는 화면 아래로 이어지고 든 발은 화면 안에 있다. 보이는 범위 통과. |

## 실제 이미지 편집 요청문

입력은 `repeat-1-body.png` 한 장이었다. 아래 문구는 이번 사례를 진단하기 위해 직접 작성했으며 앱 공통 요청문에 반영하지 않았다.

> Edit the attached full-body neutral mannequin image. Preserve the exact camera angle, framing, head and torso orientation, arm positions, leg pose, smooth continuous gray mannequin material, background, and bottom crop. Keep the sword completely absent. Change only the lowered hand on the viewer's left: instead of a closed flat fist, make the fingers naturally curl around an EMPTY invisible cylindrical grip whose long axis runs diagonally from upper left near the wrist toward lower right near the hip. Leave a narrow clear cylindrical opening through the palm, with four fingers and thumb posed as if encircling an unseen handle. The hand must remain in the same screen location, with believable wrist connection. Do not draw a sword, handle, guide, outline, rod, or marker. Output one complete image at the same aspect ratio.

`repeat-1-axis-left-failed.png`, `repeat-1-axis-right-failed.png`, `repeat-1-open-grip-base.png`, `repeat-1-open-grip-axis-unadopted.png`를 원본과 나란히 보면 축 위치와 손 모양의 차이를 확인할 수 있다.

## 검 끝 위치를 원본에 맞춘 뒤 손 접촉 편집

처음 앱 축 후보는 검 끝이 원본보다 화면 아래로 내려갔다. 기존 칼날이 있는 이미지를 모델에 다시 보내 길이를 줄이는 실험도 했다. 첫 출력과 추가 3장은 `repeat-1-model-length-first.png`, `repeat-1-model-length-repeat1.png`, `repeat-1-model-length-repeat2.png`, `repeat-1-model-length-repeat3.png`에 보존했다. 이 네 장은 **같은 중간 이미지와 같은 길이 보정 요청문**을 사용했다. 검 끝 위치는 가까워졌지만, 앱에서 사용자가 직접 축 끝을 지정할 수 있으므로 이 모델 편집을 필수 단계로 채택하지 않았다.

길이 편집의 밝은 칼날 면을 처음에는 기존 칼날이 남은 잔상이라고 판단했다. 이후 소품 없는 바탕에서 앱이 새로 그린 `repeat-1-original-tip-app-axis.png`에도 같은 밝은 면과 다리 사이 배경이 보였다. 모델이 칼날을 중복 생성했다는 판단은 근거가 부족하므로 철회했다. 별도 실패로 집계하지 않는다.

앱에서 결과 7을 축의 기준으로, 결과 11을 무소품 바탕으로 다시 선택했다. 확대 화면에서 가드 `(520,339)`와 원본 검 끝의 상대 높이에 가까운 끝 `(773,260)`을 지정했다. 이 값은 당시 **화면 좌표**로, 다른 이미지나 창 크기에 적용하는 고정값이 아니다. `손 영역 드래그`를 적용하고 결과 13으로 등록한 이미지가 `repeat-1-original-tip-app-axis.png`다. 앱 가이드 버전 5에 중간 결과로 저장했다.

결과 13을 한 장만 입력으로 하여 아래 요청문으로 손과 자루의 접촉을 편집했다. 첫 출력 `repeat-1-final-first.png` 뒤에 **동일한 입력 이미지·동일한 요청문**으로 독립 생성한 세 장이 `repeat-1-final-repeat1.png`부터 `repeat-1-final-repeat3.png`까지다. 네 결과 모두 앱 결과 14~17에 메모와 함께 넣고 버전 6으로 저장했다. 새 작업을 연 뒤 버전 6을 다시 열어 결과 17과 메모가 복원되는 것을 브라우저에서 확인했다. 로컬 네 PNG와 앱 이미지 저장 파일의 SHA-256은 각각 일치했다.

> Refine the attached full image as a neutral pose-and-composition reference. Preserve the exact smooth gray mannequin body, head, camera, framing, standing leg crop, raised leg, arm positions, straight diagonal sword axis, guard position, and blade tip. Make the lowered hand visibly wrap around the LENGTHWISE dark handle between the round pommel and the crossguard: fingers pass in front of the handle while the handle continues behind the fingers and emerges below the palm. Remove the pale cutout halo and any gaps around the thumb and fingers; keep natural skin-to-handle contact. The hand must not grasp the crossguard. Do not change the mannequin into articulated joint spheres or add identity, clothing, or texture. Output one complete full-frame image.

이 문구는 **진단용 수동 편집 요청문**이다. 앱이 기본으로 내보내는 포즈 요청문이나 제품 공통 결과로 보고하지 않는다. 네 결과는 [한 화면 비교](repeat-1-final-review.html)에서 원본과 함께 볼 수 있다.

| 품질 기준 | 첫 출력 | 반복 1 | 반복 2 | 반복 3 |
| --- | --- | --- | --- | --- |
| 고유 체형 제거 | 회색 중립 몸통 유지 | 유지 | 유지 | 유지 |
| 자세·카메라·배치 | 한쪽 다리를 든 큰 자세와 3/4에 가까운 방향 유지. 정밀 위치 미확인 | 같은 큰 배치 | 같은 큰 배치 | 같은 큰 배치 |
| 길이 방향 파지 | 손가락이 자루 앞을 감싸고 가드는 손 아래에 있음 | 보이는 범위에서 유지 | 보이는 범위에서 유지 | 보이는 범위에서 유지 |
| 소품 연결·방향 | 자루·가드·직선 칼날 연결, 끝이 원본의 상대 위치에 가까움 | 유지 | 유지 | 유지 |
| 관통·변형 | 뚜렷한 관통은 보이지 않음. 원본의 가려진 손 안쪽과 정밀 비교 불가 | 같음 | 같음 | 같음 |
| 화면 잘림 | 지지 다리는 화면 아래로 이어지고 든 발은 화면 안에 있음 | 유지 | 유지 | 유지 |

네 장은 **마지막 손 접촉 편집 단계의 반복**이다. 처음 원본→중립화→열린 손 바탕→축 합성을 네 번 독립 수행한 결과가 아니다. 다른 원본에서도 같은 절차가 통하는지, 앱 기본 요청문과 선택형 보정 안내를 어떤 공통 방식으로 연결할지는 아직 검증하지 않았다. 따라서 이 네 장은 시각적으로 사용 가능해 보이는 후보로 보관하되 제품의 안정적 성공으로 확정하지 않고 앱의 채택 체크도 하지 않았다.

### 원본 검 길이 재대조

이후 원본과 네 후보를 전체 높이 기준으로 다시 비교했다. 위 표에서 검 끝이 원본의 상대 위치에 가깝다고 적은 판정은 틀렸다. 원본의 검 끝은 화면 높이의 약 92%까지 내려오지만, 네 후보는 약 81%에서 끝난다. 따라서 이 네 후보는 **검 길이·배치 기준 미통과**다. 긴 검 축으로 다시 만든 후보와 별도 편집 결과는 [후속 비교](full-pipeline-long-blade-review.html)에 구분해 놓았다.
