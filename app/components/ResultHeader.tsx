"use client";

import { useState } from "react";
import type { WeightProfile } from "@/app/lib/categories";
import type { Coverage } from "@/app/lib/indicators";
import type { RequestState } from "@/app/lib/types";
import { scoreBand, scoreBandClasses } from "@/app/lib/utils";
import { CarIcon, LinkIcon, PrinterIcon, StarIcon, WalkIcon } from "./icons";
import { useExplore } from "./ExploreProvider";
import { PresetPicker } from "./ScoringControls";
import { ScoreRing } from "./ScoreRing";

const profileOptions: {
  id: WeightProfile;
  label: string;
  description: string;
  Icon: typeof WalkIcon;
}[] = [
  {
    id: "carFree",
    label: "No car",
    description: "Distance counts strongly: places score best within a walk.",
    Icon: WalkIcon,
  },
  {
    id: "carOwner",
    label: "Car owner",
    description: "More tolerant of distance: farther places still score well.",
    Icon: CarIcon,
  },
];

const coverageStyles: Record<
  Coverage["level"],
  { label: string; dot: string }
> = {
  good: { label: "Good coverage", dot: "bg-score-high" },
  limited: { label: "Limited coverage", dot: "bg-score-mid" },
  sparse: { label: "Sparse data", dot: "bg-score-low" },
};

const locationPrecisionLabels: Record<string, string> = {
  ROOFTOP: "Exact address match",
  RANGE_INTERPOLATED: "Street-level match",
  GEOMETRIC_CENTER: "Area-level match",
  APPROXIMATE: "Suburb-level match",
};

const actionButtonClass =
  "focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-soft transition hover:bg-surface-raised hover:text-ink";

function formatRetrievedDate(fetchedAt: string) {
  const date = new Date(fetchedAt);

  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function formatLocationPrecision(locationType: string) {
  return (
    locationPrecisionLabels[locationType] ??
    `Matched as ${locationType.toLowerCase().replaceAll("_", " ")}`
  );
}

// The location, score and scoring choices come from the shared explore
// state; the page passes only what it derives or owns itself.
type ResultHeaderProps = {
  placesState: RequestState;
  coverage: Coverage | null;
  // Null when this result cannot be saved (signed out, or not in history yet).
  saved: boolean | null;
  onToggleSaved: () => void;
  onShare: () => void;
};

export function ResultHeader({
  placesState,
  coverage,
  saved,
  onToggleSaved,
  onShare,
}: ResultHeaderProps) {
  const {
    location,
    overallScore,
    fetchedAt,
    resultFromCache,
    profile,
    changeProfile,
    busy,
  } = useExplore();
  const [showCoverage, setShowCoverage] = useState(false);

  const hasResult = placesState === "success" && overallScore !== null;
  const band = hasResult ? scoreBand(overallScore) : null;
  const retrievedDate = fetchedAt ? formatRetrievedDate(fetchedAt) : null;
  const activeProfile = profileOptions.find((option) => option.id === profile);

  const actions = hasResult ? (
    <div className="flex shrink-0 items-center gap-1.5 print:hidden">
      {saved !== null ? (
        <button
          type="button"
          aria-pressed={saved}
          onClick={onToggleSaved}
          className={actionButtonClass}
        >
          <StarIcon
            filled={saved}
            className={`size-3.5 ${saved ? "text-amber-500" : ""}`}
          />
          <span className="max-sm:sr-only">{saved ? "Saved" : "Save"}</span>
        </button>
      ) : null}
      <button type="button" onClick={onShare} className={actionButtonClass}>
        <LinkIcon className="size-3.5" />
        <span className="max-sm:sr-only">Share</span>
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        title="Print or save as PDF"
        className={`${actionButtonClass} max-sm:hidden`}
      >
        <PrinterIcon className="size-3.5" />
        <span className="sr-only">Print or save as PDF</span>
      </button>
    </div>
  ) : null;

  return (
    <section
      id="result-header"
      aria-label="Overall score"
      className="rounded-xl border border-line bg-surface p-3.5 shadow-sm sm:p-4"
    >
      <div className="flex items-center gap-3.5 sm:gap-4">
        <ScoreRing
          score={hasResult ? overallScore : null}
          loading={placesState === "loading"}
          compact
          className="size-14 sm:size-16"
        />

        <div className="min-w-0 flex-1">
          {placesState === "loading" ? (
            <div className="space-y-2" aria-hidden="true">
              <div className="h-5 w-3/4 rounded bg-surface-raised motion-safe:animate-pulse" />
              <div className="h-3.5 w-1/2 rounded bg-surface-raised motion-safe:animate-pulse" />
            </div>
          ) : hasResult && location && band ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <h2 className="line-clamp-2 text-base font-semibold leading-snug text-ink sm:text-lg">
                  {location.formattedAddress}
                </h2>
                <div className="hidden sm:block">{actions}</div>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted sm:text-sm">
                <span
                  className={`font-semibold ${scoreBandClasses[band.band].text}`}
                >
                  {band.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {resultFromCache && retrievedDate
                    ? `Data from ${retrievedDate}`
                    : "Live data just now"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatLocationPrecision(location.locationType)}</span>
                {coverage ? (
                  <button
                    type="button"
                    aria-expanded={showCoverage}
                    onClick={() => setShowCoverage((value) => !value)}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs font-medium text-ink-soft hover:bg-surface-raised print:hidden"
                  >
                    <span
                      className={`size-1.5 rounded-full ${coverageStyles[coverage.level].dot}`}
                    />
                    {coverageStyles[coverage.level].label}
                  </button>
                ) : null}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-base font-semibold text-ink sm:text-lg">
                {placesState === "error" ? "No score" : "Search to score"}
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                The overall score out of 100 appears here.
              </p>
            </>
          )}
        </div>
      </div>

      {hasResult && coverage && showCoverage ? (
        <p className="mt-3 rounded-lg bg-surface-subtle px-3 py-2 text-xs leading-5 text-ink-soft">
          {coverage.thinCategories.length === 0
            ? "Every category has at least three places, so the score has plenty to work with."
            : `Fewer than three places were found for: ${coverage.thinCategories.join(", ")}. Scores for these categories are less reliable.`}
        </p>
      ) : null}

      <p className="sr-only" aria-live="polite">
        {hasResult && band
          ? `Overall score ${overallScore} out of 100, ${band.label}.`
          : ""}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3 print:hidden">
        <div
          role="group"
          aria-label="Lifestyle profile"
          className="flex gap-0.5 rounded-lg bg-surface-raised p-1"
        >
          {profileOptions.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === profile}
              disabled={busy}
              onClick={() => changeProfile(id)}
              className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition ${
                id === profile
                  ? "bg-surface font-medium text-ink shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <span className="max-[379px]:hidden">
                <Icon />
              </span>
              {label}
            </button>
          ))}
        </div>
        {/* On phones, keep Save/Share beside the profile toggle; on sm+ they
            live beside the address heading above so controls stay on one row. */}
        <div className="ml-auto sm:hidden">{actions}</div>
        <PresetPicker />
      </div>

      {activeProfile ? (
        <p className="mt-1.5 text-xs text-ink-muted print:hidden">
          {activeProfile.description}
        </p>
      ) : null}
    </section>
  );
}
