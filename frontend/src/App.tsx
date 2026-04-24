import {
  ArrowRight,
  BadgeCheck,
  Download,
  Globe,
  ImageIcon,
  Layers3,
  Search,
  Shield,
  Sparkles,
  WandSparkles,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Toaster, toast } from "sonner";

import { ControlPanel } from "./components/ControlPanel";
import { FileQueue } from "./components/FileQueue";
import { RecommendationCard } from "./components/RecommendationCard";
import { ToolSiteNav } from "./components/ToolSiteNav";
import { UploadDropzone } from "./components/UploadDropzone";
import { batchProcessImages, buildAssetUrl, requestSmartRecommendation } from "./lib/api";
import { extractErrorMessage, formatBytes } from "./lib/helpers";
import { WatermarkPage } from "./pages/WatermarkPage";
import type {
  BatchProcessResponse,
  FormatType,
  ProcessingForm,
  ProcessResult,
  QueueFile,
  SmartRecommendation,
} from "./types";

const defaultForm: ProcessingForm = {
  action: "convert",
  format: "webp",
  quality: 80,
  resizeEnabled: false,
  resizeWidth: "",
  resizeHeight: "",
  lossless: false,
  usage: "web",
};

const toolonexCategories = [
  "AI tools",
  "Education",
  "Developer utilities",
  "Finance",
  "Entertainment",
  "Productivity",
];

const valueCards = [
  {
    icon: <Zap className="h-5 w-5" />,
    title: "Fast browser workflow",
    text: "Convert, compress, and download in one flow without leaving the page.",
  },
  {
    icon: <Shield className="h-5 w-5" />,
    title: "Built for practical use",
    text: "Batch-friendly controls, resize options, and smart recommendations for real work.",
  },
  {
    icon: <Globe className="h-5 w-5" />,
    title: "Fits ToolOneX",
    text: "Designed as a branded utility page that can sit naturally inside your main website.",
  },
];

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

