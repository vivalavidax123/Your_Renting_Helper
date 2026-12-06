"use client";

import Link from "next/link";
import type { WeightPreset, WeightProfile } from "@/app/lib/categories";
import type { RequestState } from "@/app/lib/types";
import { useLoginHref } from "@/app/hooks/useLoginHref";
import { AnalystChat } from "./AnalystChat";
import { SparkleIcon } from "./icons";

const suggestedQuestions = [
  "Why did this location get this score?",
  "What would day-to-day life be like here?",
] as const;

export function LocationAnalyst({
  locationId,
  profile,
  preset,
  placesState,
  signedIn,
  sessionPending,
}: {
  locationId: string | null;
  profile: WeightProfile;
  preset: WeightPreset;
  placesState: RequestState;
  signedIn: boolean;
  sessionPending: boolean;
}) {
  const loginHref = useLoginHref();

  // Signed-out visitors see a direct sign-in prompt and sample questions
  // instead of a greyed-out disabled input box.
  if (!sessionPending && !signedIn) {
    return (
      <section className="mt-6 border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Ask about this location
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Get grounded answers from this address&apos;s scores, places, and
              commute data.
            </p>
          </div>
          <Link
            href={loginHref}
            className="focus-ring inline-flex min-h-9 shrink-0 items-center rounded-lg bg-action px-3.5 text-xs font-semibold text-action-ink transition hover:bg-action-hover"
          >
            Sign in to ask
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestedQuestions.map((question) => (
            <span
              key={question}
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line px-2.5 py-1 text-xs text-ink-muted"
            >
              <SparkleIcon className="size-3.5 text-ink-faint" />
              &ldquo;{question}&rdquo;
            </span>
          ))}
        </div>
      </section>
    );
  }

  const available =
    !sessionPending &&
    signedIn &&
    placesState === "success" &&
    locationId !== null;
  const unavailableMessage = sessionPending
    ? "Checking sign-in status..."
    : placesState === "success" && locationId === null
      ? "This result could not be saved, so grounded analysis is unavailable. Search again to retry."
      : "Search for a location before asking the analyst.";

  return (
    <AnalystChat
      conversationKey={"location:" + locationId}
      endpoint={"/api/locations/" + locationId + "/chat"}
      profile={profile}
      preset={preset}
      available={available}
      title="Ask about this location"
      inputId="location-analyst-question"
      placeholder="Ask about daily life, or include your commute and priorities..."
      unavailablePlaceholder={unavailableMessage}
      pendingLabel="Analysing this location..."
      suggestions={suggestedQuestions}
      formMarginClassName="mt-4"
    />
  );
}
