"use client";

/**
 * What is happening to the files right now, in plain words, with the real
 * counts the pipeline streams back. Redirects into /workspace once
 * the job reaches a terminal state.
 */

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getMigrationJob } from "@/lib/api";
import type { StageId, StageProgressMap } from "@/lib/api";
import { CockpitHeader } from "@/components/cockpit/cockpit-header";
import { formatCount } from "@/components/ui/format";

const TERMINAL_STATUSES = new Set(["completed", "failed"]);
// Safety net: if the server process running the pipeline gets killed by
// the platform's function timeout mid-run, our own server-side error
// handling never gets a chance to mark the job "failed" -- there's
// nothing to catch. Stop polling and show a real error instead of
// spinning forever once this much time has passed.
const MAX_WAIT_MS = 8 * 60 * 1000;

type Counts = StageProgressMap;

const STEPS: Array<{ id: StageId; label: string; result: (p: Counts) => string }> = [
  { id: "intake", label: "Read your files", result: (p) => `${formatCount(p.intake.processed)} rows` },
  { id: "normalize", label: "Tidy names, phones and dates", result: () => "" },
  {
    id: "resolve",
    label: "Merge duplicate customers",
    result: (p) => `${formatCount(Math.max(0, p.normalize.processed - p.resolve.processed))} merged`,
  },
  { id: "map", label: "Match service codes", result: (p) => `${formatCount(p.map.processed)} agreements` },
  { id: "validate", label: "Look for gaps", result: (p) => `${formatCount(p.review.processed)} to check` },
  { id: "commit", label: "Save your records", result: () => "" },
];

export function ProcessingView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const jobId = searchParams.get("job");
  const [progress, setProgress] = useState<Counts | null>(null);
  const [failedToStart, setFailedToStart] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let misses = 0;
    const startedAt = Date.now();

    const poll = async () => {
      if (Date.now() - startedAt > MAX_WAIT_MS) {
        setFailedToStart(true);
        return;
      }

      const job = await getMigrationJob(jobId);
      if (cancelled) return;

      if (job === null) {
        misses += 1;
        if (misses >= 5) {
          setFailedToStart(true);
          return;
        }
        timer = setTimeout(poll, 1500);
        return;
      }
      misses = 0;

      if (job.stageProgress) setProgress(job.stageProgress);

      if (TERMINAL_STATUSES.has(job.status)) {
        router.push(`/workspace?job=${jobId}`);
        return;
      }
      timer = setTimeout(poll, 1500);
    };
    void poll();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [jobId, router]);

  // The review stage has no line of its own: its count belongs to "Look for gaps".
  const current = STEPS.findIndex((step) => progress?.[step.id].phase !== "done");

  if (!jobId || failedToStart) {
    return (
      <div>
        <CockpitHeader />
        <main className="progress">
          <h1>We couldn&apos;t bring your records in</h1>
          <p className="mt-2 mb-6">Your files are unchanged. Add them again to retry.</p>
          <button className="btn" onClick={() => router.push("/migrate")}>
            Add your files
          </button>
        </main>
      </div>
    );
  }

  return (
    <div>
      <CockpitHeader />
      <main className="progress">
        <h1>Bringing your records in</h1>
        <ol aria-live="polite">
          {STEPS.map((step, i) => {
            const phase = current === -1 || i < current ? "done" : i === current ? "active" : "waiting";
            return (
              <li key={step.id} data-phase={phase}>
                <i aria-hidden />
                {step.label}
                <span>{phase === "done" && progress ? step.result(progress) : ""}</span>
              </li>
            );
          })}
        </ol>
      </main>
    </div>
  );
}
