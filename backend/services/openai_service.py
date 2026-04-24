import json
import logging
from typing import Any

from openai import OpenAI

from backend.core.config import settings
from backend.models.schemas import SmartRecommendation

logger = logging.getLogger(__name__)


class RecommendationService:
    def __init__(self) -> None:
        self._client = OpenAI(api_key=settings.openai_api_key) if settings.openai_api_key else None

    @property
    def enabled(self) -> bool:
        return self._client is not None

    def recommend(self, files: list[dict[str, Any]], usage: str) -> SmartRecommendation:
        heuristic = self._heuristic_recommendation(files=files, usage=usage)
        if not self._client:
            return heuristic

        try:
            response = self._client.responses.create(
                model=settings.openai_model,
                instructions=(
                    "You are an image optimization assistant. "
                    "Return compact JSON only with keys: recommended_format, recommended_quality, rationale. "
                    "recommended_quality must be an integer between 1 and 100. "
                    "rationale must be an array of short strings."
                ),
                input=json.dumps({"usage": usage, "files": files}),
            )
            payload = json.loads(response.output_text)
            recommendation = SmartRecommendation(
                enabled=True,
                recommended_format=str(payload.get("recommended_format", heuristic.recommended_format)).lower(),
                recommended_quality=int(payload.get("recommended_quality", heuristic.recommended_quality or 80)),
                rationale=[
                    str(item).strip()
                    for item in payload.get("rationale", heuristic.rationale)
                    if str(item).strip()
                ][:4],
                usage=usage,
                source="openai",
            )
            return recommendation
        except Exception as exc:
            logger.warning("OpenAI recommendation failed, falling back to heuristics: %s", exc)
            return heuristic

    def _heuristic_recommendation(self, files: list[dict[str, Any]], usage: str) -> SmartRecommendation:
        usage_normalized = (usage or "web").lower()
        has_transparency = any(file.get("has_alpha") for file in files)
        has_animation = any(file.get("is_animated") for file in files)

        if usage_normalized == "print":
            recommended_format = "tiff"
            recommended_quality = 95
            rationale = [
                "TIFF keeps print-friendly fidelity and broad prepress compatibility.",
                "High quality preserves gradients and fine detail for print workflows.",
            ]
        elif usage_normalized == "social":
            recommended_format = "jpg" if not has_transparency else "png"
            recommended_quality = 82 if recommended_format == "jpg" else 90
            rationale = [
                "Social platforms usually recompress uploads, so moderate quality avoids oversized files.",
                "PNG is safer when transparency matters for overlays or logos.",
            ]
        elif has_animation:
            recommended_format = "webp"
            recommended_quality = 78
            rationale = [
                "Animated WebP often reduces size compared with GIF while keeping animation.",
                "A mid-high quality target usually balances motion clarity and transfer speed.",
            ]
        elif has_transparency:
            recommended_format = "png"
            recommended_quality = 90
            rationale = [
                "PNG preserves transparency and sharp edges better than JPEG.",
                "A higher quality target helps keep UI assets and logos crisp.",
            ]
        else:
            recommended_format = "webp"
            recommended_quality = 78
            rationale = [
                "WebP is a strong default for web delivery with smaller file sizes than JPEG.",
                "A quality setting in the high 70s is a practical balance for general web use.",
            ]

        return SmartRecommendation(
            enabled=False,
            recommended_format=recommended_format,
            recommended_quality=recommended_quality,
            usage=usage_normalized,
            rationale=rationale,
            source="heuristic",
        )


recommendation_service = RecommendationService()

