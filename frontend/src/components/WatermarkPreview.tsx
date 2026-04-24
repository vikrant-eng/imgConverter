import { useEffect, useRef } from "react";

import type { WatermarkForm } from "../types";

interface WatermarkPreviewProps {
  file: File | null;
  watermarkFile: File | null;
  form: WatermarkForm;
}

export function WatermarkPreview({ file, watermarkFile, form }: WatermarkPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvasElement = canvasRef.current;
    if (!canvasElement) {
      return;
    }
    const contextRef = canvasElement.getContext("2d");
    if (!contextRef) {
      return;
    }
    const canvas = canvasElement;
    const context = contextRef;

    if (!file) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let revokedBaseUrl = "";
    let revokedWatermarkUrl = "";
    let cancelled = false;

    async function drawPreview() {
      const baseFile = file;
      if (!baseFile) {
        return;
      }
      const baseUrl = URL.createObjectURL(baseFile);
      revokedBaseUrl = baseUrl;
      const baseImage = await loadImage(baseUrl);
      if (cancelled) {
        return;
      }

      const maxWidth = 780;
      const maxHeight = 520;
      const scale = Math.min(maxWidth / baseImage.width, maxHeight / baseImage.height, 1);
      canvas.width = Math.max(1, Math.round(baseImage.width * scale));
      canvas.height = Math.max(1, Math.round(baseImage.height * scale));

      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(baseImage, 0, 0, canvas.width, canvas.height);

      if (form.watermarkType === "text") {
        drawTextPreview(context, canvas, form);
        return;
      }

      if (!watermarkFile) {
        return;
      }

      const watermarkUrl = URL.createObjectURL(watermarkFile);
      revokedWatermarkUrl = watermarkUrl;
      const logo = await loadImage(watermarkUrl);
      if (cancelled) {
        return;
      }
      drawImagePreview(context, canvas, logo, form);
    }

    void drawPreview();

    return () => {
      cancelled = true;
      if (revokedBaseUrl) {
        URL.revokeObjectURL(revokedBaseUrl);
      }
      if (revokedWatermarkUrl) {
        URL.revokeObjectURL(revokedWatermarkUrl);
      }
    };
  }, [file, watermarkFile, form]);

  return (
    <div className="rounded-[2rem] border border-stone-200 bg-panel p-6 shadow-panel">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-stone-500">
          Live Preview
        </p>
        <h3 className="mt-2 font-display text-2xl text-ink">See the watermark before export</h3>
      </div>
      <div className="mt-5 overflow-hidden rounded-[1.75rem] border border-line bg-[linear-gradient(135deg,#faf7ff_0%,#f2ebff_100%)] p-4">
        {file ? (
          <canvas ref={canvasRef} className="mx-auto max-h-[520px] w-full rounded-2xl object-contain" />
        ) : (
          <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-dashed border-line text-sm text-stone-500">
            Upload an image to start the live preview.
          </div>
        )}
      </div>
    </div>
  );
}

function drawTextPreview(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  form: WatermarkForm,
) {
  if (!form.text.trim()) {
    return;
  }
  const fontSize = Math.max(12, Math.round((form.fontSize / 36) * Math.max(18, canvas.width / 18)));
  const padding = Math.max(6, Math.round(fontSize / 3));
  const stamp = document.createElement("canvas");
  const stampContext = stamp.getContext("2d");
  if (!stampContext) {
    return;
  }
  stampContext.font = `700 ${fontSize}px Inter, sans-serif`;
  const metrics = stampContext.measureText(form.text);
  const textWidth = Math.ceil(metrics.width);
  const textHeight = Math.ceil(fontSize * 1.2);
  stamp.width = textWidth + padding * 2;
  stamp.height = textHeight + padding * 2;
  const paintContext = stamp.getContext("2d");
  if (!paintContext) {
    return;
  }
  paintContext.font = `700 ${fontSize}px Inter, sans-serif`;
  paintContext.textBaseline = "top";
  paintContext.globalAlpha = form.opacity / 100;
  paintContext.strokeStyle = "rgba(0,0,0,0.45)";
  paintContext.lineWidth = Math.max(1, fontSize / 16);
  paintContext.fillStyle = form.color;
  paintContext.strokeText(form.text, padding, padding);
  paintContext.fillText(form.text, padding, padding);
  drawPatternedStamp(context, canvas, stamp, form);
}

