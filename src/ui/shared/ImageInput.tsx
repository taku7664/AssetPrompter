import { useRef } from 'react';
import { ImagePlus } from 'lucide-react';

/** 파일 선택·끌어 놓기·이미지 붙여넣기를 같은 등록 경로로 전달합니다. */
export function ImageInput({
  disabled,
  onFiles,
}: {
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className="guide-image-input"
      tabIndex={0}
      aria-label="결과 이미지 넣기"
      onDragOver={(event) => {
        if (!disabled && event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        if (disabled || !event.dataTransfer.files.length) return;
        event.preventDefault();
        onFiles(Array.from(event.dataTransfer.files));
      }}
      onPaste={(event) => {
        if (disabled || !event.clipboardData.files.length) return;
        event.preventDefault();
        onFiles(Array.from(event.clipboardData.files));
      }}
    >
      <button
        type="button"
        className="guide-upload"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <ImagePlus size={17} aria-hidden="true" /> 결과 이미지 추가
      </button>
      <small>이미지를 끌어 놓거나 이곳을 클릭하고 Ctrl+V로 붙여넣으세요.</small>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        aria-label="결과 이미지 파일 선택"
        onChange={(event) => {
          if (event.target.files?.length) onFiles(Array.from(event.target.files));
          event.target.value = '';
        }}
      />
    </div>
  );
}
