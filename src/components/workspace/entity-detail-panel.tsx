"use client";

/** One record: its fields, and anything about it that needs a person. */

import { useState } from "react";
import { approveException, rejectException } from "@/lib/api";
import type { EntityRecord, EntityRecordException } from "@/lib/api";
import { describeException } from "@/components/workspace/entity-config";
import type { EntityConfig } from "@/components/workspace/entity-config";

const REVIEWER_ACTOR = "workspace-user";
const REVIEWER_ROLE = "admin" as const;

interface EntityDetailPanelProps {
  jobId: string;
  config: EntityConfig;
  record: EntityRecord;
  /** On narrow screens the panel only shows once a row was picked. */
  open: boolean;
  onClose: () => void;
  onResolved: (exceptionId: string, status: "approved" | "rejected") => void;
}

export function EntityDetailPanel({ jobId, config, record, open, onClose, onResolved }: EntityDetailPanelProps) {
  return (
    <aside className={`detail ${open ? "open" : ""}`} aria-label={`${config.singularLabel} details`}>
      <button className="btn quiet close" onClick={onClose}>
        Close
      </button>
      <h2>{record.fields.name || config.singularLabel}</h2>
      {record.merged && <p className="mt-1 text-[var(--tl-ok)]">Merged from duplicate rows</p>}
      <dl>
        {config.detailFields.map((f) => {
          const value = f.render ? f.render(record) : (record.fields[f.key] ?? "");
          return value ? (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd>{value}</dd>
            </div>
          ) : null;
        })}
      </dl>
      {record.exceptions.length > 0 && (
        <>
          <h3>To check</h3>
          {record.exceptions.map((exc) => (
            <Check key={exc.id} jobId={jobId} exception={exc} onResolved={onResolved} />
          ))}
        </>
      )}
    </aside>
  );
}

function Check({
  jobId,
  exception,
  onResolved,
}: {
  jobId: string;
  exception: EntityRecordException;
  onResolved: EntityDetailPanelProps["onResolved"];
}) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const copy = describeException(exception.type);

  const settle = async (status: "approved" | "rejected") => {
    setSaving(true);
    setFailed(false);
    const ok =
      status === "approved"
        ? await approveException(jobId, exception.id, REVIEWER_ACTOR, REVIEWER_ROLE)
        : await rejectException(jobId, exception.id, REVIEWER_ACTOR, REVIEWER_ROLE, "Reviewed and dismissed");
    setSaving(false);
    if (ok) onResolved(exception.id, status);
    else setFailed(true);
  };

  return (
    <div className="check">
      <strong>{copy.label}</strong>
      <p>{copy.detail}</p>
      {exception.reviewStatus === "open" ? (
        <div>
          <button className="btn" disabled={saving} onClick={() => void settle("approved")}>
            Mark as sorted
          </button>
          <button className="btn quiet" disabled={saving} onClick={() => void settle("rejected")}>
            Not a problem
          </button>
        </div>
      ) : (
        <p className="was">{exception.reviewStatus === "approved" ? "Sorted" : "Marked as not a problem"}</p>
      )}
      {failed && (
        <p className="bad" role="alert">
          That didn&apos;t save. Try again.
        </p>
      )}
    </div>
  );
}
