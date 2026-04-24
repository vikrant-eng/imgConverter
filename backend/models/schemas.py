from pydantic import BaseModel, Field


class ImageFileMetadata(BaseModel):
    original_name: str
    stored_name: str
    mime_type: str
    size_bytes: int
    width: int
    height: int
    format: str


class UploadResponse(BaseModel):
    files: list[ImageFileMetadata]


class SmartRecommendation(BaseModel):
    enabled: bool = False
    recommended_format: str | None = None
    recommended_quality: int | None = Field(default=None, ge=1, le=100)
    usage: str | None = None
    rationale: list[str] = Field(default_factory=list)
    source: str = "heuristic"


class ProcessedFileResponse(BaseModel):
    source_name: str
    output_name: str | None = None
    status: str
    message: str
    format: str | None = None
    width: int | None = None
    height: int | None = None
    original_size: int | None = None
    output_size: int | None = None
    reduction_percent: float | None = None
    download_url: str | None = None


class ProcessSummary(BaseModel):
    total: int
    success: int
    failed: int


class BatchProcessResponse(BaseModel):
    job_id: str
    mode: str
    results: list[ProcessedFileResponse]
    summary: ProcessSummary
    smart_recommendation: SmartRecommendation | None = None
    zip_download_url: str | None = None


class HealthResponse(BaseModel):
    status: str
    project_name: str
    version: str


class ToolDescriptor(BaseModel):
    slug: str
    name: str
    version: str
    description: str
    route_prefix: str
    capabilities: list[str]
    enabled: bool = True


class ToolCatalogResponse(BaseModel):
    project_name: str
    api_prefix: str
    tools: list[ToolDescriptor]


class ApiInfoResponse(BaseModel):
    project_name: str
    version: str
    api_prefix: str
    available_tool_count: int
    security: dict[str, int | bool]
