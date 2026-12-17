import { NextRequest, NextResponse } from "next/server";
import { savePhotoDataUrl, updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const updated = await updateStore((store) => {
      const idx = store.people.findIndex((p) => p.id === id);
      if (idx === -1) return null;

      const existing = store.people[idx];
      const name =
        typeof body.name === "string" && body.name.trim()
          ? body.name.trim()
          : existing.name;
      const department =
        typeof body.department === "string" && body.department.trim()
          ? body.department.trim()
          : existing.department;
      const phone =
        typeof body.phone === "string" ? body.phone.trim() || undefined : existing.phone;

      let photoUrl = existing.photoUrl;
      if (typeof body.photoDataUrl === "string" && body.photoDataUrl.startsWith("data:image/")) {
        const saved = savePhotoDataUrl(body.photoDataUrl);
        if (saved) photoUrl = saved;
      }

      if (!store.settings.departments.includes(department)) {
        store.settings.departments.push(department);
      }

      const nextPerson = {
        ...existing,
        name,
        department,
        phone,
        photoUrl,
        updatedAt: new Date().toISOString(),
      };
      store.people[idx] = nextPerson;
      return nextPerson;
    });

    if (!updated) {
      return NextResponse.json({ error: "Person not found" }, { status: 404 });
    }
    return NextResponse.json({ person: updated });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = await updateStore((store) => {
    const idx = store.people.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    store.people.splice(idx, 1);
    return true;
  });
  if (!removed) {
    return NextResponse.json({ error: "Person not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
