import fs from "fs";
import path from "path";
import crypto from "crypto";
import type {
  AppSettings,
  PersistenceMode,
  PersonProfile,
  StoreData,
  WalkieLogEntry,
} from "./types";

const IS_VERCEL = Boolean(process.env.VERCEL);
const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
const REDIS_KEY = "walkie_talkie_store_v1";

const DATA_DIR = IS_VERCEL
  ? path.join("/tmp", "walkie-talkie-data")
  : path.join(process.cwd(), "data");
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

function createDefaultStore(): StoreData {
  return {
    settings: {
      eventName: "SGVP Suvarna Jayanti Mahotsav",
      eventSubtitle: "17 to 22 December 2026 • Memnagar, Ahmedabad",
      totalSets: 50,
      departments: [...DEFAULT_DEPARTMENTS],
    },
    people: [],
    entries: [],
  };
}

export function getPersistenceMode(): PersistenceMode {
  if (REDIS_URL && REDIS_TOKEN) return "cloud-kv";
  if (IS_VERCEL) return "browser-sync";
  return "local-disk";
}

// Simple in-process write queue to avoid concurrent JSON corruption
let writeLock: Promise<void> = Promise.resolve();

function ensureDirs(): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(PHOTOS_DIR)) {
      fs.mkdirSync(PHOTOS_DIR, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeStore(parsed: Partial<StoreData>): StoreData {
  const defaults = createDefaultStore();
  return {
    settings: {
      ...defaults.settings,
      ...(parsed.settings || {}),
      departments:
        parsed.settings?.departments && parsed.settings.departments.length > 0
          ? parsed.settings.departments
          : defaults.settings.departments,
    },
    people: Array.isArray(parsed.people) ? parsed.people : [],
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    persistenceMode: getPersistenceMode(),
  };
}

async function readFromRedis(): Promise<StoreData | null> {
  if (!REDIS_URL || !REDIS_TOKEN) return null;
  try {
    const res = await fetch(REDIS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["GET", REDIS_KEY]),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: unknown };
    if (!data.result) return null;
    const parsed =
      typeof data.result === "string"
        ? (JSON.parse(data.result) as Partial<StoreData>)
        : (data.result as Partial<StoreData>);
    return normalizeStore(parsed);
  } catch {
    return null;
  }
}

async function writeToRedis(store: StoreData): Promise<void> {
  if (!REDIS_URL || !REDIS_TOKEN) return;
  const payload: StoreData = {
    settings: store.settings,
    people: store.people,
    entries: store.entries,
  };
  const res = await fetch(REDIS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(["SET", REDIS_KEY, JSON.stringify(payload)]),
  });
  if (!res.ok) {
    throw new Error(`Redis write failed with status ${res.status}`);
  }
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function readStore(): Promise<StoreData> {
  const mode = getPersistenceMode();
  if (mode === "cloud-kv") {
    const kv = await readFromRedis();
    if (kv) return kv;
    const fallback = createDefaultStore();
    fallback.persistenceMode = mode;
    return fallback;
  }

  try {
    if (!fs.existsSync(STORE_PATH)) {
      if (ensureDirs()) {
        const initial = createDefaultStore();
        fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), "utf8");
      }
      const def = createDefaultStore();
      def.persistenceMode = mode;
      return def;
    }
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return normalizeStore(parsed);
  } catch {
    const def = createDefaultStore();
    def.persistenceMode = mode;
    return def;
  }
}

export async function writeFullStore(next: Partial<StoreData>): Promise<StoreData> {
  const normalized = normalizeStore(next);
  const mode = getPersistenceMode();
  if (mode === "cloud-kv") {
    await writeToRedis(normalized);
    return normalized;
  }
  if (ensureDirs()) {
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(
      tmpPath,
      JSON.stringify(
        {
          settings: normalized.settings,
          people: normalized.people,
          entries: normalized.entries,
        },
        null,
        2
      ),
      "utf8"
    );
    fs.renameSync(tmpPath, STORE_PATH);
  }
  return normalized;
}

export async function updateStore<T>(
  mutator: (store: StoreData) => T | Promise<T>
): Promise<T> {
  let result!: T;
  const run = writeLock.then(async () => {
    const store = await readStore();
    result = await mutator(store);
    await writeFullStore(store);
  });
  writeLock = run.then(
    () => undefined,
    () => undefined
  );
  await run;
  return result;
}

export function savePhotoDataUrl(dataUrl: string): string {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) {
    return "";
  }
  // On Vercel (cloud-kv or browser-sync), keep compressed data URL inline so photos never 404 across serverless cold starts.
  if (getPersistenceMode() !== "local-disk") {
    return dataUrl;
  }
  if (!ensureDirs()) {
    return dataUrl;
  }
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
  if (
    safeName !== filename ||
    !/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(safeName)
  ) {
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

export type { AppSettings, PersistenceMode, PersonProfile, StoreData, WalkieLogEntry };
