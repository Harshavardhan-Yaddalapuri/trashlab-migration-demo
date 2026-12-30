"use client";

/** One unknown service code is one question, however many agreements carry it. */

import { useState } from "react";
import { formatCount } from "@/components/ui/format";
import { setServiceCode } from "@/lib/api";
import { FREQUENCY_OPTIONS, SERVICE_OPTIONS } from "@/components/workspace/entity-config";

interface ServiceCodeFormProps {
  jobId: string;
  code: string;
  open: number;
  onSaved: () => void;
}

export function ServiceCodeForm({ jobId, code, open, onSaved }: ServiceCodeFormProps) {
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  if (open === 0) {
    return (
      <section className="meaning done" role="status">
        <h2>{code} is sorted</h2>
        <p>Nothing left to check for this code.</p>
      </section>
    );
  }

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setState("saving");
    const updated = await setServiceCode(jobId, {
      code,
      lineOfBusiness: String(data.get("service")),
      sizeYards: Number(data.get("size")),
      frequency: String(data.get("frequency")),
    });
    setState(updated === null ? "failed" : "idle");
    if (updated !== null) onSaved();
  };

  return (
    <section className="meaning">
      <h2>What does {code} mean?</h2>
      <p>
        {formatCount(open)} {open === 1 ? "agreement uses" : "agreements use"} this code. Answer once for all of them.
      </p>
      <form onSubmit={(e) => void save(e)}>
        <label>
          Service
          <select name="service" required defaultValue="">
            <option value="" disabled>
              Choose
            </option>
            {SERVICE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Size (yards)
          <input name="size" type="number" min={1} max={60} step={1} required />
        </label>
        <label>
          Pickup
          <select name="frequency" required defaultValue="weekly">
            {FREQUENCY_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" disabled={state === "saving"}>
          {state === "saving" ? "Saving..." : `Apply to ${formatCount(open)}`}
        </button>
      </form>
      {state === "failed" && (
        <p className="bad mt-3" role="alert">
          That didn&apos;t save. Try again.
        </p>
      )}
    </section>
  );
}
