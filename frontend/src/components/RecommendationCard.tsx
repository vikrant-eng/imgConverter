import { Sparkles } from "lucide-react";

import type { SmartRecommendation } from "../types";

interface RecommendationCardProps {
  recommendation: SmartRecommendation | null;
  onApply: (format: string, quality: number) => void;
}

export function RecommendationCard({ recommendation, onApply }: RecommendationCardProps) {
  return (
    <div className="rounded-[2rem] border border-stone-200 bg-panel p-6 shadow-panel">
      <div className="flex items-center gap-3">
        <div className="rounded-full bg-accent/10 p-3 text-accent">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-stone-500">
            Smart layer
          </p>
          <h3 className="mt-1 font-display text-2xl text-ink">Optimization recommendation</h3>
        </div>
      </div>

      {!recommendation ? (
        <p className="mt-5 text-sm text-stone-600">
          Ask the smart optimizer for a format and compression recommendation tuned for web, print,
          or social delivery.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">
              {recommendation.recommended_format?.toUpperCase() ?? "N/A"}
            </span>
            <span className="rounded-full border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700">
              Quality {recommendation.recommended_quality ?? "—"}
            </span>
            <span className="rounded-full border border-accent/30 bg-accent/10 px-4 py-2 text-sm font-medium text-accent">
              Source: {recommendation.source}
            </span>
          </div>

          <div className="space-y-2 text-sm text-stone-600">
            {recommendation.rationale.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>

          {recommendation.recommended_format && recommendation.recommended_quality && (
            <button
              type="button"
              onClick={() =>
                onApply(recommendation.recommended_format!, recommendation.recommended_quality!)
              }
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700"
            >
              Apply suggestion
            </button>
          )}
        </div>
      )}
    </div>
  );
}

