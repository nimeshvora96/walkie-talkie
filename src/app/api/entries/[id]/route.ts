import { NextRequest, NextResponse } from "next/server";
import { updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = await updateStore((store) => {
    const entry = store.entries.find((e) => e.id === id);
    if (!entry) return { error: "Entry not found", status: 404 };
    if (entry.status === "returned") {
      return { error: "This walkie-talkie is already collected.", status: 409 };
    }
    entry.outTime = new Date().toISOString(); // System-generated collection time
    entry.status = "returned";
    return { entry };
  });

  if (result.error) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status || 400 }
    );
  }
  return NextResponse.json({ entry: result.entry });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = await updateStore((store) => {
    const idx = store.entries.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    store.entries.splice(idx, 1);
    return true;
  });

  if (!removed) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
