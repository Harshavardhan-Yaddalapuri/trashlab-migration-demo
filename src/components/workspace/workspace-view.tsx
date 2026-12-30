"use client";

/**
 * Where you check what came in. The left side is the work, grouped by the
 * decision it needs; the middle is the records; the right is the one you are
 * looking at. Every number is counted from the job's own rows.
 */

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CockpitHeader } from "@/components/cockpit/cockpit-header";
import { formatCount } from "@/components/ui/format";
import { getJobSummary } from "@/lib/api";
import type { EntityFilter, JobSummary } from "@/lib/api";
import { AGREEMENT_CONFIG, CUSTOMER_CONFIG, describeException } from "@/components/workspace/entity-config";
import type { EntityConfig } from "@/components/workspace/entity-config";
import { EntityListView } from "@/components/workspace/entity-list-view";
import { ServiceCodeForm } from "@/components/workspace/service-code-form";

interface View {
  id: string;
  config: EntityConfig;
  filter: EntityFilter;
}

const ALL_CUSTOMERS: View = { id: "customers", config: CUSTOMER_CONFIG, filter: {} };
const MERGED: View = { id: "merged", config: CUSTOMER_CONFIG, filter: { merged: true } };
const ALL_AGREEMENTS: View = { id: "agreements", config: AGREEMENT_CONFIG, filter: {} };
const UNKNOWN_CODE = "low_mapping_confidence";

const issueView = (type: string): View => ({ id: `issue:${type}`, config: AGREEMENT_CONFIG, filter: { issue: type } });
// Not limited to open ones, so the agreements stay on screen after you answer.
const codeView = (code: string): View => ({ id: `code:${code}`, config: AGREEMENT_CONFIG, filter: { code } });

export function WorkspaceView() {
  const router = useRouter();
  const jobId = useSearchParams().get("job");
  const [summary, setSummary] = useState<JobSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>(ALL_CUSTOMERS);
  const [refresh, setRefresh] = useState(0);
  const [listVersion, setListVersion] = useState(0);

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    void getJobSummary(jobId).then((result) => {
      if (cancelled) return;
      setFailed(result === null);
      if (result) setSummary(result);
    });
    return () => {
      cancelled = true;
    };
  }, [jobId, refresh]);

  if (!jobId) {
    return (
      <div>
        <CockpitHeader />
        <main className="progress">
          <h1>No records here yet</h1>
          <p className="mt-2 mb-6">Add your exports to bring them in.</p>
          <button className="btn" onClick={() => router.push("/migrate")}>
            Add your files
          </button>
        </main>
      </div>
    );
  }

  const code = view.filter.code;
  const item = (target: View, label: string, count: number, todo = false) => (
    <button key={target.id} aria-pressed={view.id === target.id} onClick={() => setView(target)}>
      {label}
      {todo && count === 0 ? <span className="ok">Sorted</span> : <span>{formatCount(count)}</span>}
    </button>
  );

  return (
    <div className="work">
      <CockpitHeader>
        <button className="btn quiet" onClick={() => router.push("/migrate")}>
          Add more files
        </button>
      </CockpitHeader>
      <div className="totals" aria-live="polite">
        {summary && (
          <>
            <span>
              <b>{formatCount(summary.sourceRows)}</b> rows read
            </span>
            <span>
              <b>{formatCount(summary.duplicatesMerged)}</b> duplicates merged
            </span>
            <span className={summary.open > 0 ? "todo" : ""}>
              <b>{formatCount(summary.open)}</b> things to check
            </span>
          </>
        )}
        {!summary && !failed && "Counting your records..."}
        {failed && (
          <span className="bad" role="alert">
            We couldn&apos;t count your records.{" "}
            <button className="underline underline-offset-4" onClick={() => setRefresh((n) => n + 1)}>
              Try again
            </button>
          </span>
        )}
      </div>
      <nav className="views" aria-label="Records">
        {summary && (
          <>
            <h2>Customers</h2>
            {item(ALL_CUSTOMERS, "All customers", summary.customers)}
            {summary.mergedCustomers > 0 && item(MERGED, "Merged from duplicates", summary.mergedCustomers)}
            <h2>Agreements</h2>
            {item(ALL_AGREEMENTS, "All agreements", summary.agreements)}
            {summary.issues
              .filter((issue) => issue.type !== UNKNOWN_CODE)
              .map((issue) => item(issueView(issue.type), describeException(issue.type).label, issue.open, true))}
            {summary.codes.length > 0 && <h3>Unknown service codes</h3>}
            {summary.codes.map((c) => item(codeView(c.code), c.code, c.open, true))}
          </>
        )}
      </nav>
      <EntityListView
        key={view.id}
        jobId={jobId}
        config={view.config}
        filter={view.filter}
        version={listVersion}
        onResolved={() => setRefresh((n) => n + 1)}
      >
        {code && summary && (
          <ServiceCodeForm
            jobId={jobId}
            code={code}
            open={summary.codes.find((c) => c.code === code)?.open ?? 0}
            onSaved={() => {
              setRefresh((n) => n + 1);
              setListVersion((n) => n + 1);
            }}
          />
        )}
      </EntityListView>
    </div>
  );
}
