import { describe, expect, it } from "vitest";
import {
  clampSplitWidth,
  isCategoryShown,
  estimateWalkMinutes,
  formatCompactCount,
  formatDepartureTime,
  formatEvidenceDate,
  formatDistance,
  googleMapsDirectionsUrl,
  normalizeStationName,
  normalizeText,
  parseLatLng,
  safeNextPath,
  scoreBand,
  splitWidthForKey,
  summarizeComparison,
} from "./utils";
import type { CategoryScore } from "./types";

describe("formatCompactCount", () => {
  it("keeps small counts exact and shortens thousands", () => {
    expect(formatCompactCount(950)).toBe("950");
    expect(formatCompactCount(1000)).toBe("1k");
    expect(formatCompactCount(1240)).toBe("1.2k");
    expect(formatCompactCount(14400)).toBe("14k");
  });
});

describe("estimateWalkMinutes", () => {
  it("uses 80 metres per minute and never reports zero minutes", () => {
    expect(estimateWalkMinutes(30)).toBe(1);
    expect(estimateWalkMinutes(240)).toBe(3);
    expect(estimateWalkMinutes(1200)).toBe(15);
  });
});

describe("summarizeComparison", () => {
  function scores(values: Record<string, number>): CategoryScore[] {
    return Object.entries(values).map(([id, score]) => ({
      id,
      label: id,
      score,
      weight: 1,
      detail: "",
      count: 1,
      closestDistanceMeters: 100,
      radiusMeters: 3000,
      explanation: "",
    }));
  }

  it("lists each side's two widest leads and ignores small gaps", () => {
    const a = scores({
      transport: 90,
      groceries: 80,
      food: 70,
      fitness: 40,
      health: 62,
    });
    const b = scores({
      transport: 60,
      groceries: 65,
      food: 60,
      fitness: 75,
      health: 60,
    });

    expect(summarizeComparison(a, b)).toEqual({
      aLeads: ["transport", "groceries"],
      bLeads: ["fitness"],
    });
  });
});

describe("scoreBand", () => {
  it("places each boundary score in the higher band", () => {
    expect(scoreBand(80)).toEqual({ band: "high", label: "Excellent" });
    expect(scoreBand(79)).toEqual({ band: "high", label: "Good" });
    expect(scoreBand(70)).toEqual({ band: "high", label: "Good" });
    expect(scoreBand(69)).toEqual({ band: "mid", label: "Fair" });
    expect(scoreBand(50)).toEqual({ band: "mid", label: "Fair" });
    expect(scoreBand(49)).toEqual({ band: "low", label: "Limited" });
    expect(scoreBand(0)).toEqual({ band: "low", label: "Limited" });
  });
});

// Formatters and parsers are the classic unit-test sweet spot: lots of edge
// cases, zero dependencies, and bugs here are silent (a wrong label renders
// fine, it just lies).

describe("formatDistance", () => {
  it("uses metres below one kilometre and kilometres above", () => {
    expect(formatDistance(999)).toBe("999 m");
    expect(formatDistance(1000)).toBe("1.0 km");
    expect(formatDistance(1550)).toBe("1.6 km");
  });
});

describe("parseLatLng", () => {
  it("parses query strings and JSON numbers", () => {
    expect(parseLatLng("-37.8136", "144.9631")).toEqual({
      latitude: -37.8136,
      longitude: 144.9631,
    });
    expect(parseLatLng(-37.8136, 144.9631)).toEqual({
      latitude: -37.8136,
      longitude: 144.9631,
    });
  });

  it("rejects the sneaky falsy, non-numeric and out-of-range cases", () => {
    expect(parseLatLng(null, "144.9")).toBeNull();
    expect(parseLatLng("abc", "144.9")).toBeNull();
    // Number("") is 0 in JavaScript — an empty query parameter must not
    // silently become the coordinate (0, 0) in the Gulf of Guinea.
    expect(parseLatLng("", "")).toBeNull();
    // Number("Infinity") parses but is not a usable coordinate.
    expect(parseLatLng("Infinity", "144.9")).toBeNull();
    expect(parseLatLng("91", "144.9")).toBeNull();
    expect(parseLatLng("-37.8", "-181")).toBeNull();
  });
});

describe("normalizeText", () => {
  it("lowercases, expands ampersands, and strips punctuation", () => {
    expect(normalizeText("Food & Cafés!")).toBe("food and caf s");
    expect(normalizeText("  Coles   Local  ")).toBe("coles local");
  });
});

describe("normalizeStationName", () => {
  it("reduces station names to their comparable core", () => {
    // The V/Line list and Google Places label the same station differently;
    // both must normalize to the same key or regional stations mismatch.
    expect(normalizeStationName("Tarneit Railway Station")).toBe("tarneit");
    expect(normalizeStationName("Southern Cross Station")).toBe(
      "southern cross",
    );
    expect(normalizeStationName("tarneit")).toBe("tarneit");
  });
});

