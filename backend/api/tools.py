from fastapi import APIRouter

from backend.models.schemas import ApiInfoResponse, ToolCatalogResponse
from backend.services.tool_registry import tool_registry

router = APIRouter()


@router.get("/", response_model=ToolCatalogResponse)
async def list_tools() -> ToolCatalogResponse:
    return tool_registry.list_tools()


@router.get("/meta", response_model=ApiInfoResponse)
async def api_meta() -> ApiInfoResponse:
    return tool_registry.api_info()

