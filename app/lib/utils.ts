import type { CategoryScore, NearbyPlace, PlaceGroup } from "./types";

export function formatDistance(distanceMeters: number) {
  return distanceMeters < 1000
    ? `${distanceMeters} m`
    : `${(distanceMeters / 1000).toFixed(1)} km`;
}

// Evidence dates are shown in Australian day/month order everywhere, whatever
// the browser locale, so the same date never reads differently across pages.
// The fixed Melbourne time zone keeps server and browser output identical and
// matches the renter's calendar day (a UTC date is a day behind before ~10am).
export function formatEvidenceDate(value: string) {
  return new Date(value).toLocaleDateString("en-AU", {
    timeZone: "Australia/Melbourne",
  });
}

export function formatRadius(radiusMeters: number) {
  return radiusMeters < 1000
    ? `${radiusMeters} m`
    : `${radiusMeters / 1000} km`;
}

export function formatReviewSummary(place: NearbyPlace) {
  if (place.userRatingCount === 0) {
    return "No reviews";
  }

  const rating =
    place.rating === null ? "" : `${place.rating.toFixed(1)} rating, `;
  const reviewLabel = place.userRatingCount === 1 ? "review" : "reviews";

  return `${rating}${place.userRatingCount.toLocaleString()} ${reviewLabel}`;
}

// Compact review counts for dense rows: 950, 1.2k, 14k.
export function formatCompactCount(count: number) {
  if (count < 1000) {
    return String(count);
  }

  const thousands = count / 1000;

  return thousands < 10
    ? `${thousands.toFixed(1).replace(/\.0$/, "")}k`
    : `${Math.round(thousands)}k`;
}

// Straight-line walking estimate at 80 metres per minute, never below one
// minute. Shared by the place rows and the map popups.
export function estimateWalkMinutes(distanceMeters: number) {
  return Math.max(1, Math.round(distanceMeters / 80));
}

export type ScoreBand = "high" | "mid" | "low";

// One rule for how a 0-100 score reads everywhere it is shown, so a 72 is
// the same colour and word in the header, the bars and the comparison.
export function scoreBand(score: number): { band: ScoreBand; label: string } {
  if (score >= 80) return { band: "high", label: "Excellent" };
  if (score >= 70) return { band: "high", label: "Good" };
  if (score >= 50) return { band: "mid", label: "Fair" };
  return { band: "low", label: "Limited" };
}

// Full class names (not built from strings) so Tailwind generates them.
export const scoreBandClasses: Record<
  ScoreBand,
  { text: string; bg: string; stroke: string }
> = {
  high: {
    text: "text-score-high",
    bg: "bg-score-high",
    stroke: "stroke-score-high",
  },
  mid: {
    text: "text-score-mid",
    bg: "bg-score-mid",
    stroke: "stroke-score-mid",
  },
  low: {
    text: "text-score-low",
    bg: "bg-score-low",
    stroke: "stroke-score-low",
  },
};

// The (up to) two categories where each side leads by the widest margin,
// ignoring leads under 5 points. Drives the one-line comparison summary.
export function summarizeComparison(a: CategoryScore[], b: CategoryScore[]) {
  const differences = a.flatMap((scoreA) => {
    const scoreB = b.find((candidate) => candidate.id === scoreA.id);

    return scoreB
      ? [{ label: scoreA.label, difference: scoreA.score - scoreB.score }]
      : [];
  });
  const leaders = (direction: 1 | -1) =>
    differences
      .filter((entry) => entry.difference * direction >= 5)
      .sort((x, y) => (y.difference - x.difference) * direction)
      .slice(0, 2)
      .map((entry) => entry.label);

  return { aLeads: leaders(1), bLeads: leaders(-1) };
}

// One line saying what was searched for a category, shown under its list.
export function formatSearchScope(group: PlaceGroup) {
  if (group.id === "transport") {
    return "bus stops within 1 km or closest found + nearest stations";
  }

  return `${group.places.length} found within ${formatRadius(group.radiusMeters)}`;
}

export function formatPlaceType(primaryType: string) {
  return primaryType.replaceAll("_", " ");
}

