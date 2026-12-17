import type {
  AppSettings,
  PersonProfile,
  StoreData,
  WalkieLogEntry,
} from "./types";

export const BROWSER_STORAGE_KEY = "sgvp_walkie_talkie_store_v1";

export interface SwagatParsedMember {
  name: string;
  phone: string;
  department: string;
  photoUrl: string;
}

export function getClientDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeWalkieNoClient(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (/^\d+$/.test(trimmed)) {
    return String(Number(trimmed));
  }
  return trimmed;
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, "");
}

export function readBrowserStore(): Partial<StoreData> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(BROWSER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<StoreData>;
  } catch {
    return null;
  }
}

export function writeBrowserStore(data: {
  settings: AppSettings;
  people: PersonProfile[];
  entries: WalkieLogEntry[];
}): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(BROWSER_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function mergeSwagatMembersClient(
  currentSettings: AppSettings,
  currentPeople: PersonProfile[],
  members: SwagatParsedMember[]
): {
  settings: AppSettings;
  people: PersonProfile[];
  addedCount: number;
  updatedCount: number;
} {
  const now = new Date().toISOString();
  const nextPeople = currentPeople.map((p) => ({ ...p }));
  const nextDepartments = [...currentSettings.departments];
  let addedCount = 0;
  let updatedCount = 0;

  for (const member of members) {
    const memberDigits = normalizePhoneDigits(member.phone);
    const existing = nextPeople.find((p) => {
      const pDigits = normalizePhoneDigits(p.phone || "");
      if (memberDigits.length >= 8 && pDigits.length >= 8) {
        return pDigits === memberDigits;
      }
      return p.name.toLowerCase() === member.name.toLowerCase();
    });

    if (
      member.department &&
      !nextDepartments.some(
        (d) => d.toLowerCase() === member.department.toLowerCase()
      )
    ) {
      nextDepartments.push(member.department);
    }

    if (existing) {
      existing.name = member.name;
      if (member.department) existing.department = member.department;
      if (member.phone) existing.phone = member.phone;
      if (member.photoUrl) existing.photoUrl = member.photoUrl;
      existing.updatedAt = now;
      updatedCount++;
    } else {
      nextPeople.push({
        id: crypto.randomUUID(),
        name: member.name,
        department: member.department,
        phone: member.phone || undefined,
        photoUrl: member.photoUrl,
        createdAt: now,
        updatedAt: now,
      });
      addedCount++;
    }
  }

  return {
    settings: { ...currentSettings, departments: nextDepartments },
    people: nextPeople,
    addedCount,
    updatedCount,
  };
}
