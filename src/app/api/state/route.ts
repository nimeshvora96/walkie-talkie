import { NextRequest, NextResponse } from "next/server";
import { getPersistenceMode, readStore, updateStore, writeFullStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await readStore();
  return NextResponse.json(store);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.forceRestore) {
      const restored = await writeFullStore(body);
      return NextResponse.json(restored);
    }
    if (getPersistenceMode() === "browser-sync") {
      const current = await readStore();
      if (current.people.length === 0 && current.entries.length === 0) {
        const hydrated = await writeFullStore(body);
        return NextResponse.json(hydrated);
      }
      return NextResponse.json(current);
    }
    const store = await readStore();
    return NextResponse.json(store);
  } catch {
    return NextResponse.json({ error: "Invalid sync payload" }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const updated = await updateStore((store) => {
      if (typeof body.totalSets === "number" && Number.isFinite(body.totalSets)) {
        const clamped = Math.max(1, Math.min(5000, Math.floor(body.totalSets)));
        store.settings.totalSets = clamped;
      }
      if (typeof body.eventName === "string" && body.eventName.trim()) {
        store.settings.eventName = body.eventName.trim();
      }
      if (typeof body.eventSubtitle === "string") {
        store.settings.eventSubtitle = body.eventSubtitle.trim();
      }
      if (Array.isArray(body.departments)) {
        const clean = Array.from(
          new Set<string>(
            body.departments
              .map((d: unknown) => (typeof d === "string" ? d.trim() : ""))
              .filter((d: string): d is string => d.length > 0)
          )
        );
        if (clean.length > 0) {
          store.settings.departments = clean;
        }
      }
      if (typeof body.addDepartment === "string" && body.addDepartment.trim()) {
        const dept = body.addDepartment.trim();
        if (!store.settings.departments.includes(dept)) {
          store.settings.departments.push(dept);
        }
      }
      return store.settings;
    });
    return NextResponse.json({ settings: updated });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