function drawImagePreview(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  logo: HTMLImageElement,
  form: WatermarkForm,
) {
  const targetWidth = Math.max(24, Math.round(canvas.width * (form.scalePercent / 100)));
  const ratio = targetWidth / logo.width;
  const width = targetWidth;
  const height = Math.max(1, Math.round(logo.height * ratio));
  const stamp = document.createElement("canvas");
  stamp.width = width;
  stamp.height = height;
  const stampContext = stamp.getContext("2d");
  if (!stampContext) {
    return;
  }
  stampContext.globalAlpha = form.opacity / 100;
  stampContext.drawImage(logo, 0, 0, width, height);
  drawPatternedStamp(context, canvas, stamp, form);
}

function drawPatternedStamp(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  stamp: HTMLCanvasElement,
  form: WatermarkForm,
) {
  const margin = Math.round((form.margin / 24) * 20);
  const template = form.patternTemplate;

  if (template === "single") {
    const { x, y } = calculatePosition(canvas.width, canvas.height, stamp.width, stamp.height, form.position, margin);
    drawRotatedStamp(context, stamp, x, y, form.rotation);
    return;
  }

  if (template === "corners") {
    ["top-left", "top-right", "bottom-left", "bottom-right"].forEach((position) => {
      const { x, y } = calculatePosition(
        canvas.width,
        canvas.height,
        stamp.width,
        stamp.height,
        position as WatermarkForm["position"],
        margin,
      );
      drawRotatedStamp(context, stamp, x, y, form.rotation);
    });
    return;
  }

  if (template === "center-band") {
    const stepX = Math.max(stamp.width + margin * 2, stamp.width + 24);
    const y = Math.max(0, (canvas.height - stamp.height) / 2);
    for (let x = -stamp.width / 2; x < canvas.width + stamp.width; x += stepX) {
      drawRotatedStamp(context, stamp, x, y, form.rotation);
    }
    return;
  }

  if (template === "tiled") {
    const stepX = Math.max(stamp.width + margin * 2, stamp.width + 24);
    const stepY = Math.max(stamp.height + margin * 2, stamp.height + 24);
    for (let y = margin; y < canvas.height + stamp.height; y += stepY) {
      for (let x = margin; x < canvas.width + stamp.width; x += stepX) {
        drawRotatedStamp(context, stamp, x, y, form.rotation);
      }
    }
    return;
  }

  const stepX = Math.max(stamp.width + margin * 3, stamp.width + 48);
  const stepY = Math.max(stamp.height + margin * 3, stamp.height + 48);
  let row = 0;
  for (let y = -stamp.height; y < canvas.height + stamp.height; y += stepY) {
    const offset = row % 2 === 0 ? 0 : stepX / 2;
    for (let x = -stamp.width + offset; x < canvas.width + stamp.width; x += stepX) {
      drawRotatedStamp(context, stamp, x, y, form.rotation);
    }
    row += 1;
  }
}

function drawRotatedStamp(
  context: CanvasRenderingContext2D,
  stamp: HTMLCanvasElement,
  x: number,
  y: number,
  rotation: number,
) {
  context.save();
  context.translate(x + stamp.width / 2, y + stamp.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(stamp, -stamp.width / 2, -stamp.height / 2);
  context.restore();
}

function calculatePosition(
  baseWidth: number,
  baseHeight: number,
  itemWidth: number,
  itemHeight: number,
  position: WatermarkForm["position"],
  margin: number,
) {
  const [verticalPart, horizontalPart] = position === "center" ? ["center", "center"] : position.split("-");
  const x =
    horizontalPart === "left"
      ? margin
      : horizontalPart === "center"
        ? (baseWidth - itemWidth) / 2
        : baseWidth - itemWidth - margin;
  const y =
    verticalPart === "top"
      ? margin
      : verticalPart === "center"
        ? (baseHeight - itemHeight) / 2
        : baseHeight - itemHeight - margin;
  return { x, y };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Unable to load preview image."));
    image.src = src;
  });
}