describe("formatDepartureTime", () => {
  it("pads GTFS clock times", () => {
    expect(formatDepartureTime("7:05:00")).toBe("07:05");
  });

  it("keeps GTFS past-midnight times as-is", () => {
    // GTFS uses 25:10 to mean 1:10 am on the service day after midnight;
    // "fixing" it to 01:10 would move the departure to the wrong day.
    expect(formatDepartureTime("25:10:00")).toBe("25:10");
  });

  it("returns null for missing or unparseable input", () => {
    expect(formatDepartureTime(null)).toBeNull();
    expect(formatDepartureTime("not a time")).toBeNull();
  });

  // The ISO-date branch is deliberately untested here: its output goes
  // through toLocaleTimeString, which depends on the machine's locale and
  // timezone — asserting it would make the suite fail on other machines.
});

describe("safeNextPath", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNextPath("/locations/abc?profile=carOwner")).toBe(
      "/locations/abc?profile=carOwner",
    );
  });

  it("falls back to the home page for anything that could leave the site", () => {
    for (const value of [
      null,
      "",
      "https://evil.example",
      "evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
    ]) {
      expect(safeNextPath(value)).toBe("/");
    }
  });
});

describe("formatEvidenceDate", () => {
  it("shows the Melbourne calendar date in day/month order", () => {
    // 21:00 UTC on 15 October is 8:00 am on 16 October in Melbourne (AEDT).
    expect(formatEvidenceDate("2026-10-15T21:00:00.000Z")).toBe("16/10/2026");
    expect(formatEvidenceDate("2026-10-15T01:00:00.000Z")).toBe("15/10/2026");
  });
});

describe("isCategoryShown", () => {
  it("shows every category when nothing is picked", () => {
    expect(isCategoryShown(new Set(), "food")).toBe(true);
  });

  it("shows only the picked categories once something is picked", () => {
    const picked = new Set(["food", "groceries"]);
    expect(isCategoryShown(picked, "food")).toBe(true);
    expect(isCategoryShown(picked, "transport")).toBe(false);
  });
});

describe("clampSplitWidth", () => {
  it("keeps the card column and the map above their minimum widths", () => {
    expect(clampSplitWidth(200, 1600)).toBe(440);
    expect(clampSplitWidth(1500, 1600)).toBe(1120);
    expect(clampSplitWidth(700.4, 1600)).toBe(700);
  });

  it("prefers the card minimum when the window is too narrow for both", () => {
    expect(clampSplitWidth(600, 700)).toBe(440);
  });
});

describe("splitWidthForKey", () => {
  it("moves the divider in small or large steps", () => {
    expect(splitWidthForKey("ArrowLeft", false, 800, 1600)).toBe(784);
    expect(splitWidthForKey("ArrowRight", true, 800, 1600)).toBe(864);
  });

  it("jumps to the limits, resets on Enter and ignores other keys", () => {
    expect(splitWidthForKey("Home", false, 800, 1600)).toBe(440);
    expect(splitWidthForKey("End", false, 800, 1600)).toBe(1120);
    expect(splitWidthForKey("Enter", false, 800, 1600)).toBe("reset");
    expect(splitWidthForKey("a", false, 800, 1600)).toBeNull();
  });
});

describe("googleMapsDirectionsUrl", () => {
  const boxHill = { latitude: -37.8189, longitude: 145.1219 };

  it("leaves at 8 am Melbourne daylight time, written as wall-clock seconds", () => {
    // 08:00 AEDT on Tue 8 Dec 2026 is 21:00 UTC the day before.
    const url = googleMapsDirectionsUrl(
      boxHill,
      "transit",
      "2026-12-07T21:00:00.000Z",
    );
    const eightAmAsUtc = Date.UTC(2026, 11, 8, 8) / 1000;

    expect(url).toBe(
      `https://www.google.com/maps/dir/-37.8189,145.1219/Melbourne%20Town%20Hall%2C%20Melbourne%20VIC%203000/data=!4m6!4m5!2m3!6e0!7e2!8j${eightAmAsUtc}!3e3`,
    );
  });

  it("leaves at 8 am Melbourne standard time and drives avoiding tolls", () => {
    // 08:00 AEST on Tue 11 Aug 2026 is 22:00 UTC the day before.
    const url = googleMapsDirectionsUrl(
      boxHill,
      "drive",
      "2026-08-10T22:00:00.000Z",
    );

    expect(url).toContain(
      `data=!4m7!4m6!2m4!2b1!6e0!7e2!8j${Date.UTC(2026, 7, 11, 8) / 1000}!3e0`,
    );
  });
});
