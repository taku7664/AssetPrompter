/** 원본 두 이미지를 재해석·확대하지 않고 오른쪽에 가이드를 놓습니다. */
export function assemblyLayout(
  result: { width: number; height: number },
  guide: { width: number; height: number },
) {
  for (const n of [result.width, result.height, guide.width, guide.height])
    if (!Number.isSafeInteger(n) || n < 1) throw new Error('이미지 크기를 확인하세요.');
  const width = result.width + 24 + guide.width;
  const height = Math.max(result.height, guide.height);
  if (width > 16000 || height > 16000 || width * height > 40000000)
    throw new Error(
      '원본 크기로 조립하면 4천만 픽셀 또는 한 변 16000px를 넘습니다. 자동 축소하지 않으므로 더 작은 별도 자료를 선택하세요.',
    );
  return { width, height, resultX: 0, guideX: result.width + 24, y: 0 };
}
