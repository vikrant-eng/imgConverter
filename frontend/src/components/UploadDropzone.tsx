import { ImagePlus, UploadCloud } from "lucide-react";
import { useRef } from "react";

interface UploadDropzoneProps {
  onFilesAdded: (files: FileList | null) => void;
  title?: string;
  description?: string;
  multiple?: boolean;
  buttonLabel?: string;
  acceptedLabel?: string;
}

export function UploadDropzone({
  onFilesAdded,
  title = "Drop images into the studio",
  description = "Upload one image or a full batch for conversion, compression, resizing, and smart optimization.",
  multiple = true,
  buttonLabel = "Choose files",
  acceptedLabel = "PNG, JPG, WEBP, BMP, TIFF, GIF, ICO",
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onFilesAdded(event.dataTransfer.files);
      }}
      className="group relative overflow-hidden rounded-[2rem] border border-amber-200/70 bg-panel p-8 shadow-panel"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(15,118,110,0.15),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(217,119,6,0.12),transparent_40%)]" />
      <div className="relative flex flex-col items-center gap-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ink text-white">
          <UploadCloud className="h-8 w-8" />
        </div>
        <div>
          <h2 className="font-display text-3xl text-ink">{title}</h2>
          <p className="mt-2 max-w-xl text-sm text-stone-600">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
          >
            {buttonLabel}
          </button>
          <span className="inline-flex items-center gap-2 rounded-full border border-stone-300 px-4 py-3 text-sm text-stone-600">
            <ImagePlus className="h-4 w-4" />
            {acceptedLabel}
          </span>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/bmp,image/tiff,image/gif,image/x-icon,.ico"
          multiple={multiple}
          className="hidden"
          onChange={(event) => onFilesAdded(event.target.files)}
        />
      </div>
    </div>
  );
}

