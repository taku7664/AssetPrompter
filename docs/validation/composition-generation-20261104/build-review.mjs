import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
const dir = new URL('./', import.meta.url);
const files = [...(await readdir(dir)).filter(n => /^preview.*\.png$/.test(n) && !n.startsWith('preview-other-') && !n.startsWith('preview-synthetic-')), 'app-axis-neutral-v8.png'].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
const notes = {
 'preview-v12.png':'손잡이와 칼날의 축 불일치. 이전 수용 이후 재검토로 미합격.',
 'preview-v16-failed.png':'골격 표현 후보. 가드 잡기와 화면 내부 다리 절단이 남음.',
 'preview-v18.png':'검 전용 진단 편집. 잡기와 경계 개선, 범용 출력 아님.',
 'preview-v21.png':'v16→v20→v21 편집 결과. 잡기·경계 부분 개선, 최초 생성 안정성 미검증.',
 'preview-v24-partial.png':'공통 수정문이 잡는 부품을 개선했지만 축은 불일치.',
 'preview-v25-axis-failed.png':'수동 근사점에서 축 방향 차이 약 10도. 정밀 측정 아님.',
 'preview-v26-axis-failed.png':'손 위치 고정 완화 후에도 축 불일치.',
 'preview-v27-detail.png':'접촉부 확대 진단. 전체 구도 산출물 아님. 축 차이 잔존.',
 'preview-v43-unmasked-structure-partial.png':'매끈한 몸체와 세로 손잡이. 검 축은 여전히 어긋나 미합격.',
 'preview-v44-short-prompt-failed.png':'짧은 요청문에서 원본 체형·귀·소품 색이 다시 유입돼 미합격.',
 'preview-v45-blade-removed-diagnostic.png':'검날 제거 과정의 중간 이미지. 결과 산출물 아님.',
 'preview-v46-prop-removed-diagnostic.png':'소품 전체 제거 과정의 중간 이미지. 결과 산출물 아님.',
 'preview-v47-manual-composite-diagnostic.png':'이 사진의 수동 좌표로 한 축 소품을 합성한 진단. 앱의 범용 출력 아님.',
 'preview-v48-manual-geometry-polish.png':'수동 축 합성 후 표면을 다듬은 후보. 일반 처리·앱 자동 재현 검증 전이며 목표 전체 합격 아님.',
 'preview-v48-repeat1.png':'같은 수동 합성본과 같은 다듬기 요청문의 독립 반복 1. 축 유지. 자동 원본 생성 검증 아님.',
 'preview-v48-repeat2.png':'같은 수동 합성본과 같은 다듬기 요청문의 독립 반복 2. 축 유지. 자동 원본 생성 검증 아님.',
 'preview-v48-repeat3.png':'같은 수동 합성본과 같은 다듬기 요청문의 독립 반복 3. 축 유지. 자동 원본 생성 검증 아님.',
 'preview-v49-axis-overlay-partial.png':'원본 위 강체 축 표시를 입력했지만 손잡이와 칼날 축 불일치가 남음.',
 'preview-v50-add-prop-failed.png':'소품 없는 몸체에 축 표시 원본을 보고 추가했지만 가로 막대를 쥐는 구조가 재발함.',
 'preview-v51-direct-no-prop-failed.png':'원본에서 소품은 지웠지만 원본의 넓은 골반·허벅지 비율을 답습해 미합격.',
 'preview-v52-neutral-torso-failed.png':'자세 없는 중립 몸통 예시를 넣어도 원본 체형 답습과 가로 가드 잡기가 재발해 미합격.',
 'preview-v53-box-derived-composite.png':'두 수동 상자로 칼날·가드 방향을 찾은 진단. 소품 모양과 손 앞 가림은 이 사진 전용이며 접촉 품질 미합격.',
 'preview-v54-box-axis-polish.png':'상자 기반 축 합성본을 기존 요청문으로 다듬은 결과. 축 유지, 허리 굴곡 잔존. 수동 가림 입력 의존.',
 'preview-v55-torso-edit.png':'v54의 허리·골반 윤곽을 추가 편집한 결과. 시각상 중립 몸통과 직선 소품. 다단계 수동 사례이며 앱 자동 생성 아님.',
 'preview-v56-neutral-no-prop.png':'v55에서 소품만 지운 바탕. 앱 수동 축 보정 입력이며 그 자체로 최종 결과가 아님.',
 'app-axis-neutral-v8.png':'앱에서 축 두 점과 손 영역을 지정해 만든 결과. 저장·재열기 통과, 원본에서 자동 생성한 결과 아님.',
 'preview-v57-app-axis-polish.png':'앱 수동 보정 결과를 같은 요청문으로 다듬은 첫 결과. 원본에서 독립 자동 생성한 이미지 아님.',
 'preview-v57-repeat1.png':'같은 앱 수동 보정 이미지·요청문으로 만든 다듬기 독립 반복 1. 한 축과 파지 유지.',
 'preview-v57-repeat2.png':'같은 앱 수동 보정 이미지·요청문으로 만든 다듬기 독립 반복 2. 한 축과 파지 유지.',
 'preview-v57-repeat3.png':'같은 앱 수동 보정 이미지·요청문으로 만든 다듬기 독립 반복 3. 한 축과 파지 유지.',
 'preview-v58-direct-prop-free-body-follow.png':'첫 원본에서 소품 없는 자세 바탕을 바로 생성. 자세·잘림 유지, 원본 체형 잔존.',
 'preview-v59-direct-neutral-no-prop.png':'v58의 몸통·허벅지 두께만 편집. 중립화 개선, 정밀 관절 위치 미확인.',
 'preview-v60-direct-axis-output.png':'v59를 앱에 넣고 사용자가 축과 손 앞 가림을 지정. 저장·재열기 통과.',
 'preview-v61-direct-pipeline-polish.png':'v60의 검 표면만 다듬은 이번 파이프라인 결과. 단일 사례이며 첫 단계 독립 반복은 출력 안전 검사에서 차단.',
 'preview-v62-current-result-axis.png':'소품 없는 현재 결과를 다시 업로드하지 않고 축 보정. v60과 SHA256 동일.'
};
const items = files.map(file=>({file,note:notes[file] || '실험 중간 결과. 전체 합격으로 채택하지 않음. 세부 판정은 실험 기록 참조.'}));
for (const f of ['reference.png',...files]) await stat(new URL(f,dir));
const page = `<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>포즈 생성 실험 — 전체 산출물 비교</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f3f5f4;color:#24372e;font:15px/1.6 system-ui}main{max-width:1080px;margin:auto;padding:24px}h1{font-size:24px}section{padding:20px;background:white;border:1px solid #d5dfd9;border-radius:12px;margin:16px 0}select{max-width:100%;padding:8px;font:inherit}figure{margin:0}img{display:block;width:100%;height:auto;object-fit:contain;margin:auto}figcaption{margin:10px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px}.status{color:#913e31}a{color:#246648}.note{min-height:3em}@media(max-width:600px){main{padding:12px}.pair{gap:8px}section{padding:12px}}</style>
<main><h1>포즈·구도 실제 생성물 비교</h1><p class="status">전체 합격 없음 · 앱 기본값 미반영 · Goal 진행 중</p>
<p>원본 1장과 실험 산출물 ${items.length}장을 비교합니다. 확대 편집, 수동 축 합성, 단계별 보정은 앱의 독립 생성 성공으로 세지 않습니다.</p>
<section><label for="pick">검토할 산출물</label> <select id="pick"></select><p id="note" class="note"></p>
<div class="pair"><figure><figcaption>원본 · 153 × 311</figcaption><a href="reference.png" target="_blank"><img src="reference.png" alt="원본 자세"></a></figure><figure><figcaption id="name"></figcaption><a id="full" target="_blank"><img id="result" alt="선택한 실제 생성 결과"></a></figure></div><p>이미지를 누르면 원본 크기로 열립니다.</p></section>
<section><h2>검증 범위</h2><p>v28 확대본 편집과 v58의 첫 추가 반복은 출력 안전 검사에서 거절돼 결과가 없습니다. 거절을 이미지 품질 실패로 세거나 같은 요청으로 재시도하지 않았습니다.</p><p>새 파이프라인의 원본부터 최종 결과까지 독립 3회와 다른 원본의 전체 품질 합격은 아직 완료하지 않았습니다. 앱의 수동 축 보정 저장·재열기는 확인했습니다.</p><a href="topology-reference-review.md">실험 기록</a> · <a href="v25-axis-observation.json">축 근사 측정 근거</a></section>
<script>const items=${JSON.stringify(items)};const pick=document.getElementById('pick');items.forEach((x,i)=>pick.add(new Option(x.file,i)));function show(){const x=items[Number(pick.value)];document.getElementById('result').src=x.file;document.getElementById('full').href=x.file;document.getElementById('name').textContent=x.file;document.getElementById('note').textContent=x.note;}pick.value=items.findIndex(x=>x.file==='preview-v61-direct-pipeline-polish.png');pick.addEventListener('change',show);show();</script></main></html>`;
await writeFile(new URL('review-all.html',dir),page);
await writeFile(new URL('review-manifest.json',dir),JSON.stringify({source:'reference.png',overallAccepted:false,items},null,2)+'\n');
console.log(JSON.stringify({images:items.length,referencedFilesExist:true,output:'review-all.html'}));
