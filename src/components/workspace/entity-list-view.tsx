"use client";

/**
 * A searchable, paginated list of one kind of record beside the record you
 * picked. Works for any EntityConfig. A failed fetch shows a retry, never
 * made-up data.
 */

import { useEffect, useState } from "react";
import { getJobEntities } from "@/lib/api";
import type { EntityFilter, EntityRecord } from "@/lib/api";
import type { EntityConfig } from "@/components/workspace/entity-config";
import { EntityDetailPanel } from "@/components/workspace/entity-detail-panel";

type LoadState = "loading" | "ready" | "error";

interface EntityListViewProps {
  jobId: string;
  config: EntityConfig;
  filter: EntityFilter;
  /** Bump to fetch the list again after a change made elsewhere. */
  version: number;
  onResolved: () => void;
  children?: React.ReactNode;
}

export function EntityListView({ jobId, config, filter, version, onResolved, children }: EntityListViewProps) {
  const [items, setItems] = useState<EntityRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  // The parent remounts this (via `key`) when the view changes, so only the
  // search, a retry or an outside change re-run it.
  useEffect(() => {
    let cancelled = false;
    void getJobEntities(jobId, config.entityType, null, { ...filter, q }).then((page) => {
      if (cancelled) return;
      if (page === null) {
        setLoadState("error");
        return;
      }
      setItems(page.items);
      setCursor(page.nextCursor);
      setLoadState("ready");
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, retryToken, version]);

  const loadMore = async () => {
    setLoadingMore(true);
    const page = await getJobEntities(jobId, config.entityType, cursor, { ...filter, q });
    setMoreFailed(page === null);
    if (page !== null) {
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    }
    setLoadingMore(false);
  };

  const pick = (id: string) => {
    setSelectedId(id);
    setOpen(true);
  };

  // Update in place: refetching would drop the row from a filtered list while you are still reading it.
  const settle = (exceptionId: string, status: "approved" | "rejected") => {
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        exceptions: item.exceptions.map((e) => (e.id === exceptionId ? { ...e, reviewStatus: status } : e)),
      })),
    );
    onResolved();
  };

  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const noun = config.label.toLowerCase();

  return (
    <>
      <main className="records">
        {children}
        <div className="find">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Find ${noun} by name`}
            aria-label={`Find ${noun} by name`}
          />
        </div>
        {loadState === "loading" && <p className="state">Loading {noun}...</p>}
        {loadState === "error" && (
          <div className="state" role="alert">
            <p>We couldn&apos;t load your {noun}.</p>
            <button
              className="btn quiet"
              onClick={() => {
                setLoadState("loading");
                setRetryToken((t) => t + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {loadState === "ready" && items.length === 0 && (
          <p className="state">{q ? `No ${noun} with "${q}" in the name.` : `No ${noun} here.`}</p>
        )}
        {loadState === "ready" && items.length > 0 && (
          <table>
            <thead>
              <tr>
                {config.columns.map((col) => (
                  <th key={col.key} className={col.extra ? "extra" : undefined}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((record) => (
                <tr key={record.id} aria-selected={record.id === selected?.id} onClick={() => pick(record.id)}>
                  {config.columns.map((col, i) => {
                    const value = col.render ? col.render(record) : (record.fields[col.key] ?? "");
                    return (
                      <td key={col.key} className={col.extra ? "extra" : undefined}>
                        {i === 0 ? <button type="button">{value || "No name"}</button> : value}
                        {!value && col.empty && <span className="unset">{col.empty}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {loadState === "ready" && cursor && (
          <div className="more">
            <button className="btn quiet" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? "Loading..." : "Show more"}
            </button>
            {moreFailed && (
              <span className="bad ml-3" role="alert">
                That didn&apos;t load. Try again.
              </span>
            )}
          </div>
        )}
      </main>
      {loadState === "ready" && selected ? (
        <EntityDetailPanel
          key={selected.id}
          jobId={jobId}
          config={config}
          record={selected}
          open={open}
          onClose={() => setOpen(false)}
          onResolved={settle}
        />
      ) : (
        <aside className="detail" />
      )}
    </>
  );
}
