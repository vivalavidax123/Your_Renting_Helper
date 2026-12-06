import { afterEach, describe, expect, it, vi } from "vitest";
import { getCbdTravel, getNextTypicalDeparture } from "./cbdTravel";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type RoutesRequest = {
  travelMode?: string;
  routingPreference?: string;
  departureTime?: string;
};

function readRequest(init: RequestInit | undefined) {
  return {
    body: JSON.parse(String(init?.body)) as RoutesRequest,
    fieldMask: (init?.headers as Record<string, string>)["X-Goog-FieldMask"],
  };
}

describe("getCbdTravel", () => {
  it("returns direct distance plus peak driving and transit minutes", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "google-key");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            routes: [{ duration: "2850s", staticDuration: "2004s" }],
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ routes: [{ duration: "2800s" }] })),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getCbdTravel(-37.9, 145.0);

    expect(result.distanceMeters).toBeGreaterThan(0);
    expect(result.driveMinutes).toBe(50);
    expect(result.driveMinutesNoTraffic).toBe(35);
    expect(result.transitMinutes).toBe(45);
    expect(result.warning).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).toBe(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
      );
      expect(init).toMatchObject({ cache: "no-store" });
    }

    const drive = readRequest(fetchMock.mock.calls[0][1]);
    expect(drive.body.travelMode).toBe("DRIVE");
    expect(drive.body.routingPreference).toBe("TRAFFIC_AWARE_OPTIMAL");
    expect(drive.fieldMask).toBe("routes.duration,routes.staticDuration");

    const transit = readRequest(fetchMock.mock.calls[1][1]);
    expect(transit.body.travelMode).toBe("TRANSIT");
    expect(transit.fieldMask).toBe("routes.duration");

    // Both modes leave at the same weekday 08:00 so they can be compared.
    expect(drive.body.departureTime).toMatch(/T\d{2}:00:00\.000Z$/);
    expect(drive.body.departureTime).toBe(transit.body.departureTime);
    // The card's Google Maps links reuse the same departure.
    expect(result.departureTime).toBe(drive.body.departureTime);
  });

  it("still returns distance when the Google key is missing", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await getCbdTravel(-37.9, 145.0);

    expect(result.distanceMeters).toBeGreaterThan(0);
    expect(result.driveMinutes).toBeNull();
    expect(result.driveMinutesNoTraffic).toBeNull();
    expect(result.transitMinutes).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    // Visitors never see environment variable names; the server log does.
    expect(result.warning).toBe("Travel times are unavailable right now.");
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining("GOOGLE_MAPS_API_KEY"),
    );
    logError.mockRestore();
  });

  it("keeps transit time when the driving request fails", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "google-key");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ error: { message: "Denied" } }), {
            status: 403,
          }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ routes: [{ duration: "2000s" }] })),
        ),
    );
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await getCbdTravel(-37.9, 145.0);

    expect(result.driveMinutes).toBeNull();
    expect(result.driveMinutesNoTraffic).toBeNull();
    expect(result.transitMinutes).toBe(35);
    expect(result.warning).toBe(
      "Some travel times are temporarily unavailable.",
    );
    expect(logError).toHaveBeenCalledWith(
      "CBD driving route failed:",
      expect.any(Error),
    );
    logError.mockRestore();
  });
});

describe("getNextTypicalDeparture", () => {
  it("uses 8am Tuesday in Melbourne standard time", () => {
    const departure = getNextTypicalDeparture(
      new Date("2026-08-10T00:00:00.000Z"),
    );

    expect(departure.toISOString()).toBe("2026-08-10T22:00:00.000Z");
  });

  it("uses 8am Tuesday in Melbourne daylight-saving time", () => {
    const departure = getNextTypicalDeparture(
      new Date("2026-12-07T00:00:00.000Z"),
    );

    expect(departure.toISOString()).toBe("2026-12-07T21:00:00.000Z");
  });
});
