import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getLocalDateKey,
  normalizeWalkieNo,
  readStore,
  savePhotoDataUrl,
  updateStore,
} from "@/lib/store";
import type { PersonProfile, WalkieLogEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await readStore();
  return NextResponse.json({ entries: store.entries });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const personIdInput = typeof body.personId === "string" ? body.personId.trim() : "";
    const nameInput = typeof body.name === "string" ? body.name.trim() : "";
    const departmentInput =
      typeof body.department === "string" ? body.department.trim() : "";
    const phoneInput = typeof body.phone === "string" ? body.phone.trim() : "";
    const photoDataUrl =
      typeof body.photoDataUrl === "string" ? body.photoDataUrl : "";
    const walkieRaw = typeof body.walkieNo === "string" ? body.walkieNo : "";
    const walkieNo = normalizeWalkieNo(walkieRaw);
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (!walkieNo) {
      return NextResponse.json(
        { error: "Walkie-Talkie No. is required." },
        { status: 400 }
      );
    }

    const result = await updateStore<{
      error?: string;
      status?: number;
      entry?: WalkieLogEntry;
      person?: PersonProfile;
    }>((store) => {
      // Prevent double-issuing the same physical walkie-talkie set if currently out
      const activeSameSet = store.entries.find(
        (e) => e.status === "issued" && e.walkieNo === walkieNo
      );
      if (activeSameSet) {
        return {
          error: `Walkie-Talkie #${walkieNo} is currently issued to ${activeSameSet.personName} (${activeSameSet.department}). Please collect it first.`,
          status: 409,
        };
      }

      // Check total sets capacity
      const currentlyIssuedCount = store.entries.filter(
        (e) => e.status === "issued"
      ).length;
      if (currentlyIssuedCount >= store.settings.totalSets) {
        return {
          error: `All ${store.settings.totalSets} walkie-talkie sets are currently issued. Increase total sets or collect a returned set first.`,
          status: 409,
        };
      }

      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const dateKey = getLocalDateKey(nowDate);

      let person: PersonProfile | undefined;
      if (personIdInput) {
        person = store.people.find((p) => p.id === personIdInput);
      }

      if (!person) {
        // Also check if someone with exact same name + department already exists to avoid accidental duplicate profiles
        if (nameInput && departmentInput) {
          person = store.people.find(
            (p) =>
              p.name.toLowerCase() === nameInput.toLowerCase() &&
              p.department.toLowerCase() === departmentInput.toLowerCase()
          );
        }
      }

      let newPhotoUrl = "";
      if (photoDataUrl && photoDataUrl.startsWith("data:image/")) {
        newPhotoUrl = savePhotoDataUrl(photoDataUrl);
      }

      if (person) {
        // Reuse existing profile and update any changed fields (e.g. new photo or dept)
        if (nameInput) person.name = nameInput;
        if (departmentInput) person.department = departmentInput;
        if (phoneInput) person.phone = phoneInput;
        if (newPhotoUrl) person.photoUrl = newPhotoUrl;
        person.lastWalkieNo = walkieNo;
        person.updatedAt = nowIso;

        if (!store.settings.departments.includes(person.department)) {
          store.settings.departments.push(person.department);
        }
      } else {
        if (!nameInput || !departmentInput) {
          return {
            error: "Name and Department are required for a new person.",
            status: 400,
          };
        }
        if (!newPhotoUrl) {
          return {
            error: "Photo is required for a new person.",
            status: 400,
          };
        }
        if (!store.settings.departments.includes(departmentInput)) {
          store.settings.departments.push(departmentInput);
        }
        person = {
          id: crypto.randomUUID(),
          name: nameInput,
          department: departmentInput,
          phone: phoneInput || undefined,
          photoUrl: newPhotoUrl,
          lastWalkieNo: walkieNo,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.people.unshift(person);
      }

      const entry: WalkieLogEntry = {
        id: crypto.randomUUID(),
        personId: person.id,
        personName: person.name,
        department: person.department,
        phone: person.phone,
        photoUrl: person.photoUrl,
        walkieNo,
        inTime: nowIso, // System-generated timestamp
        outTime: null,
        status: "issued",
        dateKey,
        notes: notes || undefined,
      };

      store.entries.unshift(entry);
      return { entry, person };
    });

    if (result.error) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status || 400 }
      );
    }

    return NextResponse.json(
      { entry: result.entry, person: result.person },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to create walkie-talkie entry" },
      { status: 400 }
    );
  }
}
