export interface AppSettings {
  eventName: string;
  eventSubtitle: string;
  totalSets: number;
  departments: string[];
}

export interface PersonProfile {
  id: string;
  name: string;
  department: string;
  phone?: string;
  photoUrl: string;
  lastWalkieNo?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WalkieLogEntry {
  id: string;
  personId: string;
  personName: string;
  department: string;
  phone?: string;
  photoUrl: string;
  walkieNo: string;
  inTime: string; // System-generated ISO timestamp when issued (morning / checkout)
  outTime: string | null; // System-generated ISO timestamp when collected (night / return)
  status: "issued" | "returned";
  dateKey: string; // YYYY-MM-DD in local server time
  notes?: string;
}

export type PersistenceMode =
  | "mongodb"
  | "local-disk"
  | "cloud-kv"
  | "browser-sync";

export interface StoreData {
  settings: AppSettings;
  people: PersonProfile[];
  entries: WalkieLogEntry[];
  persistenceMode?: PersistenceMode;
}
