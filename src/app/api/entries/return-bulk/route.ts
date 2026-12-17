import { NextRequest, NextResponse } from "next/server";
import { normalizeWalkieNo, updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = body.mode === "all" ? "all" : "byNumber";
    const walkieNo =
      typeof body.walkieNo === "string" ? normalizeWalkieNo(body.walkieNo) : "";
    const dateKey = typeof body.dateKey === "string" ? body.dateKey.trim() : "";

    const result = await updateStore((store) => {
      const nowIso = new Date().toISOString(); // System-generated timestamp

      if (mode === "all") {
        let count = 0;
        for (const entry of store.entries) {
          if (entry.status === "issued" && (!dateKey || entry.dateKey === dateKey)) {
            entry.outTime = nowIso;
            entry.status = "returned";
            count++;
          }
        }
        return { count, returnedEntries: [] };
      }

      if (!walkieNo) {
        return { error: "Walkie-Talkie No. is required.", status: 400 };
      }

      const entry = store.entries.find(
        (e) => e.status === "issued" && e.walkieNo === walkieNo
      );
      if (!entry) {
        return {
          error: `No active (unreturned) entry found for Walkie-Talkie #${walkieNo}.`,
          status: 404,
        };
      }

      entry.outTime = nowIso;
      entry.status = "returned";
      return { count: 1, entry };
    });

    if ("error" in result && result.error) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status || 400 }
      );
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
