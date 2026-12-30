/**
 * POST /api/jobs/[jobId]/service-codes
 *
 * A person says what one legacy service code means. The answer is written to
 * every agreement in the job that carries the code and still has it open, and
 * those exceptions are closed. One audit event records the decision.
 */

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { apiError, withApiErrorHandling } from "@/server/api/contracts";
import { db } from "@/server/db/client";

export const runtime = "nodejs";

const SERVICES = new Set(["rolloff", "frontload", "residential"]);
const FREQUENCIES = new Set(["weekly", "biweekly", "monthly", "oncall"]);
const ACTOR = "workspace-user";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
): Promise<NextResponse> {
  const { jobId } = await params;
  let body: Record<string, unknown> | null;
  try {
    body = (await request.json()) as Record<string, unknown> | null;
  } catch {
    body = null;
  }
  const code = body?.code;
  const lineOfBusiness = body?.lineOfBusiness;
  const sizeYards = body?.sizeYards;
  const frequency = body?.frequency;
  if (
    typeof code !== "string" ||
    code === "" ||
    typeof lineOfBusiness !== "string" ||
    !SERVICES.has(lineOfBusiness) ||
    typeof frequency !== "string" ||
    !FREQUENCIES.has(frequency) ||
    typeof sizeYards !== "number" ||
    !Number.isInteger(sizeYards) ||
    sizeYards < 1 ||
    sizeYards > 60
  ) {
    return NextResponse.json(
      apiError("invalid_body", "code, lineOfBusiness, frequency and a whole sizeYards from 1 to 60 are required"),
      { status: 400 },
    );
  }

  return withApiErrorHandling("POST /api/jobs/[jobId]/service-codes", async () => {
    const mapped = JSON.stringify({ lineOfBusiness, sizeYards, frequency, notes: ["Set by a reviewer."] });
    const updated = await db.transaction(async (tx) => {
      // Mappings first: the exceptions are what says which agreements are still undecided.
      await tx.execute(sql`
        UPDATE proposals p
        SET mapped_fields = COALESCE(p.mapped_fields, '{}'::jsonb) || ${mapped}::jsonb, confidence = 1
        WHERE p.job_id = ${jobId} AND p.resolved_entity_id IN (
          SELECT e.resolved_entity_id FROM exceptions e
          WHERE e.job_id = ${jobId} AND e.type = 'low_mapping_confidence' AND e.review_status = 'open'
            AND e.evidence->>1 = ${code}
        )
      `);
      const closed = await tx.execute(sql`
        UPDATE exceptions e
        SET review_status = 'approved', reviewed_by = ${ACTOR}, reviewed_at = now(), resolved_at = now()
        WHERE e.job_id = ${jobId} AND e.type = 'low_mapping_confidence' AND e.review_status = 'open'
          AND e.evidence->>1 = ${code}
      `);
      const count = closed.rowCount ?? 0;
      if (count === 0) return 0;
      await tx.execute(sql`
        INSERT INTO audit_events (id, job_id, type, actor, payload)
        VALUES (${`audit-code-${randomUUID()}`}, ${jobId}, 'ServiceCodeSet', ${ACTOR},
                ${JSON.stringify({ code, lineOfBusiness, sizeYards, frequency, updated: count })}::jsonb)
      `);
      return count;
    });
    return NextResponse.json({ updated });
  });
}
