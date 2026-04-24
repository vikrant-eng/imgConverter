import io
import json
import math
import mimetypes
import shutil
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, ImageSequence, UnidentifiedImageError

from backend.core.config import settings
from backend.models.schemas import ImageFileMetadata, ProcessedFileResponse, ProcessSummary

SUPPORTED_FORMATS = {
    "png": "PNG",
    "jpg": "JPEG",
    "jpeg": "JPEG",
    "webp": "WEBP",
    "bmp": "BMP",
    "tiff": "TIFF",
    "gif": "GIF",
    "ico": "ICO",
}


@dataclass(slots=True)
class StoredImage:
    original_name: str
    stored_name: str
    path: Path
    size_bytes: int
    mime_type: str
    width: int
    height: int
    format: str
    has_alpha: bool
    is_animated: bool

    def to_metadata(self) -> ImageFileMetadata:
        return ImageFileMetadata(
            original_name=self.original_name,
            stored_name=self.stored_name,
            mime_type=self.mime_type,
            size_bytes=self.size_bytes,
            width=self.width,
            height=self.height,
            format=self.format,
        )

    def recommendation_payload(self) -> dict[str, object]:
        return {
            "name": self.original_name,
            "format": self.format.lower(),
            "width": self.width,
            "height": self.height,
            "size_bytes": self.size_bytes,
            "has_alpha": self.has_alpha,
            "is_animated": self.is_animated,
        }


