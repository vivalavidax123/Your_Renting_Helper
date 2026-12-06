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

type RouteKind = "noTolls" | "tolls" | "transit";

function routeKind(init: RequestInit | undefined): RouteKind {
  const body = readRequest(init).body as RoutesRequest & {
    routeModifiers?: { avoidTolls?: boolean };
  };

  if (body.travelMode === "TRANSIT") return "transit";
  return body.routeModifiers?.avoidTolls ? "noTolls" : "tolls";
}

// Answers each Routes request by what it asks for, not by call order.
function mockRoutes(responses: Record<RouteKind, () => Response>) {
  return vi.fn((_url: string, init?: RequestInit) =>
    Promise.resolve(responses[routeKind(init)]()),
  );
}

const json =
  (value: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(value), { status });

describe("getCbdTravel", () => {
  it("returns direct distance plus peak driving and transit minutes", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "google-key");
    const fetchMock = mockRoutes({
      noTolls: json({
        routes: [{ duration: "3690s", staticDuration: "2418s" }],
      }),
      tolls: json({ routes: [{ duration: "3066s" }] }),
      transit: json({ routes: [{ duration: "2800s" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await getCbdTravel(-37.9, 145.0);

    expect(result.distanceMeters).toBeGreaterThan(0);
    expect(result.driveMinutes).toBe(60);
    expect(result.driveMinutesNoTraffic).toBe(40);
    expect(result.driveMinutesWithTolls).toBe(50);
    expect(result.transitMinutes).toBe(45);
    expect(result.warning).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);

    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).toBe(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
      );
      expect(init).toMatchObject({ cache: "no-store" });
    }

    const requests = Object.fromEntries(
      fetchMock.mock.calls.map(([, init]) => [
        routeKind(init),
        readRequest(init),
      ]),
    ) as Record<RouteKind, ReturnType<typeof readRequest>>;

    expect(requests.noTolls.body.travelMode).toBe("DRIVE");
    expect(requests.noTolls.body.routingPreference).toBe(
      "TRAFFIC_AWARE_OPTIMAL",
    );
    expect(requests.noTolls.fieldMask).toBe(
      "routes.duration,routes.staticDuration",
    );
    expect(requests.tolls.body.routingPreference).toBe("TRAFFIC_AWARE_OPTIMAL");
    expect(requests.tolls.fieldMask).toBe("routes.duration");
    expect(requests.transit.fieldMask).toBe("routes.duration");

    // Every request leaves at the same weekday 08:00 so they can be compared.
    expect(requests.noTolls.body.departureTime).toMatch(/T\d{2}:00:00\.000Z$/);
    expect(requests.tolls.body.departureTime).toBe(
      requests.noTolls.body.departureTime,
    );
    expect(requests.transit.body.departureTime).toBe(
      requests.noTolls.body.departureTime,
    );
    // The card's Google Maps links reuse the same departure.
    expect(result.departureTime).toBe(requests.noTolls.body.departureTime);
  });

  it("hides the toll time when tolls save nothing or the toll request fails", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "google-key");
    const sameRoute = json({
      routes: [{ duration: "2850s", staticDuration: "2004s" }],
    });
    vi.stubGlobal(
      "fetch",
      mockRoutes({
        noTolls: sameRoute,
        tolls: sameRoute,
        transit: json({ routes: [{ duration: "2800s" }] }),
      }),
    );

    expect((await getCbdTravel(-37.9, 145.0)).driveMinutesWithTolls).toBeNull();

    vi.stubGlobal(
      "fetch",
      mockRoutes({
        noTolls: sameRoute,
        tolls: json({ error: { message: "Denied" } }, 403),
        transit: json({ routes: [{ duration: "2800s" }] }),
      }),
    );
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await getCbdTravel(-37.9, 145.0);

    expect(result.driveMinutes).toBe(50);
    expect(result.driveMinutesWithTolls).toBeNull();
    expect(result.warning).toBeNull();
    expect(logError).toHaveBeenCalledWith(
      "CBD toll route failed:",
      expect.any(Error),
    );
    logError.mockRestore();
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
    expect(result.driveMinutesWithTolls).toBeNull();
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
    const denied = json({ error: { message: "Denied" } }, 403);
    vi.stubGlobal(
      "fetch",
      mockRoutes({
        noTolls: denied,
        tolls: denied,
        transit: json({ routes: [{ duration: "2000s" }] }),
      }),
    );
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await getCbdTravel(-37.9, 145.0);

    expect(result.driveMinutes).toBeNull();
    expect(result.driveMinutesNoTraffic).toBeNull();
    expect(result.driveMinutesWithTolls).toBeNull();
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
