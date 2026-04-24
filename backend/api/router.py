from fastapi import APIRouter

from backend.api.routes import router as images_router
from backend.api.tools import router as tools_router

api_router = APIRouter()
api_router.include_router(images_router, tags=["images"])
api_router.include_router(tools_router, prefix="/tools", tags=["tools"])

