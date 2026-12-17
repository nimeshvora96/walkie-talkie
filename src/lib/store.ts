import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { AppSettings, PersonProfile, StoreData, WalkieLogEntry } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const PHOTOS_DIR = path.join(DATA_DIR, "photos");
const STORE_PATH = path.join(DATA_DIR, "store.json");

const DEFAULT_DEPARTMENTS = [
  "Security",
  "Stage & Sound",
  "Bhojan / Prasad",
  "Parking & Traffic",
  "Guest & VIP",
  "Medical",
  "Sevak / Volunteer",
  "Media & IT",
  "Management",
  "Sanitation & Utility",
];

const DEFAULT_STORE: StoreData = {
  settings: {
    eventName: "SGVP Suvarna Jayanti Mahotsav",
    eventSubtitle: "17 to 22 December 2026 • Memnagar, Ahmedabad",
    totalSets: 50,
    departments: DEFAULT_DEPARTMENTS,
  },
  people: [],
  entries: [],
};

// Simple in-process write queue to avoid concurrent JSON corruption
let writeLock: Promise<void> = Promise.resolve();

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PHOTOS_DIR)) {
    fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  }
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function readStore(): StoreData {
  ensureDirs();
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), "utf8");
    return structuredClone(DEFAULT_STORE);
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      settings: {
        ...DEFAULT_STORE.settings,
        ...(parsed.settings || {}),
        departments:
          parsed.settings?.departments && parsed.settings.departments.length > 0
            ? parsed.settings.departments
            : DEFAULT_DEPARTMENTS,
      },
      people: Array.isArray(parsed.people) ? parsed.people : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export async function updateStore<T>(mutator: (store: StoreData) => T): Promise<T> {
  let result!: T;
  writeLock = writeLock.then(() => {
    const store = readStore();
    result = mutator(store);
    ensureDirs();
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
    fs.renameSync(tmpPath, STORE_PATH);
  });
  await writeLock;
  return result;
}

export function savePhotoDataUrl(dataUrl: string): string {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) {
    return "";
  }
  ensureDirs();
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) {
    return "";
  }
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  const filename = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(PHOTOS_DIR, filename), buffer);
  return `/api/photos/${filename}`;
}

export function getPhotoFilePath(filename: string): string | null {
  const safeName = path.basename(filename);
  if (safeName !== filename || !/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(safeName)) {
    return null;
  }
  const fullPath = path.join(PHOTOS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  return fullPath;
}

export function normalizeWalkieNo(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (/^\d+$/.test(trimmed)) {
    return String(Number(trimmed));
  }
  return trimmed;
}

export type { AppSettings, PersonProfile, StoreData, WalkieLogEntry };
