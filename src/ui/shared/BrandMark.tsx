/** 제품 표식입니다. 글자 기호 대신 직접 그려 어떤 글꼴에서도 가운데에 놓입니다. */
export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    >
      <path d="M12 2.5 21.5 12 12 21.5 2.5 12Z" />
      <path d="M12 7.75 16.25 12 12 16.25 7.75 12Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
