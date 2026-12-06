import "server-only";

import { getDistanceMeters } from "@/app/lib/scoring";
import type { CbdTravel } from "@/app/lib/types";

const melbourneCbd = {
  // Melbourne Town Hall is a stable, recognisable centre point for the CBD.
  latitude: -37.8148,
  longitude: 144.9632,
};

type GoogleRoutesResponse = {
  routes?: Array<{
    duration?: string;
    staticDuration?: string;
  }>;
  error?: { message?: string };
};

function durationToNearestFiveMinutes(value: string | undefined) {
  const seconds = value?.match(/^([0-9.]+)s$/)?.[1];

  if (!seconds) {
    return null;
  }

  return Math.max(5, Math.round(Number(seconds) / (5 * 60)) * 5);
}

const melbourneTimeZone = "Australia/Melbourne";

// Tuesday avoids the different timetables and traffic seen on weekends, and
// 08:00 is a typical morning-peak departure for both driving and transit.
// Work in Melbourne calendar parts first, then convert that local 08:00 to
// UTC so daylight-saving time is handled correctly by the Routes request.
export function getNextTypicalDeparture(now = new Date()) {
  const localParts = new Intl.DateTimeFormat("en-AU", {
    timeZone: melbourneTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    localParts.find((entry) => entry.type === type)?.value ?? "";
  const weekdayIndex: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const currentWeekday = weekdayIndex[part("weekday")];
  const currentMinutes = Number(part("hour")) * 60 + Number(part("minute"));
  let daysAhead = (2 - currentWeekday + 7) % 7;

  if (daysAhead === 0 && currentMinutes >= 8 * 60) {
    daysAhead = 7;
  }

  const localEightAsUtc = Date.UTC(
    Number(part("year")),
    Number(part("month")) - 1,
    Number(part("day")) + daysAhead,
    8,
  );
  const offsetLabel = new Intl.DateTimeFormat("en-AU", {
    timeZone: melbourneTimeZone,
    timeZoneName: "longOffset",
  })
    .formatToParts(new Date(localEightAsUtc))
    .find((entry) => entry.type === "timeZoneName")?.value;
  const offset = offsetLabel?.match(/^GMT([+-])(\d{2}):(\d{2})$/);

  if (!offset) {
    throw new Error("Could not determine the Melbourne time-zone offset.");
  }

  const offsetMinutes =
    (offset[1] === "+" ? 1 : -1) * (Number(offset[2]) * 60 + Number(offset[3]));

  return new Date(localEightAsUtc - offsetMinutes * 60 * 1000);
}

// Both travel modes use the same Google Routes endpoint; only the request
// body and the response fields differ. The field mask asks Google for just
// those fields, which keeps responses small and avoids higher billing tiers.
async function requestGoogleRoute({
  apiKey,
  latitude,
  longitude,
  fieldMask,
  body,
}: {
  apiKey: string;
  latitude: number;
  longitude: number;
  fieldMask: string;
  body: Record<string, unknown>;
}) {
  const response = await fetch(
    "https://routes.googleapis.com/directions/v2:computeRoutes",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": fieldMask,
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude, longitude } } },
        destination: { location: { latLng: melbourneCbd } },
        ...body,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    },
  );
  const data = (await response.json()) as GoogleRoutesResponse;

  if (!response.ok) {
    throw new Error(data.error?.message ?? "Google Routes request failed.");
  }

  return data.routes?.[0];
}

async function fetchDrivingMinutes(
  apiKey: string,
  latitude: number,
  longitude: number,
  departureTime: Date,
) {
  // TRAFFIC_AWARE_OPTIMAL uses Google's typical traffic for the departure
  // time. The main time avoids toll roads; staticDuration is that same route
  // without traffic. A second request allows tolls, so the card can show the
  // toll route when it is faster. (Toll prices would need Google's most
  // expensive billing tier, so they are not requested.)
  const request = (avoidTolls: boolean) =>
    requestGoogleRoute({
      apiKey,
      latitude,
      longitude,
      fieldMask: avoidTolls
        ? "routes.duration,routes.staticDuration"
        : "routes.duration",
      body: {
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_AWARE_OPTIMAL",
        departureTime: departureTime.toISOString(),
        ...(avoidTolls ? { routeModifiers: { avoidTolls: true } } : {}),
      },
    });
  const [noTolls, withTolls] = await Promise.allSettled([
    request(true),
    request(false),
  ]);

  if (noTolls.status === "rejected") {
    throw noTolls.reason;
  }

  if (withTolls.status === "rejected") {
    console.error("CBD toll route failed:", withTolls.reason);
  }

  const withTraffic = durationToNearestFiveMinutes(noTolls.value?.duration);
  const tollMinutes =
    withTolls.status === "fulfilled"
      ? durationToNearestFiveMinutes(withTolls.value?.duration)
      : null;

  return {
    withTraffic,
    noTraffic: durationToNearestFiveMinutes(noTolls.value?.staticDuration),
    // Only worth showing when the toll route is actually quicker.
    withTolls:
      tollMinutes !== null && withTraffic !== null && tollMinutes < withTraffic
        ? tollMinutes
        : null,
  };
}

async function fetchTransitMinutes(
  apiKey: string,
  latitude: number,
  longitude: number,
  departureTime: Date,
) {
  const route = await requestGoogleRoute({
    apiKey,
    latitude,
    longitude,
    fieldMask: "routes.duration",
    body: {
      travelMode: "TRANSIT",
      departureTime: departureTime.toISOString(),
    },
  });

  return durationToNearestFiveMinutes(route?.duration);
}

export async function getCbdTravel(
  latitude: number,
  longitude: number,
): Promise<CbdTravel> {
  const distanceMeters = getDistanceMeters(
    { latitude, longitude },
    melbourneCbd,
  );
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  const departureTime = getNextTypicalDeparture();

  if (!apiKey) {
    // The key name goes to the server log only; visitors get a plain message.
    console.error("CBD travel times need GOOGLE_MAPS_API_KEY.");
    return {
      distanceMeters,
      driveMinutes: null,
      driveMinutesNoTraffic: null,
      driveMinutesWithTolls: null,
      transitMinutes: null,
      departureTime: departureTime.toISOString(),
      warning: "Travel times are unavailable right now.",
    };
  }

  const [drive, transit] = await Promise.allSettled([
    fetchDrivingMinutes(apiKey, latitude, longitude, departureTime),
    fetchTransitMinutes(apiKey, latitude, longitude, departureTime),
  ]);
  const driveTimes = drive.status === "fulfilled" ? drive.value : null;
  const driveMinutes = driveTimes?.withTraffic ?? null;
  const transitMinutes = transit.status === "fulfilled" ? transit.value : null;

  if (drive.status === "rejected") {
    console.error("CBD driving route failed:", drive.reason);
  }

  if (transit.status === "rejected") {
    console.error("CBD transit route failed:", transit.reason);
  }

  // No fallback to a no-traffic estimate: at 8 am it would be far too low.
  const warning =
    driveMinutes === null && transitMinutes === null
      ? "Travel times are unavailable right now."
      : driveMinutes === null || transitMinutes === null
        ? "Some travel times are temporarily unavailable."
        : null;

  return {
    distanceMeters,
    driveMinutes,
    driveMinutesNoTraffic: driveTimes?.noTraffic ?? null,
    driveMinutesWithTolls: driveTimes?.withTolls ?? null,
    transitMinutes,
    departureTime: departureTime.toISOString(),
    warning,
  };
}
