from __future__ import annotations

import io
import json
import re
import uuid
from dataclasses import dataclass
from pathlib import Path

from fastapi import HTTPException
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageSequence, UnidentifiedImageError

from backend.core.config import settings
from backend.models.schemas import ProcessSummary, ProcessedFileResponse
from backend.services.image_service import SUPPORTED_FORMATS, StoredImage

POSITION_MAP = {
    "top-left",
    "top-center",
    "top-right",
    "center-left",
    "center",
    "center-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
}

PATTERN_TEMPLATES = {
    "single",
    "tiled",
    "diagonal",
    "corners",
    "center-band",
}


@dataclass(slots=True)
class WatermarkOptions:
    watermark_type: str
    text: str | None
    position: str
    pattern_template: str
    opacity: int
    font_size: int
    color: str
    margin: int
    rotation: float
    scale_percent: int
    output_format: str | None


class WatermarkService:
    def validate_options(self, options: WatermarkOptions, watermark_bytes: bytes | None) -> WatermarkOptions:
        watermark_type = options.watermark_type.lower().strip()
        if watermark_type not in {"text", "image"}:
            raise HTTPException(status_code=400, detail="watermark_type must be 'text' or 'image'.")
        if watermark_type == "text" and not (options.text or "").strip():
            raise HTTPException(status_code=400, detail="Watermark text is required for text watermark mode.")
        if watermark_type == "image" and not watermark_bytes:
            raise HTTPException(status_code=400, detail="Upload a watermark image for image watermark mode.")
        if options.position not in POSITION_MAP:
            raise HTTPException(status_code=400, detail="Unsupported watermark position.")
        if options.pattern_template not in PATTERN_TEMPLATES:
            raise HTTPException(status_code=400, detail="Unsupported watermark pattern template.")
        if not 0 <= options.opacity <= 100:
            raise HTTPException(status_code=400, detail="Opacity must be between 0 and 100.")
        if options.font_size <= 0:
            raise HTTPException(status_code=400, detail="Font size must be greater than zero.")
        if options.margin < 0:
            raise HTTPException(status_code=400, detail="Margin cannot be negative.")
        if not 1 <= options.scale_percent <= 100:
            raise HTTPException(status_code=400, detail="Scale percent must be between 1 and 100.")
        if not re.fullmatch(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})", options.color):
            raise HTTPException(status_code=400, detail="Color must be a valid hex value like #ffffff.")
        if options.output_format and options.output_format.lower() not in SUPPORTED_FORMATS:
            raise HTTPException(status_code=400, detail="Unsupported output format for watermarking.")
        return WatermarkOptions(
            watermark_type=watermark_type,
            text=(options.text or "").strip() or None,
            position=options.position,
            pattern_template=options.pattern_template,
            opacity=options.opacity,
            font_size=options.font_size,
            color=options.color,
            margin=options.margin,
            rotation=options.rotation,
            scale_percent=options.scale_percent,
            output_format=options.output_format.lower() if options.output_format else None,
        )

    def process_images(
        self,
        images: list[StoredImage],
        options: WatermarkOptions,
        watermark_bytes: bytes | None,
    ) -> tuple[str, list[ProcessedFileResponse], ProcessSummary]:
        validated = self.validate_options(options, watermark_bytes)
        watermark_asset = self._load_watermark_asset(watermark_bytes) if watermark_bytes else None
        job_id = uuid.uuid4().hex
        results: list[ProcessedFileResponse] = []

        for image in images:
            try:
                results.append(
                    self._process_single_image(
                        image=image,
                        options=validated,
                        watermark_asset=watermark_asset,
                    )
                )
            except Exception as exc:
                results.append(
                    ProcessedFileResponse(
                        source_name=image.original_name,
                        status="failed",
                        message=str(exc),
                    )
                )

        self._write_job_manifest(job_id, results)
        summary = ProcessSummary(
            total=len(results),
            success=sum(1 for item in results if item.status == "completed"),
            failed=sum(1 for item in results if item.status != "completed"),
        )
        return job_id, results, summary

    def _process_single_image(
        self,
        image: StoredImage,
        options: WatermarkOptions,
        watermark_asset: Image.Image | None,
    ) -> ProcessedFileResponse:
        target_format = options.output_format or image.format.lower().replace("jpeg", "jpg")
        if target_format == "jpeg":
            target_format = "jpg"
        pillow_format = SUPPORTED_FORMATS[target_format]

        output_name = f"{uuid.uuid4().hex}_{Path(image.original_name).stem}.{target_format}"
        output_path = settings.output_dir / output_name

        with Image.open(image.path) as source_image:
            is_animated = bool(getattr(source_image, "is_animated", False))
            duration = source_image.info.get("duration", 100)
            loop = source_image.info.get("loop", 0)

            if is_animated and pillow_format in {"GIF", "WEBP"}:
                frames = []
                for frame in ImageSequence.Iterator(source_image):
                    prepared = self._apply_watermark(
                        ImageOps.exif_transpose(frame).convert("RGBA"),
                        options,
                        watermark_asset,
                    )
                    frames.append(self._prepare_for_output(prepared, pillow_format))
                first_frame, *remaining_frames = frames
                first_frame.save(
                    output_path,
                    format=pillow_format,
                    save_all=True,
                    append_images=remaining_frames,
                    duration=duration,
                    loop=loop,
                    **self._save_kwargs(pillow_format),
                )
                width, height = first_frame.size
            else:
                frame = next(ImageSequence.Iterator(source_image)) if is_animated else source_image
                prepared = self._apply_watermark(
                    ImageOps.exif_transpose(frame).convert("RGBA"),
                    options,
                    watermark_asset,
                )
                output_frame = self._prepare_for_output(prepared, pillow_format)
                output_frame.save(output_path, format=pillow_format, **self._save_kwargs(pillow_format))
                width, height = output_frame.size

        output_size = output_path.stat().st_size
        reduction_percent = round(((image.size_bytes - output_size) / image.size_bytes) * 100, 2) if image.size_bytes else 0.0
        return ProcessedFileResponse(
            source_name=image.original_name,
            output_name=output_name,
            status="completed",
            message="Watermark applied successfully.",
            format=target_format,
            width=width,
            height=height,
            original_size=image.size_bytes,
            output_size=output_size,
            reduction_percent=reduction_percent,
            download_url=f"/download/{output_name}",
        )

    def _load_watermark_asset(self, watermark_bytes: bytes) -> Image.Image:
        try:
            return Image.open(io.BytesIO(watermark_bytes)).convert("RGBA")
        except UnidentifiedImageError as exc:
            raise HTTPException(status_code=400, detail="Uploaded watermark asset is not a valid image.") from exc

    def _apply_watermark(
        self,
        image: Image.Image,
        options: WatermarkOptions,
        watermark_asset: Image.Image | None,
    ) -> Image.Image:
        base = image.copy().convert("RGBA")
        overlay = Image.new("RGBA", base.size, (255, 255, 255, 0))

        if options.watermark_type == "text":
            stamp = self._build_text_stamp(options)
        else:
            assert watermark_asset is not None
            stamp = self._build_image_stamp(base.size, options, watermark_asset)

        self._apply_pattern(overlay, base.size, stamp, options)

        return Image.alpha_composite(base, overlay)

    def _build_text_stamp(self, options: WatermarkOptions) -> Image.Image:
        text = options.text or ""
        font = self._load_font(options.font_size)
        measure_layer = Image.new("RGBA", (2, 2), (255, 255, 255, 0))
        draw = ImageDraw.Draw(measure_layer)
        bbox = draw.textbbox((0, 0), text, font=font, stroke_width=max(1, options.font_size // 18))
        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]
        padding = max(6, options.font_size // 3)
        stamp = Image.new(
            "RGBA",
            (text_width + padding * 2, text_height + padding * 2),
            (255, 255, 255, 0),
        )
        layer_draw = ImageDraw.Draw(stamp)

        alpha = round(255 * (options.opacity / 100))
        fill = self._hex_to_rgba(options.color, alpha)
        stroke_fill = (0, 0, 0, max(60, min(190, alpha)))
        layer_draw.text(
            (padding, padding),
            text,
            font=font,
            fill=fill,
            stroke_width=max(1, options.font_size // 18),
            stroke_fill=stroke_fill,
        )

        if options.rotation:
            return stamp.rotate(options.rotation, expand=True, resample=Image.Resampling.BICUBIC)
        return stamp

    def _build_image_stamp(
        self,
        base_size: tuple[int, int],
        options: WatermarkOptions,
        watermark_asset: Image.Image,
    ) -> Image.Image:
        max_width = max(1, round(base_size[0] * (options.scale_percent / 100)))
        asset = watermark_asset.copy()
        width_ratio = max_width / asset.width
        target_size = (
            max(1, round(asset.width * width_ratio)),
            max(1, round(asset.height * width_ratio)),
        )
        asset = asset.resize(target_size, Image.Resampling.LANCZOS)

        alpha_channel = asset.getchannel("A")
        alpha_channel = alpha_channel.point(lambda value: round(value * (options.opacity / 100)))
        asset.putalpha(alpha_channel)

        if options.rotation:
            return asset.rotate(options.rotation, expand=True, resample=Image.Resampling.BICUBIC)
        return asset

    def _apply_pattern(
        self,
        overlay: Image.Image,
        base_size: tuple[int, int],
        stamp: Image.Image,
        options: WatermarkOptions,
    ) -> None:
        template = options.pattern_template
        if template == "single":
            x, y = self._calculate_position(base_size, stamp.size, options.position, options.margin)
            self._paste_stamp(overlay, stamp, x, y)
            return

        if template == "corners":
            corner_positions = [
                self._calculate_position(base_size, stamp.size, "top-left", options.margin),
                self._calculate_position(base_size, stamp.size, "top-right", options.margin),
                self._calculate_position(base_size, stamp.size, "bottom-left", options.margin),
                self._calculate_position(base_size, stamp.size, "bottom-right", options.margin),
            ]
            for x, y in corner_positions:
                self._paste_stamp(overlay, stamp, x, y)
            return

        if template == "center-band":
            y = max(0, (base_size[1] - stamp.height) // 2)
            step_x = max(stamp.width + options.margin * 2, stamp.width + 24)
            for x in range(-stamp.width // 2, base_size[0] + stamp.width, step_x):
                self._paste_stamp(overlay, stamp, x, y)
            return

        if template == "tiled":
            step_x = max(stamp.width + options.margin * 2, stamp.width + 24)
            step_y = max(stamp.height + options.margin * 2, stamp.height + 24)
            for y in range(options.margin, base_size[1] + stamp.height, step_y):
                for x in range(options.margin, base_size[0] + stamp.width, step_x):
                    self._paste_stamp(overlay, stamp, x, y)
            return

        if template == "diagonal":
            step_x = max(stamp.width + options.margin * 3, stamp.width + 48)
            step_y = max(stamp.height + options.margin * 3, stamp.height + 48)
            row_index = 0
            for y in range(-stamp.height, base_size[1] + stamp.height, step_y):
                offset = (step_x // 2) if row_index % 2 else 0
                for x in range(-stamp.width + offset, base_size[0] + stamp.width, step_x):
                    self._paste_stamp(overlay, stamp, x, y)
                row_index += 1

    def _paste_stamp(self, overlay: Image.Image, stamp: Image.Image, x: int, y: int) -> None:
        layer = Image.new("RGBA", overlay.size, (255, 255, 255, 0))
        layer.paste(stamp, (x, y), mask=stamp)
        overlay.alpha_composite(layer)

    def _prepare_for_output(self, image: Image.Image, pillow_format: str) -> Image.Image:
        if pillow_format == "JPEG":
            background = Image.new("RGB", image.size, (255, 255, 255))
            background.paste(image, mask=image.getchannel("A"))
            return background
        if pillow_format == "BMP":
            return image.convert("RGB")
        if pillow_format == "GIF":
            return image.convert("P", palette=Image.Palette.ADAPTIVE)
        if pillow_format == "WEBP":
            return image
        if pillow_format == "TIFF":
            return image
        if pillow_format == "ICO":
            return image
        return image

    def _save_kwargs(self, pillow_format: str) -> dict[str, object]:
        if pillow_format == "JPEG":
            return {"quality": 92, "optimize": True, "progressive": True}
        if pillow_format == "PNG":
            return {"compress_level": 4, "optimize": True}
        if pillow_format == "WEBP":
            return {"quality": 92, "method": 6}
        if pillow_format == "GIF":
            return {"optimize": True}
        if pillow_format == "TIFF":
            return {"compression": "tiff_lzw"}
        if pillow_format == "ICO":
            return {"sizes": [(64, 64), (128, 128), (256, 256)]}
        return {}

    def _load_font(self, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        try:
            return ImageFont.truetype("DejaVuSans-Bold.ttf", size=size)
        except OSError:
            return ImageFont.load_default()

    def _hex_to_rgba(self, value: str, alpha: int) -> tuple[int, int, int, int]:
        normalized = value.lstrip("#")
        if len(normalized) == 8:
            normalized = normalized[:6]
        red = int(normalized[0:2], 16)
        green = int(normalized[2:4], 16)
        blue = int(normalized[4:6], 16)
        return red, green, blue, alpha

    def _calculate_position(
        self,
        base_size: tuple[int, int],
        overlay_size: tuple[int, int],
        position: str,
        margin: int,
    ) -> tuple[int, int]:
        base_width, base_height = base_size
        overlay_width, overlay_height = overlay_size

        horizontal = position.split("-")[-1]
        vertical = position.split("-")[0]

        if position == "center":
            horizontal = "center"
            vertical = "center"

        if horizontal == "left":
            x = margin
        elif horizontal == "center":
            x = (base_width - overlay_width) // 2
        else:
            x = base_width - overlay_width - margin

        if vertical == "top":
            y = margin
        elif vertical == "center":
            y = (base_height - overlay_height) // 2
        else:
            y = base_height - overlay_height - margin

        return max(0, x), max(0, y)

    def _write_job_manifest(self, job_id: str, results: list[ProcessedFileResponse]) -> None:
        manifest = {
            "job_id": job_id,
            "files": [item.output_name for item in results if item.output_name],
        }
        (settings.jobs_dir / f"{job_id}.json").write_text(json.dumps(manifest))


watermark_service = WatermarkService()
