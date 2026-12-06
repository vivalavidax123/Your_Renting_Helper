"use client";

import { useEffect, useState } from "react";
import { isJsonRecord, readApiResult } from "@/app/lib/api";
import type { CbdTravel, GeocodeLocation, RequestState } from "@/app/lib/types";
import { formatDistance, googleMapsDirectionsUrl } from "@/app/lib/utils";
import { MethodNotes } from "./MethodNotes";

function isCbdTravelPayload(value: Record<string, unknown>) {
  const travel = value.travel;

  return (
    isJsonRecord(travel) &&
    typeof travel.distanceMeters === "number" &&
    (typeof travel.driveMinutes === "number" || travel.driveMinutes === null) &&
    (typeof travel.driveMinutesNoTraffic === "number" ||
      travel.driveMinutesNoTraffic === null) &&
    (typeof travel.driveMinutesWithTolls === "number" ||
      travel.driveMinutesWithTolls === null) &&
    (typeof travel.transitMinutes === "number" ||
      travel.transitMinutes === null) &&
    typeof travel.departureTime === "string" &&
    (typeof travel.warning === "string" || travel.warning === null)
  );
}

function formatMinutes(value: number | null) {
  if (value === null) return "Unavailable";

  const hours = Math.floor(value / 60);
  const minutes = value % 60;

  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`;
}

const tileClass = "block rounded-lg bg-surface-subtle p-3";

// One travel time. When the time is known, the tile opens the same trip in
// Google Maps, leaving at the weekday 8 am the time was calculated for.
function TravelTile({
  label,
  minutes,
  notes = [],
  href,
}: {
  label: string;
  minutes: number | null;
  notes?: string[];
  href: string;
}) {
  const body = (
    <>
      <span className="block text-xs text-ink-muted">{label}</span>
      <span className="mt-1 block text-2xl font-semibold text-ink">
        {formatMinutes(minutes)}
      </span>
      {notes.map((note) => (
        <span key={note} className="mt-0.5 block text-xs text-ink-muted">
          {note}
        </span>
      ))}
    </>
  );

  if (minutes === null) {
    return <div className={tileClass}>{body}</div>;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`${label}: ${formatMinutes(minutes)}. Open this trip in Google Maps (new tab)`}
      className={`${tileClass} group transition-colors hover:bg-hover`}
    >
      {body}
      <span className="mt-2 block text-xs font-medium text-ink-soft underline-offset-2 group-hover:underline">
        Open in Google Maps ↗
      </span>
    </a>
  );
}

export function CbdTravelCard({ location }: { location: GeocodeLocation }) {
  const [state, setState] = useState<RequestState>("loading");
  const [travel, setTravel] = useState<CbdTravel | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadTravel() {
      setState("loading");
      setError("");

      try {
        const query = new URLSearchParams({
          lat: String(location.latitude),
          lng: String(location.longitude),
        });
        const response = await fetch(`/api/cbd-travel?${query}`, {
          signal: controller.signal,
        });
        const data = await readApiResult<{ travel: CbdTravel }>(
          response,
          isCbdTravelPayload,
        );

        if (controller.signal.aborted) return;

        if (!response.ok || !data.ok) {
          setState("error");
          setError(data.ok ? "Travel estimate is unavailable." : data.error);
          return;
        }

        setTravel(data.travel);
        setState("success");
      } catch {
        if (!controller.signal.aborted) {
          setState("error");
          setError("Travel estimate is unavailable.");
        }
      }
    }

    void loadTravel();
    return () => controller.abort();
  }, [location]);

  return (
    <div className="h-full rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-base font-semibold text-ink">
        Commute to Melbourne CBD
      </h2>

      {state === "loading" ? (
        <p className="mt-4 text-sm font-medium text-ink-soft">
          Calculating CBD travel…
        </p>
      ) : null}

      {state === "error" ? (
        <p className="mt-4 rounded-lg border border-danger-line bg-danger-soft px-3 py-2.5 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}

      {state === "success" && travel ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <TravelTile
              label="Public transport"
              minutes={travel.transitMinutes}
              href={googleMapsDirectionsUrl(
                location,
                "transit",
                travel.departureTime,
              )}
            />
            <TravelTile
              label="Driving, no tolls"
              minutes={travel.driveMinutes}
              notes={[
                travel.driveMinutesNoTraffic !== null
                  ? `${formatMinutes(travel.driveMinutesNoTraffic)} without traffic`
                  : null,
                travel.driveMinutesWithTolls !== null
                  ? `With tolls: ${formatMinutes(travel.driveMinutesWithTolls)}`
                  : null,
              ].filter((note): note is string => note !== null)}
              href={googleMapsDirectionsUrl(
                location,
                "drive",
                travel.departureTime,
              )}
            />
          </div>
          <p className="mt-3 text-sm text-ink-soft">
            Leaving 8 am on a weekday, with typical traffic.{" "}
            {formatDistance(travel.distanceMeters)} in a straight line to Town
            Hall.
          </p>
          {travel.warning ? (
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              {travel.warning}
            </p>
          ) : null}
          {travel.driveMinutes !== null || travel.transitMinutes !== null ? (
            <p className="mt-2 text-xs leading-5 text-ink-muted">
              Data: Google Maps.
            </p>
          ) : null}
          <MethodNotes>
            <li>
              Both trips leave at 8:00 am Melbourne time on a weekday. Public
              transport uses the usual timetable.
            </li>
            <li>
              Driving avoids toll roads and uses Google&apos;s typical traffic
              for that time; &ldquo;without traffic&rdquo; is the same route on
              empty roads.
            </li>
            <li>
              &ldquo;With tolls&rdquo; appears only when a route using toll
              roads is quicker. Toll prices are not shown.
            </li>
            <li>Both times are rounded to the nearest 5 minutes.</li>
            <li>Actual trips vary.</li>
          </MethodNotes>
        </>
      ) : null}
    </div>
  );
}
