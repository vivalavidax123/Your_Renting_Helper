"use client";

import { useState } from "react";
import Link from "next/link";
import { categoryColor, type WeightProfile } from "@/app/lib/categories";
import type { CategoryScore, PlaceGroup, RequestState } from "@/app/lib/types";
import {
  estimateWalkMinutes,
  formatDistance,
  scoreBand,
  scoreBandClasses,
} from "@/app/lib/utils";
import { CategoryTile, ChevronDownIcon, CloseIcon } from "./icons";

type ScoreBreakdownProps = {
  placesState: RequestState;
  categoryScores: CategoryScore[];
  placeGroups: PlaceGroup[];
  profile: WeightProfile;
  onSelectPlace: (placeId: string) => void;
  onShowCategory: (categoryId: string) => void;
  onViewPlaces: (categoryId: string) => void;
};

const pillarParts = [
  { key: "proximity", label: "Proximity", max: 50, shade: "" },
  { key: "variety", label: "Variety", max: 30, shade: "opacity-70" },
  { key: "quality", label: "Quality", max: 20, shade: "opacity-45" },
] as const;

const detailPanelId = "category-detail-panel";

// Two columns in a narrow card column, four once it is wide enough. @xl is
// a container query: it reads the card column's width (which the split
// divider changes), not the window's.
const gridClass = "grid grid-cols-2 gap-2 @xl:grid-cols-4";

// Places each pair of cards on an odd CSS grid order so the expanded detail
// panel can slot cleanly right underneath whichever row was clicked — on both
// the 2-column narrow layout and the 4-column wide layout, with zero JS layout
// measurements.
const cardOrderClasses = [
  "order-1",
  "order-1",
  "order-3",
  "order-3",
  "order-5",
  "order-5",
  "order-7",
  "order-7",
] as const;

const detailOrderClasses = [
  "order-2 @xl:order-4",
  "order-2 @xl:order-4",
  "order-4",
  "order-4",
  "order-6 @xl:order-8",
  "order-6 @xl:order-8",
  "order-8",
  "order-8",
] as const;

function closestPlace(group: PlaceGroup | undefined) {
  if (!group || group.places.length === 0) {
    return null;
  }

  return group.places.reduce((closest, place) =>
    place.distanceMeters < closest.distanceMeters ? place : closest,
  );
}

function scoreBarClass(category: CategoryScore) {
  return category.weight === 0
    ? "bg-ink-faint"
    : scoreBandClasses[scoreBand(category.score).band].bg;
}

function formatProximityMeta(
  category: CategoryScore,
  showWalkTime: boolean,
): string {
  if (category.closestDistanceMeters === null) {
    return `${category.count} nearby · no match`;
  }

  const distance = showWalkTime
    ? `~${estimateWalkMinutes(category.closestDistanceMeters)}m walk`
    : `closest ${formatDistance(category.closestDistanceMeters)}`;

  return `${category.count} nearby · ${distance}`;
}

// The look of one category card: tinted icon, aligned title, score + weight
// pill, semantic score bar, and proximity line. Exported so the home page's
// example result uses the same card and cannot drift from the real one.
export function CategoryCardFace({
  category,
  interactive = false,
  selected = false,
  showWalkTime = true,
}: {
  category: CategoryScore;
  interactive?: boolean;
  selected?: boolean;
  showWalkTime?: boolean;
}) {
  const muted = category.weight === 0;

  return (
    <>
      <span className="flex min-h-9 items-start justify-between gap-1.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className={muted ? "opacity-75" : ""}>
            <CategoryTile
              categoryId={category.id}
              color={categoryColor(category.id)}
            />
          </span>
          <span
            className={`min-w-0 text-xs font-medium leading-snug ${
              muted ? "text-ink-muted" : "text-ink"
            }`}
          >
            {category.label}
          </span>
        </span>
        {interactive ? (
          <ChevronDownIcon
            className={`mt-0.5 size-3.5 text-ink-faint transition-transform duration-200 group-hover:text-ink-soft ${
              selected ? "rotate-180 text-ink" : ""
            }`}
          />
        ) : null}
      </span>

      <span className="mt-auto flex items-baseline justify-between gap-2 pt-2.5">
        <span
          className={`text-2xl font-semibold tabular-nums ${
            muted ? "text-ink-muted" : "text-ink"
          }`}
        >
          {category.score}
        </span>
        <span className="shrink-0 rounded-full bg-surface-raised px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink-muted">
          {muted ? "Not counted" : `${category.weight}%`}
        </span>
      </span>

      <span
        aria-hidden="true"
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-score-track"
      >
        <span
          className={`block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500 ${scoreBarClass(category)}`}
          style={{ width: `${category.score}%` }}
        />
      </span>

      <span className="mt-2 text-xs tabular-nums text-ink-muted">
        {formatProximityMeta(category, showWalkTime)}
      </span>
    </>
  );
}

