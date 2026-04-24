from backend.core.config import settings
from backend.models.schemas import ApiInfoResponse, ToolCatalogResponse, ToolDescriptor


class ToolRegistry:
    def __init__(self) -> None:
        self._tools = [
            ToolDescriptor(
                slug="smart-image-converter",
                name="Smart Image Converter & Compressor",
                version="1.0.0",
                description="Convert, compress, resize, and batch-process images.",
                route_prefix=settings.api_prefix,
                capabilities=[
                    "upload",
                    "convert",
                    "compress",
                    "batch-process",
                    "watermark",
                    "download",
                    "smart-recommendation",
                ],
                enabled=True,
            ),
            ToolDescriptor(
                slug="smart-image-watermark",
                name="Smart Image Watermark Tool",
                version="1.0.0",
                description="Apply text or logo watermarks with export-ready processing.",
                route_prefix=f"{settings.api_prefix}/watermark",
                capabilities=[
                    "text-watermark",
                    "image-watermark",
                    "batch-watermark",
                    "live-preview-support",
                    "download",
                ],
                enabled=True,
            ),
        ]

    def list_tools(self) -> ToolCatalogResponse:
        return ToolCatalogResponse(
            project_name=settings.project_name,
            api_prefix=settings.api_prefix,
            tools=self._tools,
        )

    def api_info(self) -> ApiInfoResponse:
        return ApiInfoResponse(
            project_name=settings.project_name,
            version="1.0.0",
            api_prefix=settings.api_prefix,
            available_tool_count=len(self._tools),
            security={
                "rate_limit_enabled": settings.rate_limit_enabled,
                "global_rate_limit_window_seconds": settings.rate_limit_window_seconds,
                "global_rate_limit_max_requests": settings.rate_limit_max_requests,
                "brute_force_window_seconds": settings.brute_force_window_seconds,
                "brute_force_max_write_requests": settings.brute_force_max_write_requests,
                "brute_force_block_seconds": settings.brute_force_block_seconds,
            },
        )


tool_registry = ToolRegistry()
