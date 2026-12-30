"use client";

/**
 * Add files. Row counts are real: each file is read in the browser and its
 * data rows are counted (header, comments and footer rows excluded).
 * No em-dashes in user-facing text.
 */

import { useEffect, useRef, useState } from "react";
import { formatCount } from "@/components/ui/format";
import { CockpitHeader } from "@/components/cockpit/cockpit-header";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { createMigrationJob } from "@/lib/api";
import type { SourceKind } from "@/lib/types";

const SAMPLES_URL = "https://github.com/Harshavardhan-Yaddalapuri/trashlab-migration-demo/tree/main/sample-data";

interface DropFile {
  file: File;
  name: string;
  kind: string;
  sourceKind: SourceKind;
  records: number;
}

/** Detect the source kind from the filename. */
function detectKind(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("routepro") || lower.endsWith(".csv")) return "RoutePro export";
  if (lower.includes("quickbooks") || lower.includes("qb")) return "QuickBooks export";
  if (lower.includes("transfer") || lower.includes("scale") || lower.includes("weigh")) return "Transfer station log";
  if (lower.includes("legacy") || lower.includes("paper")) return "Old paper-era export";
  return "Not recognized, read as a RoutePro export";
}

/** Map a filename to the API's SourceKind enum. */
function detectSourceKind(name: string): SourceKind {
  const lower = name.toLowerCase();
  if (lower.includes("quickbooks") || lower.includes("qb")) return "quickbooks-export";
  if (lower.includes("transfer") || lower.includes("scale") || lower.includes("weigh")) return "transfer-spreadsheet";
  if (lower.includes("legacy") || lower.includes("paper")) return "legacy-export";
  return "routepro-csv";
}

/** Count real data rows in a file's text content. */
function countRows(content: string, name: string): number {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const lower = name.toLowerCase();
  let count = 0;
  let seenHeader = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "") continue;
    // Transfer-station format: comment lines start with #
    if (trimmed.startsWith("#")) continue;
    // QuickBooks export: skip footer summary rows
    if (/^total\b/i.test(trimmed) || /^report\b/i.test(trimmed)) continue;
    // Legacy export: first line is a column key map (acts as the header)
    if (lower.includes("legacy") && /^NAME\/SERVICE/i.test(trimmed)) continue;
    // First non-comment line is the header row (CSV/TSV/transfer only;
    // legacy already consumed its key line above)
    if (!lower.includes("legacy") && !seenHeader) {
      seenHeader = true;
      continue;
    }
    count += 1;
  }
  return count;
}

/** Read a File's text content and resolve with the real row count. */
function readFileRows(file: File): Promise<number> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(countRows(String(reader.result ?? ""), file.name));
    };
    reader.onerror = () => resolve(0);
    reader.readAsText(file);
  });
}

export function FileDropView() {
  const router = useRouter();
  const [files, setFiles] = useState<DropFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Have the next screen ready, so it opens at once even while the server is busy with the job.
  useEffect(() => router.prefetch("/migrate/processing"), [router]);

  const addFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setReading(true);
    const added: DropFile[] = [];
    for (const file of incoming) {
      const records = await readFileRows(file);
      added.push({ file, name: file.name, kind: detectKind(file.name), sourceKind: detectSourceKind(file.name), records });
    }
    setFiles((prev) => {
      const merged = [...prev];
      for (const f of added) {
        if (!merged.some((m) => m.name === f.name)) merged.push(f);
      }
      return merged;
    });
    setReading(false);
  };

  const startMigration = async () => {
    setStarting(true);
    setStartError(false);
    try {
      // Files go straight to Blob storage from the browser: a serverless
      // function request body caps out around 4.5MB, and a full legacy
      // export easily exceeds that. Only the resulting blob URLs (a few
      // hundred bytes total) go to the migration-jobs API. Uploaded
      // sequentially, not in parallel -- concurrent uploads were tripping
      // an error on the Blob API.
      const uploaded: { kind: SourceKind; fileName: string; recordCount: number; blobUrl: string }[] = [];
      for (const f of files) {
        const blob = await upload(f.name, f.file, {
          access: "public",
          handleUploadUrl: "/api/blob-upload",
        });
        uploaded.push({ kind: f.sourceKind, fileName: f.name, recordCount: f.records, blobUrl: blob.url });
      }
      const created = await createMigrationJob(uploaded);
      if (created) {
        router.push(`/migrate/processing?job=${created.jobId}`);
        return;
      }
    } catch (err) {
      console.error("startMigration failed:", err);
    }
    setStarting(false);
    setStartError(true);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    void addFiles(e.dataTransfer.files);
  };

  const totalRecords = files.reduce((sum, f) => sum + f.records, 0);

  const status = starting ? "Uploading your files..." : reading ? "Counting rows..." : null;

  return (
    <div>
      <CockpitHeader />
      <main className="upload">
        <h1>Add your files</h1>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`drop ${files.length > 0 ? "small" : ""} ${isDragging ? "over" : ""}`}
        >
          <strong>{files.length > 0 ? "Add another file" : "Drop your exports here"}</strong>
          {files.length === 0 && <span>or click to choose. RoutePro, QuickBooks, transfer station logs, or old paper-era exports.</span>}
        </button>

        {files.length > 0 && (
          <ul className="files">
            {files.map((file) => (
              <li key={file.name}>
                <b>
                  {file.name}
                  <small>{file.kind}</small>
                </b>
                <span className="tabular-nums">{formatCount(file.records)} rows</span>
                <button
                  onClick={() => setFiles((prev) => prev.filter((f) => f.name !== file.name))}
                  disabled={starting}
                  aria-label={`Remove ${file.name}`}
                >
                  &times;
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="go" aria-live="polite">
          {files.length > 0 && (
            <>
              <p>{status ?? `${formatCount(totalRecords)} rows in total`}</p>
              <button className="btn" onClick={() => void startMigration()} disabled={starting || reading}>
                {starting ? "Uploading..." : "Bring these in"}
              </button>
            </>
          )}
          {files.length === 0 && (
            <p>
              {status ?? (
                <>
                  No export handy? Use the{" "}
                  <a className="underline underline-offset-4" href={SAMPLES_URL}>
                    sample files
                  </a>
                  .
                </>
              )}
            </p>
          )}
        </div>
        {startError && (
          <p className="bad mt-4" role="alert">
            We couldn&apos;t upload your files. Nothing was changed. Try again.
          </p>
        )}
      </main>
    </div>
  );
}
