/**
 * GET /api/v1/migration-jobs/[jobId]/summary
 *
 * Counts for the workspace: what came in, what it became, and what is still
 * open, grouped by issue and (for unclear service codes) by code, because
 * one code is one decision however many agreements carry it.
 */

import { sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { apiError, withApiErrorHandling } from "@/server/api/contracts";
import { db } from "@/server/db/client";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
): Promise<NextResponse> {
  return withApiErrorHandling("GET /api/v1/migration-jobs/[jobId]/summary", async () => {
    const { jobId } = await params;

    const [source, entities, issues, codes] = await Promise.all([
      db.execute(sql`SELECT COALESCE(SUM(record_count), 0)::int AS rows FROM source_files WHERE job_id = ${jobId}`),
      db.execute(sql`
        SELECT entity_type, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE merged)::int AS merged
        FROM resolved_entities WHERE job_id = ${jobId} GROUP BY entity_type
      `),
      db.execute(sql`
        SELECT type, COUNT(*) FILTER (WHERE review_status = 'open')::int AS open
        FROM exceptions WHERE job_id = ${jobId} GROUP BY type ORDER BY type
      `),
      // The mapper stores [entity id, service code] as evidence, so no join is needed.
      db.execute(sql`
        SELECT evidence->>1 AS code, COUNT(*) FILTER (WHERE review_status = 'open')::int AS open
        FROM exceptions
        WHERE job_id = ${jobId} AND type = 'low_mapping_confidence' AND evidence->>1 IS NOT NULL
        GROUP BY 1 ORDER BY 1
      `),
    ]);

    if (entities.rows.length === 0) {
      return NextResponse.json(apiError("no_data", `Job ${jobId} has no pipeline output yet`), { status: 404 });
    }

    const byType = new Map(entities.rows.map((r) => [String(r.entity_type), r]));
    const total = entities.rows.reduce((sum, r) => sum + Number(r.total), 0);
    const sourceRows = Number(source.rows[0]?.rows ?? 0);

    return NextResponse.json({
      sourceRows,
      duplicatesMerged: Math.max(0, sourceRows - total),
      customers: Number(byType.get("customer")?.total ?? 0),
      mergedCustomers: Number(byType.get("customer")?.merged ?? 0),
      agreements: Number(byType.get("agreement")?.total ?? 0),
      open: issues.rows.reduce((sum, r) => sum + Number(r.open), 0),
      issues: issues.rows.map((r) => ({ type: String(r.type), open: Number(r.open) })),
      codes: codes.rows.map((r) => ({ code: String(r.code), open: Number(r.open) })),
    });
  });
}
