import type { ProcessingForm } from "../types";

interface ControlPanelProps {
  form: ProcessingForm;
  onChange: <K extends keyof ProcessingForm>(key: K, value: ProcessingForm[K]) => void;
  onSmartOptimize: () => void;
  onSubmit: () => void;
  processing: boolean;
  hasFiles: boolean;
}

const formats = ["png", "jpg", "jpeg", "webp", "bmp", "tiff", "gif", "ico"] as const;
const usageOptions = [
  { label: "Web", value: "web" },
  { label: "Print", value: "print" },
  { label: "Social", value: "social" },
] as const;

export function ControlPanel({
  form,
  onChange,
  onSmartOptimize,
  onSubmit,
  processing,
  hasFiles,
}: ControlPanelProps) {
  return (
    <div className="rounded-[2rem] border border-stone-200 bg-panel p-6 shadow-panel">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-stone-500">
            Controls
          </p>
          <h3 className="mt-2 font-display text-2xl text-ink">Dial in the output</h3>
        </div>
        <button
          type="button"
          disabled={!hasFiles || processing}
          onClick={onSmartOptimize}
          className="rounded-full border border-accent/30 bg-accent/10 px-4 py-2 text-sm font-semibold text-accent transition hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          Smart optimize
        </button>
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <label className="space-y-2">
          <span className="text-sm font-medium text-stone-700">Action</span>
          <select
            value={form.action}
            onChange={(event) => onChange("action", event.target.value as ProcessingForm["action"])}
            className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none ring-0 transition focus:border-accent"
          >
            <option value="convert_only">Only convert format</option>
            <option value="convert">Convert + compress</option>
            <option value="compress">Compress current format</option>
          </select>
        </label>

        <label className="space-y-2">
          <span className="text-sm font-medium text-stone-700">Target format</span>
          <select
            value={form.format}
            onChange={(event) => onChange("format", event.target.value as ProcessingForm["format"])}
            disabled={form.action === "compress"}
            className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none ring-0 transition focus:border-accent disabled:cursor-not-allowed disabled:bg-stone-100"
          >
            {formats.map((format) => (
              <option key={format} value={format}>
                {format.toUpperCase()}
              </option>
            ))}
          </select>
        </label>

        <div className="md:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-stone-700">
              {form.action === "convert_only" ? "Output quality" : "Compression quality"}
            </span>
            <span className="text-sm font-semibold text-accent">{form.quality}</span>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            value={form.quality}
            onChange={(event) => onChange("quality", Number(event.target.value))}
            disabled={form.action === "convert_only"}
            className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-stone-200 accent-accent disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>

        <div className="md:col-span-2 flex flex-wrap gap-3">
          {usageOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange("usage", option.value)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                form.usage === option.value
                  ? "bg-ink text-white"
                  : "border border-stone-300 bg-white text-stone-700"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-3 rounded-2xl border border-stone-300 bg-white px-4 py-3">
          <input
            type="checkbox"
            checked={form.lossless}
            onChange={(event) => onChange("lossless", event.target.checked)}
            disabled={form.action === "convert_only"}
            className="h-4 w-4 rounded border-stone-300 text-accent focus:ring-accent"
          />
          <span className="text-sm font-medium text-stone-700">Prefer lossless compression</span>
        </label>

        <label className="flex items-center gap-3 rounded-2xl border border-stone-300 bg-white px-4 py-3">
          <input
            type="checkbox"
            checked={form.resizeEnabled}
            onChange={(event) => onChange("resizeEnabled", event.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-accent focus:ring-accent"
          />
          <span className="text-sm font-medium text-stone-700">Resize output</span>
        </label>

        {form.resizeEnabled && (
          <>
            <label className="space-y-2">
              <span className="text-sm font-medium text-stone-700">Width</span>
              <input
                value={form.resizeWidth}
                onChange={(event) => onChange("resizeWidth", event.target.value)}
                inputMode="numeric"
                placeholder="e.g. 1280"
                className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-accent"
              />
            </label>
            <label className="space-y-2">
              <span className="text-sm font-medium text-stone-700">Height</span>
              <input
                value={form.resizeHeight}
                onChange={(event) => onChange("resizeHeight", event.target.value)}
                inputMode="numeric"
                placeholder="e.g. 720"
                className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-accent"
              />
            </label>
          </>
        )}
      </div>

      <button
        type="button"
        disabled={!hasFiles || processing}
        onClick={onSubmit}
        className="mt-6 w-full rounded-2xl bg-accentWarm px-5 py-4 text-sm font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {processing
          ? "Processing images..."
          : form.action === "convert_only"
            ? "Convert selected images"
            : form.action === "compress"
              ? "Compress selected images"
              : "Convert and compress"}
      </button>
    </div>
  );
}
