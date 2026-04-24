import axios from "axios";

import type {
  BatchProcessResponse,
  ProcessingForm,
  SmartRecommendation,
  WatermarkForm,
} from "../types";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
});

export async function requestSmartRecommendation(
  files: File[],
  usage: ProcessingForm["usage"],
): Promise<SmartRecommendation> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  formData.append("usage", usage);

  const response = await apiClient.post<SmartRecommendation>("/smart-recommendation", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

export async function batchProcessImages(
  files: File[],
  form: ProcessingForm,
  onUploadProgress?: (progress: number) => void,
): Promise<BatchProcessResponse> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  formData.append("action", form.action);
  if (form.action !== "compress") {
    formData.append("target_format", form.format);
  }
  formData.append("quality", String(form.quality));
  formData.append("resize_enabled", String(form.resizeEnabled));
  if (form.resizeWidth) {
    formData.append("resize_width", form.resizeWidth);
  }
  if (form.resizeHeight) {
    formData.append("resize_height", form.resizeHeight);
  }
  formData.append("lossless", String(form.lossless));
  formData.append("usage", form.usage);

  const response = await apiClient.post<BatchProcessResponse>("/batch-process", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (!event.total) {
        return;
      }
      const progress = Math.round((event.loaded / event.total) * 100);
      onUploadProgress?.(progress);
    },
  });
  return response.data;
}

export async function applyWatermark(
  files: File[],
  form: WatermarkForm,
  watermarkFile?: File | null,
  onUploadProgress?: (progress: number) => void,
): Promise<BatchProcessResponse> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  formData.append("watermark_type", form.watermarkType);
  formData.append("text", form.text);
  formData.append("position", form.position);
  formData.append("pattern_template", form.patternTemplate);
  formData.append("opacity", String(form.opacity));
  formData.append("font_size", String(form.fontSize));
  formData.append("color", form.color);
  formData.append("margin", String(form.margin));
  formData.append("rotation", String(form.rotation));
  formData.append("scale_percent", String(form.scalePercent));
  if (form.outputFormat) {
    formData.append("output_format", form.outputFormat);
  }
  if (watermarkFile) {
    formData.append("watermark_file", watermarkFile);
  }

  const response = await apiClient.post<BatchProcessResponse>("/watermark", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (!event.total) {
        return;
      }
      const progress = Math.round((event.loaded / event.total) * 100);
      onUploadProgress?.(progress);
    },
  });
  return response.data;
}

export function buildAssetUrl(path: string): string {
  if (path.startsWith("http")) {
    return path;
  }
  return `${apiBaseUrl}${path}`;
}