// Calm neutral card frame shared by the clickable result card and the static
// home-page example: category colour stays on the icon tile and selected ring.
export const categoryCardClass =
  "flex h-full w-full flex-col rounded-lg border border-line bg-surface-subtle p-3 text-left";

function CategoryCard({
  category,
  orderClass,
  selected,
  showWalkTime,
  onSelect,
}: {
  category: CategoryScore;
  orderClass: string;
  selected: boolean;
  showWalkTime: boolean;
  onSelect: () => void;
}) {
  const accent = categoryColor(category.id);
  const muted = category.weight === 0;

  return (
    <li className={orderClass}>
      <button
        type="button"
        aria-expanded={selected}
        aria-controls={detailPanelId}
        onClick={onSelect}
        className={`group focus-ring ${categoryCardClass} transition hover:bg-hover ${
          muted ? "border-dashed" : ""
        }`}
        style={
          selected
            ? {
                borderColor: accent,
                boxShadow: `0 0 0 1.5px ${accent}`,
              }
            : undefined
        }
      >
        <CategoryCardFace
          category={category}
          interactive
          selected={selected}
          showWalkTime={showWalkTime}
        />
      </button>
    </li>
  );
}

function CategoryDetail({
  category,
  group,
  onSelectPlace,
  onShowCategory,
  onViewPlaces,
  onClose,
}: {
  category: CategoryScore;
  group: PlaceGroup | undefined;
  onSelectPlace: (placeId: string) => void;
  onShowCategory: (categoryId: string) => void;
  onViewPlaces?: (categoryId: string) => void;
  onClose?: () => void;
}) {
  const accent = categoryColor(category.id);
  const band = scoreBand(category.score);
  const barClass = scoreBarClass(category);
  const closest = closestPlace(group);
  const pillars = category.pillars;

  return (
    <div
      className="rounded-lg border border-line border-l-[3px] bg-surface-subtle px-3.5 py-3 text-xs leading-5 text-ink-soft"
      style={{ borderLeftColor: accent }}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
          <span>{category.label}</span>
          <span className="font-normal tabular-nums text-ink-muted">
            {category.score}/100
          </span>
          <span
            className={`text-xs font-medium ${
              category.weight === 0
                ? "text-ink-muted"
                : scoreBandClasses[band.band].text
            }`}
          >
            · {category.weight === 0 ? "Not counted" : band.label}
          </span>
        </p>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${category.label} breakdown`}
            className="focus-ring -mr-1 -mt-1 rounded-md p-1 text-ink-muted transition hover:bg-hover hover:text-ink print:hidden"
          >
            <CloseIcon className="size-3.5" />
          </button>
        ) : null}
      </div>

      {pillars ? (
        <>
          <div className="mt-2.5 flex h-2.5 max-w-md gap-1 overflow-hidden rounded-full">
            {pillarParts.map((part) => (
              <span
                key={part.key}
                className="overflow-hidden rounded-xs bg-score-track"
                style={{ width: `${part.max}%` }}
              >
                <span
                  className={`block h-full ${barClass} ${part.shade}`}
                  style={{
                    width: `${(pillars[part.key] / part.max) * 100}%`,
                  }}
                />
              </span>
            ))}
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 tabular-nums text-ink">
            {pillarParts.map((part) => (
              <span key={part.key} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`inline-block size-2 rounded-full ${barClass} ${part.shade}`}
                />
                <span>
                  {part.label}{" "}
                  <strong className="font-semibold">{pillars[part.key]}</strong>
                  <span className="text-ink-muted">/{part.max}</span>
                </span>
              </span>
            ))}
          </p>
        </>
      ) : null}

      <p className="mt-2">{category.explanation}</p>

      {closest ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 print:hidden">
          <span>
            Closest:{" "}
            <button
              type="button"
              onClick={() => onSelectPlace(closest.id)}
              className="focus-ring rounded font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
            >
              {closest.name}, {formatDistance(closest.distanceMeters)}
            </button>
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onShowCategory(category.id)}
            className="focus-ring rounded font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
          >
            Show these on the map
          </button>
          {onViewPlaces && category.count > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onViewPlaces(category.id)}
                className="focus-ring rounded font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
              >
                View all {category.count} places
              </button>
            </>
          ) : null}
        </p>
      ) : null}

      <p className="mt-2 text-[11px] text-ink-muted">
        Distances are straight-line estimates.{" "}
        <Link
          href="/how-it-works"
          className="underline underline-offset-2 hover:text-ink print:hidden"
        >
          How scoring works
        </Link>
      </p>
    </div>
  );
}

function SkeletonCards() {
  return (
    <ul aria-hidden="true" className={gridClass}>
      {Array.from({ length: 8 }, (_, index) => (
        <li
          key={index}
          className="space-y-2.5 rounded-lg border border-line bg-surface-subtle p-3 motion-safe:animate-pulse"
        >
          <span className="flex items-center gap-2">
            <span className="size-8 rounded-lg bg-surface-raised" />
            <span className="h-3 w-16 rounded bg-surface-raised" />
          </span>
          <span className="block h-6 w-12 rounded bg-surface-raised" />
          <span className="block h-1.5 rounded bg-surface-raised" />
          <span className="block h-2.5 w-20 rounded bg-surface-raised" />
        </li>
      ))}
    </ul>
  );
}

export function ScoreBreakdown({
  placesState,
  categoryScores,
  placeGroups,
  profile,
  onSelectPlace,
  onShowCategory,
  onViewPlaces,
}: ScoreBreakdownProps) {
  // One open category at a time. The id stays set while the panel closes so
  // its content does not vanish mid-animation.
  const [detail, setDetail] = useState<{ id: string; open: boolean } | null>(
    null,
  );

  if (placesState === "idle" || placesState === "error") {
    return null;
  }

  // Sorted by weight so switching priorities visibly reorders the cards;
  // zero-weight categories sink to the bottom with a dashed border.
  const sorted = [...categoryScores].sort((a, b) => b.weight - a.weight);
  const shownIndex = detail
    ? sorted.findIndex((category) => category.id === detail.id)
    : -1;
  const shown = shownIndex >= 0 ? sorted[shownIndex] : undefined;
  const open = Boolean(detail?.open && shown);
  const showWalkTime = profile === "carFree";

  function select(categoryId: string) {
    setDetail((current) =>
      current?.id === categoryId && current.open
        ? { id: categoryId, open: false }
        : { id: categoryId, open: true },
    );
  }

  function closeDetail() {
    setDetail((current) => (current ? { ...current, open: false } : null));
  }

  function groupFor(categoryId: string) {
    return placeGroups.find((group) => group.id === categoryId);
  }

  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">Category scores</h2>
        {placesState === "success" ? (
          <span className="text-xs text-ink-muted">
            Sorted by weight · Click to inspect
          </span>
        ) : null}
      </div>

      {placesState === "loading" ? (
        <>
          <p className="sr-only" role="status">
            Loading nearby amenities and calculating scores
          </p>
          <SkeletonCards />
        </>
      ) : null}

      {placesState === "success" ? (
        <>
          <ul className={gridClass}>
            {sorted.map((category, index) => (
              <CategoryCard
                key={category.id}
                category={category}
                orderClass={cardOrderClasses[index] ?? "order-9"}
                selected={open && detail?.id === category.id}
                showWalkTime={showWalkTime}
                onSelect={() => select(category.id)}
              />
            ))}

            {/* Animating grid rows from 0fr to 1fr expands to the content
                height without measuring it in JavaScript. Placing it inside
                the grid with CSS order anchors it directly beneath the row
                that was clicked on both 2-col and 4-col layouts. */}
            <li
              id={detailPanelId}
              inert={!open}
              className={`col-span-full grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300 print:hidden ${
                detailOrderClasses[shownIndex] ?? "order-last"
              } ${open ? "grid-rows-[1fr]" : "-my-1 grid-rows-[0fr]"}`}
            >
              <div className="overflow-hidden">
                {shown ? (
                  <CategoryDetail
                    category={shown}
                    group={groupFor(shown.id)}
                    onSelectPlace={onSelectPlace}
                    onShowCategory={onShowCategory}
                    onViewPlaces={onViewPlaces}
                    onClose={closeDetail}
                  />
                ) : null}
              </div>
            </li>
          </ul>

          {/* A printed page cannot be tapped, so print every category's
              details under the cards instead. */}
          <div className="hidden space-y-2 pt-3 print:block">
            {sorted.map((category) => (
              <CategoryDetail
                key={category.id}
                category={category}
                group={groupFor(category.id)}
                onSelectPlace={onSelectPlace}
                onShowCategory={onShowCategory}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
