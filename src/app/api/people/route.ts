import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { readStore, savePhotoDataUrl, updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await readStore();
  return NextResponse.json({ people: store.people });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const department = typeof body.department === "string" ? body.department.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const photoDataUrl = typeof body.photoDataUrl === "string" ? body.photoDataUrl : "";

    if (!name || !department) {
      return NextResponse.json(
        { error: "Name and department are required." },
        { status: 400 }
      );
    }

    const photoUrl = photoDataUrl ? savePhotoDataUrl(photoDataUrl) : "";
    const now = new Date().toISOString();

    const person = await updateStore((store) => {
      if (!store.settings.departments.includes(department)) {
        store.settings.departments.push(department);
      }
      const created = {
        id: crypto.randomUUID(),
        name,
        department,
        phone: phone || undefined,
        photoUrl,
        createdAt: now,
        updatedAt: now,
      };
      store.people.unshift(created);
      return created;
    });

    return NextResponse.json({ person }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save person" }, { status: 400 });
  }
}