export default function App() {
  const [route, setRoute] = useState<"/" | "/watermark">(normalizePath(window.location.pathname));
  const [files, setFiles] = useState<QueueFile[]>([]);
  const [form, setForm] = useState<ProcessingForm>(defaultForm);
  const [processing, setProcessing] = useState(false);
  const [response, setResponse] = useState<BatchProcessResponse | null>(null);
  const [recommendation, setRecommendation] = useState<SmartRecommendation | null>(null);
  const filesRef = useRef<QueueFile[]>([]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    return () => {
      filesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function navigate(path: "/" | "/watermark") {
    if (route === path) {
      return;
    }
    window.history.pushState({}, "", path);
    setRoute(path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (route === "/watermark") {
    return (
      <>
        <Toaster richColors position="top-right" />
        <WatermarkPage onNavigate={navigate} />
      </>
    );
  }

  function handleAddFiles(incoming: FileList | null) {
    if (!incoming?.length) {
      return;
    }

    const nextFiles = Array.from(incoming).filter(
      (file) => file.type.startsWith("image/") || /\.ico$/i.test(file.name),
    );
    if (nextFiles.length !== incoming.length) {
      toast.error("Some files were skipped because they are not supported images.");
    }
    if (nextFiles.length === 0) {
      return;
    }

    setFiles((current) => [...current, ...nextFiles.map(createQueueFile)]);
    toast.success(`${nextFiles.length} image${nextFiles.length > 1 ? "s" : ""} added to the queue.`);
  }

  function updateForm<K extends keyof ProcessingForm>(key: K, value: ProcessingForm[K]) {
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key === "action" && value === "convert_only"
        ? { lossless: false }
        : {}),
    }));
  }

  function toggleFileSelection(id: string) {
    setFiles((current) =>
      current.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item,
      ),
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

  async function handleSmartOptimize() {
    const selectedFiles = files.filter((item) => item.selected);
    if (selectedFiles.length === 0) {
      toast.error("Select at least one image before requesting recommendations.");
      return;
    }

    try {
      const suggestion = await requestSmartRecommendation(
        selectedFiles.map((item) => item.file),
        form.usage,
      );
      setRecommendation(suggestion);
      toast.success("Optimization recommendation ready.");
    } catch (error) {
      toast.error(extractErrorMessage(error));
    }
  }

  async function handleProcess() {
    const selectedFiles = files.filter((item) => item.selected);
    if (selectedFiles.length === 0) {
      toast.error("Select at least one image to process.");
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
      const result = await batchProcessImages(
        selectedFiles.map((item) => item.file),
        form,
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
      setRecommendation(result.smart_recommendation);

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

      toast.success(`Processed ${result.summary.success} of ${result.summary.total} images.`);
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

  function applyRecommendation(format: string, quality: number) {
    setForm((current) => ({
      ...current,
      action: "convert",
      format: format as FormatType,
      quality,
    }));
    toast.success("Suggested settings applied.");
  }

  function resetQueue() {
    clearQueueState();
    toast.success("Queue cleared.");
  }

  function clearQueueState() {
    files.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setFiles([]);
    setResponse(null);
    setRecommendation(null);
  }

  function startNewBatch() {
    clearQueueState();
    setForm(defaultForm);
    toast.success("Ready for new images.");
  }

  const totalOriginalSize = files.reduce((sum, item) => sum + item.file.size, 0);
  const totalOutputSize =
    response?.results.reduce((sum, item) => sum + (item.output_size ?? 0), 0) ?? 0;
  const selectedCount = files.filter((item) => item.selected).length;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Toaster richColors position="top-right" />

      <div className="relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(circle_at_top_left,rgba(124,58,237,0.18),transparent_35%),radial-gradient(circle_at_top_right,rgba(236,72,153,0.14),transparent_28%),linear-gradient(180deg,rgba(255,255,255,0.9),rgba(245,242,255,0.65))]" />
        <div className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="rounded-full border border-line bg-white/80 px-4 py-3 text-xs font-medium text-stone-600 shadow-sm backdrop-blur">
            ToolOneX featured utility page
          </div>

          <ToolSiteNav currentTool="converter" onNavigate={navigate} />

          <header className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="rounded-[2.75rem] border border-line bg-[linear-gradient(145deg,#1a1235_0%,#32185d_60%,#5b21b6_100%)] p-8 text-white shadow-panel sm:p-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-violet-100">
                <Sparkles className="h-4 w-4" />
                ToolOneX Image Utility
              </div>
              <h1 className="mt-6 max-w-3xl font-display text-4xl font-semibold leading-tight sm:text-6xl">
                Add a polished image converter page to your website easily.
              </h1>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-violet-100 sm:text-base">
                This page is designed as a ToolOneX-style frontend experience for image conversion,
                compression, resizing, and batch export. It keeps the tool practical while making
                it feel like part of your main site.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href="#tool-studio"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-violet-900 transition hover:bg-violet-50"
                >
                  Open the tool
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="/watermark"
                  onClick={(event) => {
                    event.preventDefault();
                    navigate("/watermark");
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15"
                >
                  Open watermark page
                  <StampIcon />
                </a>
              </div>

              <div className="mt-8 flex flex-wrap gap-3 text-sm text-violet-100">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2">
                  <BadgeCheck className="h-4 w-4" />
                  Batch upload
                </span>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2">
                  <BadgeCheck className="h-4 w-4" />
                  Smart optimization
                </span>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2">
                  <BadgeCheck className="h-4 w-4" />
                  Multiple formats
                </span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <StatCard
                icon={<Layers3 className="h-5 w-5" />}
                label="Queued files"
                value={String(files.length)}
              />
              <StatCard
                icon={<ImageIcon className="h-5 w-5" />}
                label="Original batch size"
                value={formatBytes(totalOriginalSize)}
              />
              <StatCard
                icon={<WandSparkles className="h-5 w-5" />}
                label="Processed output size"
                value={response ? formatBytes(totalOutputSize) : "—"}
              />
            </div>
          </header>

          <section className="mt-8 grid gap-4 lg:grid-cols-3">
            {valueCards.map((card) => (
              <div
                key={card.title}
                className="rounded-[2rem] border border-line bg-white/90 p-6 shadow-panel backdrop-blur"
              >
                <div className="inline-flex rounded-2xl bg-accentSoft p-3 text-accent">{card.icon}</div>
                <h2 className="mt-4 font-display text-2xl font-semibold text-ink">{card.title}</h2>
                <p className="mt-2 text-sm leading-7 text-stone-600">{card.text}</p>
              </div>
            ))}
          </section>
        </div>
      </div>

      <div id="tool-studio" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-[2.25rem] border border-line bg-white/85 p-6 shadow-panel backdrop-blur sm:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">
                Featured Tool Page
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-4xl">
                Smart Image Converter & Compressor for ToolOneX visitors
              </h2>
              <p className="mt-3 text-sm leading-7 text-stone-600 sm:text-base">
                Give your visitors an immediate, useful tool page with clean controls, branded
                presentation, and a workflow that feels fast on both desktop and mobile.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {toolonexCategories.map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-line bg-accentSoft px-4 py-2 text-sm font-medium text-accent"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-8">
            <UploadDropzone onFilesAdded={handleAddFiles} />
            <FileQueue
              files={files}
              onToggleSelect={toggleFileSelection}
              onRemove={removeFile}
              onSelectAll={selectAllFiles}
              onClearSelection={keepOnlyFirstSelectedState}
            />
          </div>

          <div className="space-y-8">
            <ControlPanel
              form={form}
              onChange={updateForm}
              onSmartOptimize={handleSmartOptimize}
              onSubmit={handleProcess}
              processing={processing}
              hasFiles={selectedCount > 0}
            />
            <RecommendationCard recommendation={recommendation} onApply={applyRecommendation} />
            <div className="rounded-[2rem] border border-stone-200 bg-panel p-6 shadow-panel">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.3em] text-stone-500">
                    Output
                  </p>
                  <h3 className="mt-2 font-display text-2xl text-ink">Batch results</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={startNewBatch}
                    className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
                  >
                    New images
                  </button>
                  <button
                    type="button"
                    onClick={resetQueue}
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

        <section className="mt-10 grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="rounded-[2.25rem] border border-line bg-white/90 p-6 shadow-panel sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">
              Why This Page Works
            </p>
            <h3 className="mt-3 font-display text-3xl font-semibold text-ink">
              A simple ToolOneX-ready frontend instead of a plain utility screen
            </h3>
            <div className="mt-6 space-y-4 text-sm leading-7 text-stone-600">
              <p className="flex items-start gap-3">
                <Search className="mt-1 h-4 w-4 shrink-0 text-accent" />
                The page opens with a homepage-style brand section, so it feels connected to your
                main directory site.
              </p>
              <p className="flex items-start gap-3">
                <Sparkles className="mt-1 h-4 w-4 shrink-0 text-accent" />
                The core converter stays front and center, but the surrounding content gives it a
                more premium, useful, and trustworthy presentation.
              </p>
              <p className="flex items-start gap-3">
                <BadgeCheck className="mt-1 h-4 w-4 shrink-0 text-accent" />
                It is already responsive, so you can use it as a dedicated ToolOneX page with very
                little extra work.
              </p>
            </div>
          </div>

          <div className="rounded-[2.25rem] border border-line bg-[linear-gradient(145deg,#ffffff_0%,#f2ebff_100%)] p-6 shadow-panel sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">
              Page Summary
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <MiniInfoCard title="Brand fit" value="ToolOneX purple theme" />
              <MiniInfoCard title="Use case" value="Dedicated utility page" />
              <MiniInfoCard title="Audience" value="Directory visitors" />
              <MiniInfoCard title="Best flow" value="Upload, process, download" />
            </div>
          </div>
        </section>

        <footer className="mt-10 rounded-[2.5rem] border border-line bg-ink p-8 text-white shadow-panel sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-violet-200">
            ToolOneX Frontend Page
          </p>
          <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h3 className="font-display text-3xl font-semibold sm:text-4xl">
                Your image tool now has a website-style frontend, not just a raw app screen.
              </h3>
              <p className="mt-3 text-sm leading-7 text-violet-100 sm:text-base">
                If you want, the next step can be matching your exact ToolOneX header, footer, logo,
                and navigation links so this drops straight into the live site.
              </p>
            </div>
            <a
              href="https://www.toolonex.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-violet-900 transition hover:bg-violet-50"
            >
              Open ToolOneX
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </footer>
      </div>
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

function MiniInfoCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-[1.6rem] border border-line bg-white/90 p-5">
      <p className="text-sm text-stone-500">{title}</p>
      <p className="mt-2 font-semibold text-ink">{value}</p>
    </div>
  );
}

function normalizePath(pathname: string): "/" | "/watermark" {
  return pathname.startsWith("/watermark") ? "/watermark" : "/";
}

function StampIcon() {
  return <Sparkles className="h-4 w-4" />;
}