class ImageService:
    def validate_format(self, target_format: str | None, fallback: str | None = None) -> str:
        chosen = (target_format or fallback or "").lower().strip()
        if chosen not in SUPPORTED_FORMATS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported target format '{target_format}'. Supported formats: {', '.join(SUPPORTED_FORMATS)}",
            )
        return chosen

    def validate_quality(self, quality: int) -> int:
        if not 1 <= quality <= 100:
            raise HTTPException(status_code=400, detail="Quality must be between 1 and 100.")
        return quality

    def validate_resize(self, resize_enabled: bool, width: int | None, height: int | None) -> tuple[int | None, int | None]:
        if not resize_enabled:
            return None, None
        if width is None and height is None:
            raise HTTPException(status_code=400, detail="Provide at least one resize dimension.")
        if width is not None and width <= 0:
            raise HTTPException(status_code=400, detail="Resize width must be greater than zero.")
        if height is not None and height <= 0:
            raise HTTPException(status_code=400, detail="Resize height must be greater than zero.")
        return width, height

    async def save_uploads(self, files: list[UploadFile]) -> list[StoredImage]:
        if not files:
            raise HTTPException(status_code=400, detail="No files were uploaded.")
        self.cleanup_old_files()

        stored_images: list[StoredImage] = []
        max_bytes = settings.max_upload_size_mb * 1024 * 1024

        for file in files:
            original_name = Path(file.filename or "upload").name
            suffix = Path(original_name).suffix.lower().lstrip(".")
            normalized_suffix = "jpg" if suffix == "jpeg" else suffix

            if normalized_suffix not in SUPPORTED_FORMATS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported file type '{suffix or 'unknown'}' for {original_name}.",
                )

            content = await file.read()
            if len(content) > max_bytes:
                raise HTTPException(
                    status_code=400,
                    detail=f"{original_name} exceeds the {settings.max_upload_size_mb}MB upload limit.",
                )

            stored_name = f"{uuid.uuid4().hex}_{original_name}"
            stored_path = settings.uploads_dir / stored_name
            stored_path.write_bytes(content)

            try:
                metadata = self._inspect_image(stored_path, original_name, stored_name)
            except Exception:
                stored_path.unlink(missing_ok=True)
                raise

            stored_images.append(metadata)

        return stored_images

    def load_stored_files(self, stored_names: list[str]) -> list[StoredImage]:
        stored_images: list[StoredImage] = []
        for stored_name in stored_names:
            safe_name = Path(stored_name).name
            stored_path = settings.uploads_dir / safe_name
            if not stored_path.exists():
                raise HTTPException(status_code=404, detail=f"Uploaded file '{safe_name}' was not found.")
            stored_images.append(self._inspect_image(stored_path, safe_name, safe_name))
        return stored_images

    def process_images(
        self,
        images: list[StoredImage],
        mode: str,
        target_format: str | None,
        quality: int,
        resize_enabled: bool,
        resize_width: int | None,
        resize_height: int | None,
        lossless: bool,
    ) -> tuple[str, list[ProcessedFileResponse], ProcessSummary]:
        self.cleanup_old_files()
        quality = self.validate_quality(quality)
        resize_width, resize_height = self.validate_resize(resize_enabled, resize_width, resize_height)

        job_id = uuid.uuid4().hex
        results: list[ProcessedFileResponse] = []

        for image in images:
            try:
                effective_format = (
                    self.validate_format(target_format, fallback=image.format.lower())
                    if mode == "compress"
                    else self.validate_format(target_format)
                )
                result = self._process_single_image(
                    image=image,
                    mode=mode,
                    target_format=effective_format,
                    quality=quality,
                    resize_width=resize_width,
                    resize_height=resize_height,
                    lossless=lossless,
                )
                results.append(result)
            except Exception as exc:
                results.append(
                    ProcessedFileResponse(
                        source_name=image.original_name,
                        status="failed",
                        message=str(exc),
                    )
                )

        self._write_job_manifest(job_id=job_id, results=results)

        summary = ProcessSummary(
            total=len(results),
            success=sum(1 for item in results if item.status == "completed"),
            failed=sum(1 for item in results if item.status != "completed"),
        )
        return job_id, results, summary

    def build_zip_bytes(self, job_id: str) -> tuple[bytes, str]:
        manifest_path = settings.jobs_dir / f"{job_id}.json"
        if not manifest_path.exists():
            raise HTTPException(status_code=404, detail="Batch job was not found.")

        manifest = json.loads(manifest_path.read_text())
        output_names = manifest.get("files", [])
        valid_paths = [settings.output_dir / Path(name).name for name in output_names if (settings.output_dir / Path(name).name).exists()]
        if not valid_paths:
            raise HTTPException(status_code=404, detail="No generated files are available for this batch.")

        buffer = io.BytesIO()
        from zipfile import ZIP_DEFLATED, ZipFile

        with ZipFile(buffer, "w", compression=ZIP_DEFLATED) as zip_file:
            for file_path in valid_paths:
                zip_file.write(file_path, arcname=file_path.name)

        return buffer.getvalue(), f"smart-image-batch-{job_id[:8]}.zip"

    def cleanup_old_files(self) -> None:
        expires_before = datetime.now(timezone.utc) - timedelta(hours=settings.cleanup_max_age_hours)
        for directory in (settings.uploads_dir, settings.output_dir, settings.jobs_dir):
            for item in directory.iterdir():
                if item.name == ".gitkeep":
                    continue
                try:
                    modified = datetime.fromtimestamp(item.stat().st_mtime, tz=timezone.utc)
                    if modified < expires_before:
                        if item.is_dir():
                            shutil.rmtree(item, ignore_errors=True)
                        else:
                            item.unlink(missing_ok=True)
                except FileNotFoundError:
                    continue

    def _inspect_image(self, path: Path, original_name: str, stored_name: str) -> StoredImage:
        try:
            with Image.open(path) as image:
                width, height = image.size
                mode = image.mode
                has_alpha = "A" in mode or "transparency" in image.info
                is_animated = bool(getattr(image, "is_animated", False))
                detected_format = (image.format or path.suffix.replace(".", "") or "png").upper()
        except UnidentifiedImageError as exc:
            raise HTTPException(status_code=400, detail=f"{original_name} is not a valid image file.") from exc

        mime_type = mimetypes.guess_type(original_name)[0] or "application/octet-stream"
        return StoredImage(
            original_name=original_name,
            stored_name=stored_name,
            path=path,
            size_bytes=path.stat().st_size,
            mime_type=mime_type,
            width=width,
            height=height,
            format=detected_format,
            has_alpha=has_alpha,
            is_animated=is_animated,
        )

    def _process_single_image(
        self,
        image: StoredImage,
        mode: str,
        target_format: str,
        quality: int,
        resize_width: int | None,
        resize_height: int | None,
        lossless: bool,
    ) -> ProcessedFileResponse:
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
                    prepared = self._prepare_frame(
                        frame=ImageOps.exif_transpose(frame).convert("RGBA"),
                        target_format=pillow_format,
                        resize_width=resize_width,
                        resize_height=resize_height,
                    )
                    frames.append(prepared)

                save_kwargs = self._build_save_kwargs(pillow_format, quality, lossless, mode)
                first_frame, *remaining_frames = frames
                first_frame.save(
                    output_path,
                    format=pillow_format,
                    save_all=True,
                    append_images=remaining_frames,
                    duration=duration,
                    loop=loop,
                    **save_kwargs,
                )
                width, height = first_frame.size
            else:
                source_frame = (
                    next(ImageSequence.Iterator(source_image))
                    if is_animated
                    else source_image
                )
                prepared = self._prepare_frame(
                    frame=ImageOps.exif_transpose(source_frame).convert("RGBA"),
                    target_format=pillow_format,
                    resize_width=resize_width,
                    resize_height=resize_height,
                )
                save_kwargs = self._build_save_kwargs(pillow_format, quality, lossless, mode)
                prepared.save(output_path, format=pillow_format, **save_kwargs)
                width, height = prepared.size

        if mode == "compress" and output_path.stat().st_size >= image.size_bytes:
            output_path.write_bytes(image.path.read_bytes())
            output_size = image.size_bytes
            reduction_percent = 0.0
            message = "Compression would enlarge the image, so the original file was kept."
            width = image.width
            height = image.height
        else:
            output_size = output_path.stat().st_size
            reduction_percent = (
                round(((image.size_bytes - output_size) / image.size_bytes) * 100, 2)
                if image.size_bytes
                else 0.0
            )
            message = (
                "Image converted successfully."
                if mode == "convert_only"
                else "Image processed successfully."
            )

        return ProcessedFileResponse(
            source_name=image.original_name,
            output_name=output_name,
            status="completed",
            message=message,
            format=target_format,
            width=width,
            height=height,
            original_size=image.size_bytes,
            output_size=output_size,
            reduction_percent=reduction_percent,
            download_url=f"/download/{output_name}",
        )

    def _prepare_frame(
        self,
        frame: Image.Image,
        target_format: str,
        resize_width: int | None,
        resize_height: int | None,
    ) -> Image.Image:
        processed = frame.copy()

        if resize_width or resize_height:
            processed = self._resize_image(processed, resize_width, resize_height)

        if target_format == "JPEG":
            if "A" in processed.getbands():
                background = Image.new("RGB", processed.size, (255, 255, 255))
                background.paste(processed, mask=processed.getchannel("A"))
                return background
            return processed.convert("RGB")

        if target_format == "BMP":
            return processed.convert("RGB")

        if target_format == "GIF":
            return processed.convert("P", palette=Image.Palette.ADAPTIVE)

        if target_format == "ICO":
            return processed.convert("RGBA")

        if target_format == "TIFF" and "A" not in processed.getbands():
            return processed.convert("RGB")

        if target_format == "WEBP":
            return processed.convert("RGBA") if "A" in processed.getbands() else processed.convert("RGB")

        return processed

    def _resize_image(self, image: Image.Image, width: int | None, height: int | None) -> Image.Image:
        original_width, original_height = image.size
        if width and height:
            target_size = (width, height)
        elif width:
            ratio = width / original_width
            target_size = (width, max(1, math.floor(original_height * ratio)))
        else:
            ratio = height / original_height
            target_size = (max(1, math.floor(original_width * ratio)), height or original_height)
        return image.resize(target_size, Image.Resampling.LANCZOS)

    def _build_save_kwargs(
        self,
        target_format: str,
        quality: int,
        lossless: bool,
        mode: str,
    ) -> dict[str, object]:
        if mode == "convert_only":
            if target_format == "JPEG":
                return {"quality": 100, "optimize": True, "progressive": True}
            if target_format == "PNG":
                return {"compress_level": 1, "optimize": True}
            if target_format == "WEBP":
                return {"quality": 100, "method": 6, "lossless": True}
            if target_format == "TIFF":
                return {"compression": "raw"}
            if target_format == "GIF":
                return {}
            if target_format == "ICO":
                return {"sizes": [(64, 64), (128, 128), (256, 256)]}
            return {}

        if target_format == "JPEG":
            return {"quality": quality, "optimize": True, "progressive": True}
        if target_format == "PNG":
            compress_level = max(0, min(9, round((100 - quality) * 9 / 99)))
            return {"compress_level": compress_level, "optimize": True}
        if target_format == "WEBP":
            return {"quality": quality, "method": 6, "lossless": lossless}
        if target_format == "GIF":
            return {"optimize": True}
        if target_format == "TIFF":
            return {"compression": "tiff_lzw" if lossless else "tiff_adobe_deflate"}
        if target_format == "ICO":
            return {"sizes": [(64, 64), (128, 128), (256, 256)]}
        return {}

    def _write_job_manifest(self, job_id: str, results: list[ProcessedFileResponse]) -> None:
        manifest = {
            "job_id": job_id,
            "files": [item.output_name for item in results if item.output_name],
        }
        (settings.jobs_dir / f"{job_id}.json").write_text(json.dumps(manifest))


image_service = ImageService()
