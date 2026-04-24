import { CheckCircle2, Clock3, Download, LoaderCircle, Trash2, XCircle } from "lucide-react";

import { buildAssetUrl } from "../lib/api";
import type { QueueFile } from "../types";

interface FileQueueProps {
  files: QueueFile[];
  onToggleSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
}

function formatBytes(value: number | null | undefined) {
  if (!value && value !== 0) {
    return "—";
  }
  const units = ["B", "KB", "MB", "GB"];
  let size = value;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function StatusIcon({ status }: Pick<QueueFile, "status">) {
  if (status === "completed") {
    return <CheckCircle2 className="h-5 w-5 text-emerald-600" />;
  }
  if (status === "failed") {
    return <XCircle className="h-5 w-5 text-red-600" />;
  }
  if (status === "uploading") {
    return <LoaderCircle className="h-5 w-5 animate-spin text-accent" />;
  }
  return <Clock3 className="h-5 w-5 text-stone-500" />;
}

export function FileQueue({
  files,
  onToggleSelect,
  onRemove,
  onSelectAll,
  onClearSelection,
}: FileQueueProps) {
  const selectedCount = files.filter((item) => item.selected).length;

  return (
    <div className="rounded-[2rem] border border-stone-200 bg-panel p-6 shadow-panel">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-stone-500">
            Batch queue
          </p>
          <h3 className="mt-2 font-display text-2xl text-ink">Per-file progress</h3>
        </div>
        <span className="rounded-full bg-stone-100 px-4 py-2 text-sm font-medium text-stone-700">
          {selectedCount}/{files.length} selected
        </span>
      </div>

      {files.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onSelectAll}
            className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50"
          >
            Select all
          </button>
          <button
            type="button"
            onClick={onClearSelection}
            className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50"
          >
            Single select
          </button>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {files.length === 0 && (
          <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
            Your selected files will appear here.
          </div>
        )}

        {files.map((item) => (
          <div
            key={item.id}
            className="grid gap-4 rounded-3xl border border-stone-200 bg-white p-4 md:grid-cols-[120px_1fr_auto]"
          >
            <img
              src={item.previewUrl}
              alt={item.file.name}
              className="h-28 w-full rounded-2xl object-cover"
            />
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() => onToggleSelect(item.id)}
                        className="h-4 w-4 rounded border-stone-300 text-accent focus:ring-accent"
                      />
                      Select
                    </label>
                    <p className="font-semibold text-ink">{item.file.name}</p>
                  </div>
                  <p className="mt-1 text-sm text-stone-500">{formatBytes(item.file.size)}</p>
                </div>
                <StatusIcon status={item.status} />
              </div>

              <div className="mt-4 h-2 overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent to-accentWarm transition-all duration-300"
                  style={{ width: `${item.progress}%` }}
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-3 text-sm text-stone-600">
                <span>Status: {item.status}</span>
                {item.result?.reduction_percent !== null && item.result?.reduction_percent !== undefined && (
                  <span>
                    {item.result.reduction_percent >= 0
                      ? `Reduced: ${item.result.reduction_percent}%`
                      : `Increased: ${Math.abs(item.result.reduction_percent)}%`}
                  </span>
                )}
                {item.result?.output_size !== null && item.result?.output_size !== undefined && (
                  <span>Output: {formatBytes(item.result.output_size)}</span>
                )}
              </div>

              {item.result?.message && (
                <p className="mt-2 text-sm text-stone-600">{item.result.message}</p>
              )}
            </div>
            <div className="flex items-start justify-end gap-2">
              {item.result?.download_url ? (
                <a
                  href={buildAssetUrl(item.result.download_url)}
                  className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-800"
                >
                  <Download className="h-4 w-4" />
                  Download
                </a>
              ) : (
                <span className="rounded-full border border-stone-200 px-4 py-2 text-sm text-stone-400">
                  Pending
                </span>
              )}
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                className="inline-flex items-center gap-2 rounded-full border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
