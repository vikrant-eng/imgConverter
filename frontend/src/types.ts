export type UsageType = "web" | "print" | "social";
export type ActionType = "convert" | "convert_only" | "compress";
export type FormatType = "png" | "jpg" | "jpeg" | "webp" | "bmp" | "tiff" | "gif" | "ico";
export type WatermarkType = "text" | "image";
export type WatermarkPatternTemplate = "single" | "tiled" | "diagonal" | "corners" | "center-band";
export type WatermarkPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface SmartRecommendation {
  enabled: boolean;
  recommended_format: string | null;
  recommended_quality: number | null;
  usage: string | null;
  rationale: string[];
  source: string;
}

export interface ProcessResult {
  source_name: string;
  output_name: string | null;
  status: "completed" | "failed";
  message: string;
  format: string | null;
  width: number | null;
  height: number | null;
  original_size: number | null;
  output_size: number | null;
  reduction_percent: number | null;
  download_url: string | null;
}

export interface BatchProcessResponse {
  job_id: string;
  mode: ActionType | "watermark";
  results: ProcessResult[];
  summary: {
    total: number;
    success: number;
    failed: number;
  };
  smart_recommendation: SmartRecommendation | null;
  zip_download_url: string | null;
}

export interface QueueFile {
  id: string;
  file: File;
  previewUrl: string;
  selected: boolean;
  status: "queued" | "uploading" | "completed" | "failed";
  progress: number;
  result?: ProcessResult;
}

export interface ProcessingForm {
  action: ActionType;
  format: FormatType;
  quality: number;
  resizeEnabled: boolean;
  resizeWidth: string;
  resizeHeight: string;
  lossless: boolean;
  usage: UsageType;
}

export interface WatermarkForm {
  watermarkType: WatermarkType;
  text: string;
  position: WatermarkPosition;
  patternTemplate: WatermarkPatternTemplate;
  opacity: number;
  fontSize: number;
  color: string;
  margin: number;
  rotation: number;
  scalePercent: number;
  outputFormat: FormatType | "";
}
