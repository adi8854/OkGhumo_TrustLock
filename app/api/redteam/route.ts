import { NextResponse } from "next/server";
import { normalizeOperatorId, runRedTeamAudit } from "@/lib/rulesEngine";

export async function POST(req: Request) {
  try {
    let operatorId = normalizeOperatorId(null);
    try {
      const body = (await req.json()) as { operatorId?: string };
      if (body?.operatorId) {
        operatorId = normalizeOperatorId(body.operatorId);
      }
    } catch {
      // Optional JSON body
    }

    const report = runRedTeamAudit(operatorId);
    return NextResponse.json(report);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Red-Team audit failed";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
