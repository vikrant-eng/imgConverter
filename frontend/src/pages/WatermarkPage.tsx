import {
  ArrowRight,
  BadgeCheck,
  Download,
  ImageIcon,
  Sparkles,
  Stamp,
  Type,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { FileQueue } from "../components/FileQueue";
import { ToolSiteNav } from "../components/ToolSiteNav";
import { UploadDropzone } from "../components/UploadDropzone";
import { WatermarkPreview } from "../components/WatermarkPreview";
import { applyWatermark, buildAssetUrl } from "../lib/api";
import { extractErrorMessage, formatBytes } from "../lib/helpers";
import type { BatchProcessResponse, ProcessResult, QueueFile, WatermarkForm } from "../types";

interface WatermarkPageProps {
  onNavigate: (path: "/" | "/watermark") => void;
}

const defaultWatermarkForm: WatermarkForm = {
  watermarkType: "text",
  text: "ToolOneX",
  position: "bottom-right",
  patternTemplate: "single",
  opacity: 35,
  fontSize: 36,
  color: "#ffffff",
  margin: 24,
  rotation: 0,
  scalePercent: 22,
  outputFormat: "",
};

function createQueueFile(file: File): QueueFile {
  return {
    id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
    file,
    previewUrl: URL.createObjectURL(file),
    selected: true,
    status: "queued",
    progress: 0,
  };
}

export function WatermarkPage({ onNavigate }: WatermarkPageProps) {
  const [files, setFiles] = useState<QueueFile[]>([]);
  const [form, setForm] = useState<WatermarkForm>(defaultWatermarkForm);
  const [watermarkAsset, setWatermarkAsset] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [response, setResponse] = useState<BatchProcessResponse | null>(null);
  const filesRef = useRef<QueueFile[]>([]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    return () => {
      filesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  function handleAddFiles(incoming: FileList | null) {
    if (!incoming?.length) {
      return;
    }
    const nextFiles = Array.from(incoming).filter(
      (file) => file.type.startsWith("image/") || /\.ico$/i.test(file.name),
    );
    if (nextFiles.length === 0) {
      toast.error("Please upload supported image files.");
      return;
    }
    setFiles((current) => [...current, ...nextFiles.map(createQueueFile)]);
    toast.success(`${nextFiles.length} image${nextFiles.length > 1 ? "s" : ""} added for watermarking.`);
  }

  function handleWatermarkAsset(filesList: FileList | null) {
    const nextFile = filesList?.[0] ?? null;
    if (!nextFile) {
      return;
    }
    setWatermarkAsset(nextFile);
    setForm((current) => ({ ...current, watermarkType: "image" }));
    toast.success("Watermark logo uploaded.");
  }

  function updateForm<K extends keyof WatermarkForm>(key: K, value: WatermarkForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleFileSelection(id: string) {
    setFiles((current) =>
      current.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item)),
    );
  }

  function selectAllFiles() {
    setFiles((current) => current.map((item) => ({ ...item, selected: true })));
  }

  function keepOnlyFirstSelectedState() {
    let firstSeen = false;
    setFiles((current) =>
      current.map((item) => {
        if (item.selected && !firstSeen) {
          firstSeen = true;
          return item;
        }
        return { ...item, selected: false };
      }),
    );
  }

  function removeFile(id: string) {
    setFiles((current) => {
      const fileToRemove = current.find((item) => item.id === id);
      if (fileToRemove) {
        URL.revokeObjectURL(fileToRemove.previewUrl);
      }
      return current.filter((item) => item.id !== id);
    });
  }

  async function handleApplyWatermark() {
    const selectedFiles = files.filter((item) => item.selected);
    if (selectedFiles.length === 0) {
      toast.error("Select at least one image to watermark.");
      return;
    }
    if (form.watermarkType === "text" && !form.text.trim()) {
      toast.error("Enter watermark text first.");
      return;
    }
    if (form.watermarkType === "image" && !watermarkAsset) {
      toast.error("Upload a watermark logo first.");
      return;
    }

    setProcessing(true);
    setResponse(null);
    setFiles((current) =>
      current.map((item) => ({
        ...item,
        status: item.selected ? "uploading" : item.status,
        progress: item.selected ? 10 : item.progress,
        result: item.selected ? undefined : item.result,
      })),
    );

    try {
      const result = await applyWatermark(
        selectedFiles.map((item) => item.file),
        form,
        watermarkAsset,
        (progress) => {
          const scaledProgress = Math.max(15, Math.min(progress, 90));
          setFiles((current) =>
            current.map((item) => ({
              ...item,
              status: item.selected ? "uploading" : item.status,
              progress: item.selected ? scaledProgress : item.progress,
            })),
          );
        },
      );

      setResponse(result);
      setFiles((current) =>
        current.map((item) => {
          const selectedIndex = selectedFiles.findIndex((selected) => selected.id === item.id);
          const fileResult = selectedIndex >= 0 ? result.results[selectedIndex] : item.result;
          return {
            ...item,
            status: selectedIndex >= 0 ? (fileResult?.status ?? "failed") : item.status,
            progress: selectedIndex >= 0 ? 100 : item.progress,
            result: fileResult,
          };
        }),
      );
      toast.success(`Watermark applied to ${result.summary.success} image${result.summary.success === 1 ? "" : "s"}.`);
    } catch (error) {
      const message = extractErrorMessage(error);
      setFiles((current) =>
        current.map((item) => ({
          ...item,
          status: item.selected ? "failed" : item.status,
          progress: item.selected ? 100 : item.progress,
          result: item.selected
            ? ({
                source_name: item.file.name,
                output_name: null,
                status: "failed",
                message,
                format: null,
                width: null,
                height: null,
                original_size: null,
                output_size: null,
                reduction_percent: null,
                download_url: null,
              } satisfies ProcessResult)
            : item.result,
        })),
      );
      toast.error(message);
    } finally {
      setProcessing(false);
    }
  }

  function clearQueueState() {
    files.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setFiles([]);
    setResponse(null);
  }

  function resetAll() {
    clearQueueState();
    setWatermarkAsset(null);
    setForm(defaultWatermarkForm);
    toast.success("Watermark page reset.");
  }

  const selectedCount = files.filter((item) => item.selected).length;
  const previewFile = files.find((item) => item.selected)?.file ?? files[0]?.file ?? null;
  const totalOriginalSize = files.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(circle_at_top_left,rgba(124,58,237,0.18),transparent_35%),radial-gradient(circle_at_top_right,rgba(236,72,153,0.14),transparent_28%),linear-gradient(180deg,rgba(255,255,255,0.9),rgba(245,242,255,0.65))]" />
        <div className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="rounded-full border border-line bg-white/80 px-4 py-3 text-xs font-medium text-stone-600 shadow-sm backdrop-blur">
            ToolOneX featured utility page
          </div>
          <ToolSiteNav currentTool="watermark" onNavigate={onNavigate} />

          <header className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="rounded-[2.75rem] border border-line bg-[linear-gradient(145deg,#170f34_0%,#4c1d95_58%,#db2777_100%)] p-8 text-white shadow-panel sm:p-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-violet-100">
                <Stamp className="h-4 w-4" />
                Watermark Studio
              </div>
              <h1 className="mt-6 max-w-3xl font-display text-4xl font-semibold leading-tight sm:text-6xl">
                Add text or logo watermarks with live preview.
              </h1>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-violet-100 sm:text-base">
                Upload one image or a full batch, preview the watermark live, fine-tune placement,
                and export ready-to-use branded assets.
              </p>
              <div className="mt-8 flex flex-wrap gap-3 text-sm text-violet-100">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2">
                  <BadgeCheck className="h-4 w-4" />
                  Text watermark
                </span>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2">
                  <BadgeCheck className="h-4 w-4" />
                  Logo watermark
                </span>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2">
                  <BadgeCheck className="h-4 w-4" />
                  Live canvas preview
                </span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <StatCard icon={<ImageIcon className="h-5 w-5" />} label="Queued images" value={String(files.length)} />
              <StatCard icon={<Upload className="h-5 w-5" />} label="Selected images" value={String(selectedCount)} />
              <StatCard icon={<Sparkles className="h-5 w-5" />} label="Original batch size" value={formatBytes(totalOriginalSize)} />
            </div>
          </header>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-[2.25rem] border border-line bg-white/85 p-6 shadow-panel backdrop-blur sm:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">Watermark Tool Page</p>
              <h2 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-4xl">
                Branded watermark workflow for ToolOneX visitors
              </h2>
              <p className="mt-3 text-sm leading-7 text-stone-600 sm:text-base">
                Use text or logo marks, adjust opacity and rotation, and review the result before processing the batch.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-5 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              Back to converter
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-8">
            <UploadDropzone
              onFilesAdded={handleAddFiles}
              title="Upload images for watermarking"
              description="Choose one image or a full batch. You can preview the watermark on the selected file before processing."
            />
            <WatermarkPreview file={previewFile} watermarkFile={watermarkAsset} form={form} />
            <FileQueue
              files={files}
              onToggleSelect={toggleFileSelection}
              onRemove={removeFile}
              onSelectAll={selectAllFiles}
              onClearSelection={keepOnlyFirstSelectedState}
            />
          </div>

          <div className="space-y-8">
            <div className="rounded-[2rem] border border-stone-200 bg-panel p-6 shadow-panel">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.3em] text-stone-500">Controls</p>
                  <h3 className="mt-2 font-display text-2xl text-ink">Configure the watermark</h3>
                </div>
              </div>

              <div className="mt-6 grid gap-5 md:grid-cols-2">
                <div className="md:col-span-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => updateForm("watermarkType", "text")}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                      form.watermarkType === "text" ? "bg-ink text-white" : "border border-stone-300 bg-white text-stone-700"
                    }`}
                  >
                    <Type className="h-4 w-4" />
                    Text watermark
                  </button>
                  <button
                    type="button"
                    onClick={() => updateForm("watermarkType", "image")}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                      form.watermarkType === "image" ? "bg-ink text-white" : "border border-stone-300 bg-white text-stone-700"
                    }`}
                  >
                    <Stamp className="h-4 w-4" />
                    Logo watermark
                  </button>
                </div>

                {form.watermarkType === "text" ? (
                  <label className="space-y-2 md:col-span-2">
                    <span className="text-sm font-medium text-stone-700">Watermark text</span>
                    <input
                      value={form.text}
                      onChange={(event) => updateForm("text", event.target.value)}
                      placeholder="ToolOneX"
                      className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-accent"
                    />
                  </label>
                ) : (
                  <div className="md:col-span-2 space-y-3">
                    <UploadDropzone
                      onFilesAdded={handleWatermarkAsset}
                      multiple={false}
                      title="Upload watermark logo"
                      description="Use a transparent PNG or another supported image as the watermark."
                      buttonLabel="Choose logo"
                      acceptedLabel={watermarkAsset ? watermarkAsset.name : "Single watermark asset"}
                    />
                    {watermarkAsset && (
                      <button
                        type="button"
                        onClick={() => setWatermarkAsset(null)}
                        className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
                      >
                        Remove logo
                      </button>
                    )}
                  </div>
                )}

                <label className="space-y-2">
                  <span className="text-sm font-medium text-stone-700">Position</span>
                  <select
                    value={form.position}
                    onChange={(event) => updateForm("position", event.target.value as WatermarkForm["position"])}
                    className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-accent"
                  >
                    {[
                      "top-left",
                      "top-center",
                      "top-right",
                      "center-left",
                      "center",
                      "center-right",
                      "bottom-left",
                      "bottom-center",
                      "bottom-right",
                    ].map((position) => (
                      <option key={position} value={position}>
                        {position}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-medium text-stone-700">Pattern template</span>
                  <select
                    value={form.patternTemplate}
                    onChange={(event) =>
                      updateForm("patternTemplate", event.target.value as WatermarkForm["patternTemplate"])
                    }
                    className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-accent"
                  >
                    <option value="single">Single watermark</option>
                    <option value="tiled">Tiled pattern</option>
                    <option value="diagonal">Diagonal pattern</option>
                    <option value="corners">Corner set</option>
                    <option value="center-band">Center band</option>
                  </select>
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-medium text-stone-700">Output format</span>
                  <select
                    value={form.outputFormat}
                    onChange={(event) => updateForm("outputFormat", event.target.value as WatermarkForm["outputFormat"])}
                    className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-accent"
                  >
                    <option value="">Keep original format</option>
                    <option value="png">PNG</option>
                    <option value="jpg">JPG</option>
                    <option value="webp">WEBP</option>
                    <option value="bmp">BMP</option>
                    <option value="tiff">TIFF</option>
                    <option value="gif">GIF</option>
                    <option value="ico">ICO</option>
                  </select>
                </label>

                <RangeField label="Opacity" value={form.opacity} min={0} max={100} onChange={(value) => updateForm("opacity", value)} />
                <RangeField
                  label={form.watermarkType === "text" ? "Font size" : "Logo scale"}
                  value={form.watermarkType === "text" ? form.fontSize : form.scalePercent}
                  min={form.watermarkType === "text" ? 12 : 5}
                  max={form.watermarkType === "text" ? 120 : 60}
                  onChange={(value) =>
                    form.watermarkType === "text"
                      ? updateForm("fontSize", value)
                      : updateForm("scalePercent", value)
                  }
                />
                <RangeField label="Margin" value={form.margin} min={0} max={120} onChange={(value) => updateForm("margin", value)} />
                <RangeField label="Rotation" value={form.rotation} min={-180} max={180} onChange={(value) => updateForm("rotation", value)} />

                <label className="space-y-2">
                  <span className="text-sm font-medium text-stone-700">Watermark color</span>
                  <input
                    type="color"
                    value={form.color}
                    onChange={(event) => updateForm("color", event.target.value)}
                    className="h-12 w-full rounded-2xl border border-stone-300 bg-white p-2"
                    disabled={form.watermarkType === "image"}
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={handleApplyWatermark}
                disabled={processing || selectedCount === 0}
                className="mt-6 w-full rounded-2xl bg-accentWarm px-5 py-4 text-sm font-semibold text-white transition hover:bg-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {processing ? "Applying watermark..." : "Apply watermark to selected images"}
              </button>
            </div>

            <div className="rounded-[2rem] border border-stone-200 bg-panel p-6 shadow-panel">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.3em] text-stone-500">Output</p>
                  <h3 className="mt-2 font-display text-2xl text-ink">Watermark batch results</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={resetAll}
                    className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <div className="mt-5 space-y-3 text-sm text-stone-600">
                <p>Selected: {selectedCount}</p>
                <p>Total processed: {response?.summary.total ?? 0}</p>
                <p>Successful: {response?.summary.success ?? 0}</p>
                <p>Failed: {response?.summary.failed ?? 0}</p>
              </div>
              {response?.zip_download_url && (
                <a
                  href={buildAssetUrl(response.zip_download_url)}
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
                >
                  <Download className="h-4 w-4" />
                  Download all
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-stone-700">{label}</span>
        <span className="text-sm font-semibold text-accent">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-stone-200 accent-accent"
      />
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-[2rem] border border-line bg-white/92 p-5 shadow-panel backdrop-blur">
      <div className="flex items-center gap-3 text-accent">{icon}</div>
      <p className="mt-4 text-sm text-stone-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-ink">{value}</p>
    </div>
  );
}