export function formatDepartureTime(value: string | null) {
  if (!value) {
    return null;
  }

  const gtfsTime = value.match(/^(\d{1,2}):(\d{2})/);

  if (gtfsTime) {
    return `${gtfsTime[1].padStart(2, "0")}:${gtfsTime[2]}`;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toCoordinate(value: unknown) {
  // Number("") is 0, so an empty query value must not become a coordinate.
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;

  return Number.isFinite(parsed) ? parsed : null;
}

// Reads a latitude and longitude from a query string ("-37.81") or a JSON
// body (-37.81). Returns null unless both are finite numbers in range.
export function parseLatLng(lat: unknown, lng: unknown) {
  const latitude = toCoordinate(lat);
  const longitude = toCoordinate(lng);

  if (
    latitude === null ||
    longitude === null ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

export function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replaceAll("&", "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeStationName(value: string) {
  return normalizeText(value)
    .replace(/\b(railway|train|metro|v line|vline)\b/g, " ")
    .replace(/\bstation\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// The page to return to after sign-in, from ?next=. Only same-site paths are
// allowed: browsers read "//host" and "/\host" as another site (and drop tabs
// and newlines first), so accepting those would turn ?next= into an open
// redirect that sends a freshly signed-in user to someone else's page.
export function safeNextPath(value: string | null) {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u001f]/.test(value)
  ) {
    return "/";
  }

  return value;
}

// Category chips on the map and the places list share one selection. An
// empty selection means "nothing picked", so every category is shown.
export function isCategoryShown(selected: Set<string>, categoryId: string) {
  return selected.size === 0 || selected.has(categoryId);
}

// The desktop split view: the card column can be dragged between these
// limits. Both are in CSS pixels; the map keeps at least mapMinWidth.
export const splitLimits = { cardMinWidth: 440, mapMinWidth: 480 };

export function clampSplitWidth(width: number, containerWidth: number) {
  const max = Math.max(
    splitLimits.cardMinWidth,
    containerWidth - splitLimits.mapMinWidth,
  );
  return Math.round(Math.min(Math.max(width, splitLimits.cardMinWidth), max));
}

// Keyboard control for the split divider (the WAI-ARIA "window splitter"
// pattern). Returns the new card-column width, "reset" to go back to the
// default layout, or null for keys the divider does not handle.
export function splitWidthForKey(
  key: string,
  shiftKey: boolean,
  width: number,
  containerWidth: number,
): number | "reset" | null {
  const step = shiftKey ? 64 : 16;

  switch (key) {
    case "ArrowLeft":
      return clampSplitWidth(width - step, containerWidth);
    case "ArrowRight":
      return clampSplitWidth(width + step, containerWidth);
    case "Home":
      return clampSplitWidth(0, containerWidth);
    case "End":
      return clampSplitWidth(Infinity, containerWidth);
    case "Enter":
      return "reset";
    default:
      return null;
  }
}

// Seconds since 1970 for the Melbourne wall-clock time of `value`, written as
// if it were UTC. Google Maps directions links store their departure time this
// way (08:00 local is "08:00 UTC"), so daylight saving needs no extra rule.
function melbourneWallClockSeconds(value: Date) {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((entry) => entry.type === type)?.value);

  return (
    Date.UTC(
      part("year"),
      part("month") - 1,
      part("day"),
      part("hour"),
      part("minute"),
    ) / 1000
  );
}

// Opens Google Maps directions to Melbourne Town Hall, leaving at the same
// time the card's travel times were calculated for. The official Maps URLs
// format (api=1) has no departure time, so this uses the path and `data=`
// format the Google Maps website itself uses. It is undocumented: if Google
// changes it, the link still opens the same route, just leaving now.
export function googleMapsDirectionsUrl(
  origin: { latitude: number; longitude: number },
  mode: "transit" | "drive",
  departureTime: string,
) {
  const destination = encodeURIComponent(
    "Melbourne Town Hall, Melbourne VIC 3000",
  );
  const seconds = melbourneWallClockSeconds(new Date(departureTime));
  // !6e0 = "depart at", !8j = the time, !3e = travel mode (0 drive, 3
  // transit). Driving adds !2b1 ("avoid tolls") to match the card's main
  // driving time; the !4m/!2m counts give how many parts follow.
  const options =
    mode === "transit"
      ? `!4m6!4m5!2m3!6e0!7e2!8j${seconds}!3e3`
      : `!4m7!4m6!2m4!2b1!6e0!7e2!8j${seconds}!3e0`;

  return `https://www.google.com/maps/dir/${origin.latitude},${origin.longitude}/${destination}/data=${options}`;
}
