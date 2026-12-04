# 공간 조건 생성 비교 실험안 — 미승인·미실행

## 현재 근거
v37/v38은 수동 가림/구조 입력으로 잡기 관계를 개선했으나 원본 관절 위치를 보존하지 못했다. 현재 built-in image_gen 도구 인자에는 ControlNet, 좌표 강제, seed 고정 입력이 없다. 관절 도식을 일반 참조로 제공하는 방식과 공간 조건 네트워크는 구분한다.

## 제안 범위
기존 앱과 built-in 생성기는 유지한다. 별도 Python 3.12 가상환경에서 SDXL base + thibaud/controlnet-openpose-sdxl-1.0의 관절 조건 비교 실험만 한다. 해당 원본과 수동 관측한 관절 자료를 동일하게 사용하며 다른 원본 성공으로 대체하지 않는다. 기존 파란 선 도식은 OpenPose 형식이 아니므로 모델이 요구하는 형식으로 변환한다. 모델 교체 결과는 원래 생성기의 수정 성공으로 보고하지 않는다.

대상 환경은 F:/AI/Temp/AssetPrompter-controlnet-experiment이며 프로젝트 의존성과 전역 Python은 변경하지 않는다. torch, diffusers, transformers, accelerate, safetensors 및 관련 의존성을 격리 설치하고 모델을 내려받아야 한다. 디스크 사용 상한은 실험 환경 전체 20GB로 제안한다. 이는 예상 실측 용량이 아니라 허용 상한이다. 초과가 예상되면 다운로드 전에 재검토한다. 외부 유료 API를 사용하지 않으며 모델 다운로드와 로컬 GPU 연산이 발생한다. 저장 결과만 프로젝트 검증 폴더에 복사한다.

현재 조회: NVIDIA GeForce RTX 2080, VRAM 8192MiB, 드라이버 610.47. Python 기본 3.14.6과 별도 3.12 설치를 확인했다. CPU offload를 검토하되 이 장비의 실제 실행 성공/속도/메모리 사용량은 미확인이다.

## 순서와 실패 시 판정
1. 승인 후 버전/파일 용량/라이선스 조건을 확인하고 환경을 구성한다. 모델 카드의 OpenPose 라이선스 참조를 제품 사용 허가로 간주하지 않는다.
2. 원본을 바꾸지 않고 동일 관절 조건으로 한 장을 생성한다. 자세 오차와 체형·손·소품 오류를 각각 기록한다.
3. 공간 조건만으로 손·소품 연결은 보장되지 않는다. 관절 보존 개선이 없으면 대량 생성으로 넘기지 않고 이 경로를 종료한다.
4. 개선이 있더라도 최종 6항목을 모두 통과하기 전 추가 3회 안정성 합격이나 제품 적용으로 세지 않는다.
5. 실험 후 생성 프로세스는 종료하고 모델/환경 파일은 크기와 경로를 보고한다. 사용자 기존 데이터는 수정/삭제하지 않는다.

## 한계
ControlNet은 공간 조건을 반영하는 학습 모델이며 좌표를 강제로 고정하는 기하 렌더러가 아니다. 수동 관절 표기는 별도 진단 자료다. 이 실험이 성공해도 자동 관절 추출·원본 가림 처리·소품 강체 연결·원래 앱 흐름의 범용성을 추가로 해결해야 한다. 현재 목표의 범위나 합격 기준을 낮추지 않는다.

## 출처
- https://huggingface.co/docs/diffusers/using-diffusers/controlnet — 구조 조건 및 영향 강도
- https://huggingface.co/thibaud/controlnet-openpose-sdxl-1.0 — SDXL/OpenPose 예제와 라이선스 안내
- https://huggingface.co/docs/diffusers/optimization/memory — CPU offload 등 메모리 절약 방법

이번 턴에는 조회와 계획 문서 작성만 수행했다. 패키지 설치, 모델 다운로드, 앱 변경은 하지 않았다.

## 메타데이터 사전 점검
선택한 FP16 SDXL 구성요소와 OpenPoseXL2 가중치 합계는 11,942,179,259바이트(11.94GB, 11.12GiB)다. 패키지·캐시·변환 사본은 별도이므로 총 20GB 충족은 아직 검증하지 못했다. 저장소 전체 다운로드는 하지 않고 필요한 파일만 고정 revision으로 선택해야 한다. 모델 파일은 다운로드하지 않았다.

ControlNet 저장소의 현재 파일명은 OpenPoseXL2.safetensors이며 기본 Diffusers 파일명과 다르다. 모델 카드의 from_pretrained 예제를 그대로 실행 가능하다고 가정하지 않는다. 공식 single-file 로더가 ControlNetModel을 지원하지만 이 체크포인트의 실제 호환성은 설치 승인 후 검증 대상이다. 근거: https://huggingface.co/docs/diffusers/api/loaders/single_file 및 각 저장소의 공개 API 메타데이터. 세부 목록은 controlnet-preflight.json.

기존 v32/v33·v34·v36 manifest가 참조하는 15개 파일 항목은 현재 SHA256과 일치했다. 이는 파일 보존 확인이며 이미지 품질/앱 사용 합격이 아니다.

