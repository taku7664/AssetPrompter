import { useRef } from 'react';

/** 이미지 틀에 더하기 표시를 얹은 그림입니다. 이미지를 넣는 자리마다 같은 그림을 씁니다. */
export function ImageAddIcon({ size = 36 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M13 4.5H6A2.5 2.5 0 0 0 3.5 7v10A2.5 2.5 0 0 0 6 19.5h10a2.5 2.5 0 0 0 2.5-2.5v-6" />
      <path d="m4 16.5 4.2-4.2a1.5 1.5 0 0 1 2.1 0l5.2 5.2" opacity=".55" />
      <circle cx="8.5" cy="8.75" r="1.25" fill="currentColor" stroke="none" opacity=".55" />
      <path d="M18.5 3v6M15.5 6h6" />
    </svg>
  );
}

/** 이미지가 아직 없을 때의 넣는 자리입니다. 파일 선택·끌어 놓기·붙여넣기를 같은 경로로 받습니다. */
export function ImageDropzone({
  title,
  hint,
  buttonLabel,
  inputLabel,
  disabled,
  multiple = true,
  compact = false,
  onFiles,
}: {
  title: string;
  hint?: string;
  buttonLabel: string;
  inputLabel: string;
  disabled: boolean;
  multiple?: boolean;
  /** 이미 이미지가 있을 때 카드 머리에 두는 작은 추가 버튼입니다. */
  compact?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const take = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  const field = (
    <input
      ref={input}
      hidden
      type="file"
      multiple={multiple}
      accept="image/png,image/jpeg,image/webp"
      aria-label={inputLabel}
      disabled={disabled}
      onChange={(event) => {
        take(event.target.files);
        event.target.value = '';
      }}
    />
  );
  if (compact)
    return (
      <>
        <button
          type="button"
          className="image-add"
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <ImageAddIcon size={16} />
          {buttonLabel}
        </button>
        {field}
      </>
    );
  return (
    <div
      className="image-dropzone"
      tabIndex={0}
      onDragOver={(event) => {
        if (!disabled && event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        if (disabled || !event.dataTransfer.files.length) return;
        event.preventDefault();
        take(event.dataTransfer.files);
      }}
      onPaste={(event) => {
        if (disabled || !event.clipboardData.files.length) return;
        event.preventDefault();
        take(event.clipboardData.files);
      }}
    >
      <ImageAddIcon />
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      <p>이미지를 끌어 놓거나 이 영역에서 Ctrl+V로 붙여넣어도 됩니다.</p>
      <button
        type="button"
        className="primary"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        {buttonLabel}
      </button>
      {field}
    </div>
  );
}
