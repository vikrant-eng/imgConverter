from typing import Annotated

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response

from backend.core.config import settings
from backend.models.schemas import BatchProcessResponse, HealthResponse, SmartRecommendation, UploadResponse
from backend.services.image_service import image_service
from backend.services.openai_service import recommendation_service
from backend.services.watermark_service import WatermarkOptions, watermark_service

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(status="ok", project_name=settings.project_name, version="1.0.0")


@router.post("/upload", response_model=UploadResponse)
async def upload_files(files: Annotated[list[UploadFile], File(...)]) -> UploadResponse:
    stored_images = await image_service.save_uploads(files)
    return UploadResponse(files=[image.to_metadata() for image in stored_images])


@router.post("/smart-recommendation", response_model=SmartRecommendation)
async def smart_recommendation(
    files: Annotated[list[UploadFile], File(...)],
    usage: Annotated[str, Form()] = "web",
) -> SmartRecommendation:
    stored_images = await image_service.save_uploads(files)
    return recommendation_service.recommend(
        files=[image.recommendation_payload() for image in stored_images],
        usage=usage,
    )


@router.post("/convert", response_model=BatchProcessResponse)
async def convert_images(
    files: Annotated[list[UploadFile] | None, File()] = None,
    stored_filenames: Annotated[list[str] | None, Form()] = None,
    target_format: Annotated[str, Form()] = "webp",
    quality: Annotated[int, Form()] = 80,
    resize_enabled: Annotated[bool, Form()] = False,
    resize_width: Annotated[int | None, Form()] = None,
    resize_height: Annotated[int | None, Form()] = None,
    lossless: Annotated[bool, Form()] = False,
    usage: Annotated[str, Form()] = "web",
) -> BatchProcessResponse:
    images = await _resolve_input_images(files, stored_filenames or [])
    job_id, results, summary = image_service.process_images(
        images=images,
        mode="convert_only",
        target_format=target_format,
        quality=quality,
        resize_enabled=resize_enabled,
        resize_width=resize_width,
        resize_height=resize_height,
        lossless=lossless,
    )
    recommendation = recommendation_service.recommend(
        files=[image.recommendation_payload() for image in images],
        usage=usage,
    )
    return BatchProcessResponse(
        job_id=job_id,
        mode="convert_only",
        results=results,
        summary=summary,
        smart_recommendation=recommendation,
        zip_download_url=f"/download-all/{job_id}",
    )


@router.post("/compress", response_model=BatchProcessResponse)
async def compress_images(
    files: Annotated[list[UploadFile] | None, File()] = None,
    stored_filenames: Annotated[list[str] | None, Form()] = None,
    target_format: Annotated[str | None, Form()] = None,
    quality: Annotated[int, Form()] = 75,
    resize_enabled: Annotated[bool, Form()] = False,
    resize_width: Annotated[int | None, Form()] = None,
    resize_height: Annotated[int | None, Form()] = None,
    lossless: Annotated[bool, Form()] = False,
    usage: Annotated[str, Form()] = "web",
) -> BatchProcessResponse:
    images = await _resolve_input_images(files, stored_filenames or [])
    job_id, results, summary = image_service.process_images(
        images=images,
        mode="compress",
        target_format=target_format,
        quality=quality,
        resize_enabled=resize_enabled,
        resize_width=resize_width,
        resize_height=resize_height,
        lossless=lossless,
    )
    recommendation = recommendation_service.recommend(
        files=[image.recommendation_payload() for image in images],
        usage=usage,
    )
    return BatchProcessResponse(
        job_id=job_id,
        mode="compress",
        results=results,
        summary=summary,
        smart_recommendation=recommendation,
        zip_download_url=f"/download-all/{job_id}",
    )


@router.post("/batch-process", response_model=BatchProcessResponse)
async def batch_process(
    files: Annotated[list[UploadFile], File(...)],
    action: Annotated[str, Form()] = "convert",
    target_format: Annotated[str | None, Form()] = None,
    quality: Annotated[int, Form()] = 80,
    resize_enabled: Annotated[bool, Form()] = False,
    resize_width: Annotated[int | None, Form()] = None,
    resize_height: Annotated[int | None, Form()] = None,
    lossless: Annotated[bool, Form()] = False,
    usage: Annotated[str, Form()] = "web",
) -> BatchProcessResponse:
    mode = action.lower().strip()
    if mode not in {"convert", "convert_only", "compress"}:
        return JSONResponse(
            status_code=400,
            content={"detail": "Action must be one of 'convert', 'convert_only', or 'compress'."},
        )

    images = await image_service.save_uploads(files)
    job_id, results, summary = image_service.process_images(
        images=images,
        mode=mode,
        target_format=target_format,
        quality=quality,
        resize_enabled=resize_enabled,
        resize_width=resize_width,
        resize_height=resize_height,
        lossless=lossless,
    )
    recommendation = recommendation_service.recommend(
        files=[image.recommendation_payload() for image in images],
        usage=usage,
    )
    return BatchProcessResponse(
        job_id=job_id,
        mode=mode,
        results=results,
        summary=summary,
        smart_recommendation=recommendation,
        zip_download_url=f"/download-all/{job_id}",
    )


@router.post("/watermark", response_model=BatchProcessResponse)
async def watermark_images(
    files: Annotated[list[UploadFile], File(...)],
    watermark_type: Annotated[str, Form()] = "text",
    text: Annotated[str | None, Form()] = None,
    position: Annotated[str, Form()] = "bottom-right",
    pattern_template: Annotated[str, Form()] = "single",
    opacity: Annotated[int, Form()] = 35,
    font_size: Annotated[int, Form()] = 36,
    color: Annotated[str, Form()] = "#ffffff",
    margin: Annotated[int, Form()] = 24,
    rotation: Annotated[float, Form()] = 0,
    scale_percent: Annotated[int, Form()] = 25,
    output_format: Annotated[str | None, Form()] = None,
    watermark_file: Annotated[UploadFile | None, File()] = None,
) -> BatchProcessResponse:
    images = await image_service.save_uploads(files)
    watermark_bytes = await watermark_file.read() if watermark_file else None
    options = WatermarkOptions(
        watermark_type=watermark_type,
        text=text,
        position=position,
        pattern_template=pattern_template,
        opacity=opacity,
        font_size=font_size,
        color=color,
        margin=margin,
        rotation=rotation,
        scale_percent=scale_percent,
        output_format=output_format,
    )
    job_id, results, summary = watermark_service.process_images(images, options, watermark_bytes)
    return BatchProcessResponse(
        job_id=job_id,
        mode="watermark",
        results=results,
        summary=summary,
        smart_recommendation=None,
        zip_download_url=f"/download-all/{job_id}",
    )


@router.get("/download/{filename}")
async def download_file(filename: str) -> FileResponse:
    safe_name = filename.split("/")[-1]
    file_path = settings.output_dir / safe_name
    if not file_path.exists():
        return JSONResponse(status_code=404, content={"detail": "Requested file was not found."})
    return FileResponse(path=file_path, filename=file_path.name, media_type="application/octet-stream")


@router.get("/download-all/{job_id}")
async def download_all(job_id: str) -> Response:
    zip_bytes, archive_name = image_service.build_zip_bytes(job_id)
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{archive_name}"'},
    )


async def _resolve_input_images(
    files: list[UploadFile] | None,
    stored_filenames: list[str],
):
    if files:
        return await image_service.save_uploads(files)
    if stored_filenames:
        return image_service.load_stored_files(stored_filenames)
    raise ValueError("Provide either uploaded files or stored_filenames.")
