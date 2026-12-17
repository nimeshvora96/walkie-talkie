"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Database,
  Download,
  Edit3,
  Grid3X3,
  History,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { AppSettings, PersonProfile, StoreData, WalkieLogEntry } from "@/lib/types";
import {
  getClientDateKey,
  mergeSwagatMembersClient,
  normalizeWalkieNoClient,
  readBrowserStore,
  type SwagatParsedMember,
  writeBrowserStore,
} from "@/lib/clientStore";
import PhotoCapture from "./PhotoCapture";
import SettingsModal from "./SettingsModal";
import PersonModal from "./PersonModal";

type ActiveTab = "register" | "board" | "people";

function formatLocalDateTime(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  return {
    date: d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
    }),
    time: d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }),
  };
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function WalkieManager({ initialData }: { initialData: StoreData }) {
  const [settings, setSettings] = useState<AppSettings>(initialData.settings);
  const [people, setPeople] = useState<PersonProfile[]>(initialData.people);
  const [entries, setEntries] = useState<WalkieLogEntry[]>(initialData.entries);

  const [activeTab, setActiveTab] = useState<ActiveTab>("register");
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  // Modals
  const [showSettings, setShowSettings] = useState(false);
  const [personModalTarget, setPersonModalTarget] = useState<
    PersonProfile | "new" | null
  >(null);
  const [zoomImage, setZoomImage] = useState<{ url: string; title: string } | null>(
    null
  );

  // Issue Form State
  const [entryMode, setEntryMode] = useState<"reuse" | "new">(
    initialData.people.length > 0 ? "reuse" : "new"
  );
  const [peoplePickerQuery, setPeoplePickerQuery] = useState("");
  const [selectedPersonId, setSelectedPersonId] = useState<string>("");
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const [customDept, setCustomDept] = useState("");
  const [useCustomDept, setUseCustomDept] = useState(false);
  const [phone, setPhone] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [walkieNo, setWalkieNo] = useState(() => {
    const active = new Set(
      initialData.entries
        .filter((e) => e.status === "issued")
        .map((e) => e.walkieNo)
    );
    for (let i = 1; i <= initialData.settings.totalSets; i++) {
      if (!active.has(String(i))) return String(i);
    }
    return "1";
  });
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formBanner, setFormBanner] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  // Register Filter & Quick Return State
  const [dateFilter, setDateFilter] = useState<string>(getTodayKey());
  const [statusFilter, setStatusFilter] = useState<"all" | "issued" | "returned">(
    "all"
  );
  const [deptFilter, setDeptFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [quickReturnNo, setQuickReturnNo] = useState("");
  const [quickReturnBusy, setQuickReturnBusy] = useState(false);
  const [peopleTabQuery, setPeopleTabQuery] = useState("");
  const [syncingSwagat, setSyncingSwagat] = useState(false);

  // Live system clock for "System Generated Time" preview
  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isBrowserOnly = initialData.persistenceMode === "browser-sync";

  // In Vercel browser-sync mode (no Redis configured), browser localStorage is the
  // single source of truth so multi-lambda /tmp resets never wipe data on refresh.
  useEffect(() => {
    if (!isBrowserOnly) return;
    const timer = setTimeout(() => {
      const saved = readBrowserStore();
      if (!saved) return;
      const nextSettings = saved.settings
        ? {
            ...initialData.settings,
            ...saved.settings,
            departments:
              saved.settings.departments && saved.settings.departments.length > 0
                ? saved.settings.departments
                : initialData.settings.departments,
          }
        : initialData.settings;
      const nextPeople = Array.isArray(saved.people) ? saved.people : [];
      const nextEntries = Array.isArray(saved.entries) ? saved.entries : [];

      setSettings(nextSettings);
      setPeople(nextPeople);
      setEntries(nextEntries);
      if (nextPeople.length > 0) {
        setEntryMode("reuse");
      }

      const issuedSet = new Set(
        nextEntries.filter((e) => e.status === "issued").map((e) => e.walkieNo)
      );
      for (let i = 1; i <= nextSettings.totalSets; i++) {
        if (!issuedSet.has(String(i))) {
          setWalkieNo(String(i));
          break;
        }
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [isBrowserOnly, initialData.settings]);

  const commitBrowserState = (
    nextSettings: AppSettings,
    nextPeople: PersonProfile[],
    nextEntries: WalkieLogEntry[]
  ) => {
    setSettings(nextSettings);
    setPeople(nextPeople);
    setEntries(nextEntries);
    writeBrowserStore({
      settings: nextSettings,
      people: nextPeople,
      entries: nextEntries,
    });
  };

  const computeNextFreeWalkieNo = (
    totalSets: number,
    nextEntries: WalkieLogEntry[]
  ): string => {
    const stillIssued = new Set(
      nextEntries.filter((e) => e.status === "issued").map((e) => e.walkieNo)
    );
    for (let i = 1; i <= totalSets; i++) {
      if (!stillIssued.has(String(i))) {
        return String(i);
      }
    }
    return "";
  };

  const refreshAll = async () => {
    if (isBrowserOnly) {
      const saved = readBrowserStore();
      if (saved) {
        if (saved.settings) setSettings(saved.settings);
        if (Array.isArray(saved.people)) setPeople(saved.people);
        if (Array.isArray(saved.entries)) setEntries(saved.entries);
      }
      return;
    }
    const res = await fetch("/api/state", { cache: "no-store" });
    if (res.ok) {
      const data: StoreData = await res.json();
      setSettings(data.settings);
      setPeople(data.people);
      setEntries(data.entries);
    }
  };

  // Map currently issued walkieNo -> entry
  const activeByWalkieNo = useMemo(() => {
    const map = new Map<string, WalkieLogEntry>();
    for (const entry of entries) {
      if (entry.status === "issued") {
        map.set(entry.walkieNo, entry);
      }
    }
    return map;
  }, [entries]);

  const issuedNowCount = activeByWalkieNo.size;
  const availableNowCount = Math.max(0, settings.totalSets - issuedNowCount);

  // Available set numbers from 1..totalSets
  const availableSetNumbers = useMemo(() => {
    const nums: string[] = [];
    for (let i = 1; i <= settings.totalSets; i++) {
      const key = String(i);
      if (!activeByWalkieNo.has(key)) {
        nums.push(key);
      }
    }
    return nums;
  }, [settings.totalSets, activeByWalkieNo]);

  const selectedPerson = useMemo(
    () => people.find((p) => p.id === selectedPersonId) || null,
    [people, selectedPersonId]
  );

  const filteredPickerPeople = useMemo(() => {
    const q = peoplePickerQuery.trim().toLowerCase();
    if (!q) return people.slice(0, 30);
    return people
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q) ||
          (p.phone || "").toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [people, peoplePickerQuery]);

  const selectSavedPerson = (person: PersonProfile) => {
    setEntryMode("reuse");
    setSelectedPersonId(person.id);
    setName(person.name);
    setDepartment(person.department);
    setUseCustomDept(false);
    setPhone(person.phone || "");
    setPhotoDataUrl("");
    if (person.lastWalkieNo && !activeByWalkieNo.has(person.lastWalkieNo)) {
      setWalkieNo(person.lastWalkieNo);
    } else if (availableSetNumbers.length > 0) {
      setWalkieNo(availableSetNumbers[0]);
    }
    setFormBanner(null);
  };

  const switchToNewPerson = () => {
    setEntryMode("new");
    setSelectedPersonId("");
    setName("");
    setPhone("");
    setPhotoDataUrl("");
    setFormBanner(null);
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormBanner(null);

    const finalDept = useCustomDept ? customDept.trim() : department.trim();
    if (!walkieNo.trim()) {
      setFormBanner({ type: "error", message: "Please enter Walkie-Talkie No." });
      return;
    }
    if (entryMode === "reuse" && !selectedPerson) {
      setFormBanner({
        type: "error",
        message: "Please select a saved person or switch to '+ New Person'.",
      });
      return;
    }
    if (entryMode === "new" && !name.trim()) {
      setFormBanner({
        type: "error",
        message: "Name is required.",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (isBrowserOnly) {
        const normalizedNo = normalizeWalkieNoClient(walkieNo);
        const activeSameSet = entries.find(
          (entry) => entry.status === "issued" && entry.walkieNo === normalizedNo
        );
        if (activeSameSet) {
          setFormBanner({
            type: "error",
            message: `Walkie-Talkie #${normalizedNo} is currently issued to ${activeSameSet.personName}. Please collect it first.`,
          });
          return;
        }
        const currentlyIssued = entries.filter(
          (entry) => entry.status === "issued"
        ).length;
        if (currentlyIssued >= settings.totalSets) {
          setFormBanner({
            type: "error",
            message: `All ${settings.totalSets} walkie-talkie sets are currently issued.`,
          });
          return;
        }

        const nowDate = new Date();
        const nowIso = nowDate.toISOString();
        const dateKey = getClientDateKey(nowDate);
        const nextPeople = people.map((p) => ({ ...p }));
        const nextDepts = [...settings.departments];

        let targetPerson =
          entryMode === "reuse" && selectedPerson
            ? nextPeople.find((p) => p.id === selectedPerson.id)
            : nextPeople.find(
                (p) =>
                  p.name.toLowerCase() === name.trim().toLowerCase() &&
                  p.department.toLowerCase() === finalDept.toLowerCase()
              );

        if (targetPerson) {
          if (name.trim()) targetPerson.name = name.trim();
          targetPerson.department = finalDept;
          if (phone.trim()) targetPerson.phone = phone.trim();
          if (photoDataUrl) targetPerson.photoUrl = photoDataUrl;
          targetPerson.lastWalkieNo = normalizedNo;
          targetPerson.updatedAt = nowIso;
        } else {
          targetPerson = {
            id: crypto.randomUUID(),
            name: name.trim(),
            department: finalDept,
            phone: phone.trim() || undefined,
            photoUrl: photoDataUrl || "",
            lastWalkieNo: normalizedNo,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          nextPeople.unshift(targetPerson);
        }

        if (
          targetPerson.department &&
          !nextDepts.includes(targetPerson.department)
        ) {
          nextDepts.push(targetPerson.department);
        }

        const newEntry: WalkieLogEntry = {
          id: crypto.randomUUID(),
          personId: targetPerson.id,
          personName: targetPerson.name,
          department: targetPerson.department,
          phone: targetPerson.phone,
          photoUrl: targetPerson.photoUrl,
          walkieNo: normalizedNo,
          inTime: nowIso,
          outTime: null,
          status: "issued",
          dateKey,
          notes: notes.trim() || undefined,
        };

        const nextEntries = [newEntry, ...entries];
        const nextSettings = { ...settings, departments: nextDepts };
        commitBrowserState(nextSettings, nextPeople, nextEntries);
        setWalkieNo(computeNextFreeWalkieNo(nextSettings.totalSets, nextEntries));
        setNotes("");
        setPhotoDataUrl("");
        if (entryMode === "new") {
          setName("");
          setPhone("");
          setCustomDept("");
          setUseCustomDept(false);
        } else {
          setSelectedPersonId("");
        }
        setFormBanner({
          type: "success",
          message: `Issued Walkie-Talkie #${newEntry.walkieNo} to ${newEntry.personName} (System In Time stamped).`,
        });
        return;
      }

      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personId: entryMode === "reuse" ? selectedPerson?.id : undefined,
          name: name.trim(),
          department: finalDept,
          phone: phone.trim(),
          photoDataUrl: photoDataUrl || undefined,
          walkieNo: walkieNo.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormBanner({
          type: "error",
          message: data.error || "Failed to issue walkie-talkie.",
        });
        return;
      }

      const freshRes = await fetch("/api/state", { cache: "no-store" });
      if (freshRes.ok) {
        const freshData: StoreData = await freshRes.json();
        setSettings(freshData.settings);
        setPeople(freshData.people);
        setEntries(freshData.entries);
        setWalkieNo(
          computeNextFreeWalkieNo(freshData.settings.totalSets, freshData.entries)
        );
      } else {
        setWalkieNo("");
      }
      setNotes("");
      setPhotoDataUrl("");
      if (entryMode === "new") {
        setName("");
        setPhone("");
        setCustomDept("");
        setUseCustomDept(false);
      } else {
        setSelectedPersonId("");
      }
      setFormBanner({
        type: "success",
        message: `Issued Walkie-Talkie #${data.entry.walkieNo} to ${data.entry.personName} (System In Time stamped).`,
      });
    } catch {
      setFormBanner({ type: "error", message: "Network error while issuing set." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnEntry = async (entryId: string) => {
    if (isBrowserOnly) {
      const target = entries.find((e) => e.id === entryId);
      if (!target || target.status === "returned") return;
      const nowIso = new Date().toISOString();
      const nextEntries = entries.map((e) =>
        e.id === entryId ? { ...e, outTime: nowIso, status: "returned" as const } : e
      );
      commitBrowserState(settings, people, nextEntries);
      setFormBanner({
        type: "success",
        message: `Collected Walkie-Talkie #${target.walkieNo} from ${target.personName} (System Out Time stamped).`,
      });
      return;
    }
    const res = await fetch(`/api/entries/${entryId}`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      setFormBanner({ type: "error", message: data.error || "Return failed." });
      return;
    }
    await refreshAll();
    setFormBanner({
      type: "success",
      message: `Collected Walkie-Talkie #${data.entry.walkieNo} from ${data.entry.personName} (System Out Time stamped).`,
    });
  };

  const handleDeleteEntry = async (entry: WalkieLogEntry) => {
    if (
      !window.confirm(
        `Delete log entry for ${entry.personName} (Set #${entry.walkieNo})?`
      )
    ) {
      return;
    }
    if (isBrowserOnly) {
      const nextEntries = entries.filter((e) => e.id !== entry.id);
      commitBrowserState(settings, people, nextEntries);
      return;
    }
    const res = await fetch(`/api/entries/${entry.id}`, { method: "DELETE" });
    if (res.ok) {
      await refreshAll();
    }
  };

  const handleQuickReturnByNo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickReturnNo.trim()) return;
    if (isBrowserOnly) {
      const normalizedNo = normalizeWalkieNoClient(quickReturnNo);
      const target = entries.find(
        (entry) => entry.status === "issued" && entry.walkieNo === normalizedNo
      );
      if (!target) {
        setFormBanner({
          type: "error",
          message: `No active (unreturned) entry found for Walkie-Talkie #${normalizedNo}.`,
        });
        return;
      }
      const nowIso = new Date().toISOString();
      const nextEntries = entries.map((entry) =>
        entry.id === target.id
          ? { ...entry, outTime: nowIso, status: "returned" as const }
          : entry
      );
      commitBrowserState(settings, people, nextEntries);
      setQuickReturnNo("");
      setFormBanner({
        type: "success",
        message: `Collected Walkie-Talkie #${target.walkieNo} from ${target.personName}.`,
      });
      return;
    }
    setQuickReturnBusy(true);
    try {
      const res = await fetch("/api/entries/return-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "byNumber", walkieNo: quickReturnNo.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormBanner({
          type: "error",
          message: data.error || "Could not find active set.",
        });
        return;
      }
      setQuickReturnNo("");
      await refreshAll();
      setFormBanner({
        type: "success",
        message: `Collected Walkie-Talkie #${data.entry.walkieNo} from ${data.entry.personName}.`,
      });
    } finally {
      setQuickReturnBusy(false);
    }
  };

  const handleCollectAllPending = async () => {
    if (issuedNowCount === 0) return;
    const scopeLabel = dateFilter
      ? `all ${filteredIssuedCount} active sets for ${dateFilter}`
      : `all ${issuedNowCount} currently issued sets`;
    if (
      !window.confirm(
        `Night Collection: Mark ${scopeLabel} as collected with current system time?`
      )
    ) {
      return;
    }
    if (isBrowserOnly) {
      const nowIso = new Date().toISOString();
      let count = 0;
      const nextEntries = entries.map((entry) => {
        if (
          entry.status === "issued" &&
          (!dateFilter || entry.dateKey === dateFilter)
        ) {
          count++;
          return { ...entry, outTime: nowIso, status: "returned" as const };
        }
        return entry;
      });
      commitBrowserState(settings, people, nextEntries);
      setFormBanner({
        type: "success",
        message: `Night collection complete: ${count} walkie-talkie set(s) stamped with Out Time.`,
      });
      return;
    }
    const res = await fetch("/api/entries/return-bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "all", dateKey: dateFilter || undefined }),
    });
    const data = await res.json();
    if (res.ok) {
      await refreshAll();
      setFormBanner({
        type: "success",
        message: `Night collection complete: ${data.count} walkie-talkie set(s) stamped with Out Time.`,
      });
    }
  };

  const handleSaveSettings = async (updated: AppSettings) => {
    if (isBrowserOnly) {
      commitBrowserState(updated, people, entries);
      return;
    }
    const res = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
    }
  };

  const handleSavePerson = async (payload: {
    id?: string;
    name: string;
    department: string;
    phone: string;
    photoDataUrl?: string;
  }): Promise<{ error?: string }> => {
    if (isBrowserOnly) {
      const now = new Date().toISOString();
      const nextDepts = [...settings.departments];
      if (payload.department && !nextDepts.includes(payload.department)) {
        nextDepts.push(payload.department);
      }
      let nextPeople: PersonProfile[];
      if (payload.id) {
        nextPeople = people.map((p) =>
          p.id === payload.id
            ? {
                ...p,
                name: payload.name,
                department: payload.department,
                phone: payload.phone || undefined,
                photoUrl: payload.photoDataUrl || p.photoUrl,
                updatedAt: now,
              }
            : p
        );
      } else {
        const created: PersonProfile = {
          id: crypto.randomUUID(),
          name: payload.name,
          department: payload.department,
          phone: payload.phone || undefined,
          photoUrl: payload.photoDataUrl || "",
          createdAt: now,
          updatedAt: now,
        };
        nextPeople = [created, ...people];
      }
      commitBrowserState(
        { ...settings, departments: nextDepts },
        nextPeople,
        entries
      );
      return {};
    }

    const url = payload.id ? `/api/people/${payload.id}` : "/api/people";
    const method = payload.id ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: payload.name,
        department: payload.department,
        phone: payload.phone,
        photoDataUrl: payload.photoDataUrl,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { error: data.error || "Failed to save person." };
    }
    await refreshAll();
    return {};
  };

  const handleDeletePerson = async (person: PersonProfile) => {
    if (
      !window.confirm(
        `Remove ${person.name} from saved reusable profiles? Past register logs will stay intact.`
      )
    ) {
      return;
    }
    if (isBrowserOnly) {
      const nextPeople = people.filter((p) => p.id !== person.id);
      if (selectedPersonId === person.id) {
        setSelectedPersonId("");
      }
      commitBrowserState(settings, nextPeople, entries);
      return;
    }
    const res = await fetch(`/api/people/${person.id}`, { method: "DELETE" });
    if (res.ok) {
      if (selectedPersonId === person.id) {
        setSelectedPersonId("");
      }
      await refreshAll();
    }
  };

  const handleSyncSwagatSeva = async () => {
    setSyncingSwagat(true);
    setFormBanner(null);
    try {
      const res = await fetch("/api/import/swagat-seva", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormBanner({
          type: "error",
          message: data.error || "Failed to sync from Swagat Seva.",
        });
        return;
      }

      if (isBrowserOnly && Array.isArray(data.parsedMembers)) {
        const merged = mergeSwagatMembersClient(
          settings,
          people,
          data.parsedMembers as SwagatParsedMember[]
        );
        commitBrowserState(merged.settings, merged.people, entries);
        setEntryMode("reuse");
        setFormBanner({
          type: "success",
          message: `Synced Swagat Seva: ${merged.addedCount} added, ${merged.updatedCount} updated (${merged.people.length} total saved people).`,
        });
        return;
      }

      await refreshAll();
      setEntryMode("reuse");
      setFormBanner({
        type: "success",
        message: `Synced Swagat Seva: ${data.addedCount} added, ${data.updatedCount} updated (${data.totalPeople} total saved people).`,
      });
    } catch {
      setFormBanner({
        type: "error",
        message: "Network error while syncing from Swagat Seva.",
      });
    } finally {
      setSyncingSwagat(false);
    }
  };

  const handleGetBackupData = async (): Promise<StoreData | null> => {
    if (isBrowserOnly) {
      return { settings, people, entries, persistenceMode: "browser-sync" };
    }
    const res = await fetch("/api/state", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as StoreData;
  };

  const handleRestoreBackupData = async (
    parsed: Partial<StoreData>
  ): Promise<boolean> => {
    if (isBrowserOnly) {
      const nextSettings = parsed.settings
        ? {
            ...settings,
            ...parsed.settings,
            departments:
              parsed.settings.departments && parsed.settings.departments.length > 0
                ? parsed.settings.departments
                : settings.departments,
          }
        : settings;
      const nextPeople = Array.isArray(parsed.people) ? parsed.people : people;
      const nextEntries = Array.isArray(parsed.entries) ? parsed.entries : entries;
      commitBrowserState(nextSettings, nextPeople, nextEntries);
      return true;
    }
    const res = await fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...parsed, forceRestore: true }),
    });
    if (!res.ok) return false;
    await refreshAll();
    return true;
  };

  // Filtered Register Entries
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (dateFilter && entry.dateKey !== dateFilter) return false;
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (deptFilter !== "all" && entry.department !== deptFilter) return false;
      if (q) {
        const matches =
          entry.personName.toLowerCase().includes(q) ||
          entry.department.toLowerCase().includes(q) ||
          entry.walkieNo.toLowerCase().includes(q) ||
          (entry.phone || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [entries, dateFilter, statusFilter, deptFilter, searchQuery]);

  const filteredIssuedCount = entries.filter(
    (e) => e.status === "issued" && (!dateFilter || e.dateKey === dateFilter)
  ).length;

  const returnedTodayCount = entries.filter(
    (e) => e.dateKey === (dateFilter || getTodayKey()) && e.status === "returned"
  ).length;

  const uniqueDates = useMemo(() => {
    const set = new Set<string>([getTodayKey()]);
    for (const e of entries) set.add(e.dateKey);
    return Array.from(set).sort().reverse();
  }, [entries]);

  const exportCsv = () => {
    const headers = [
      "Date",
      "Walkie No",
      "Name",
      "Department",
      "Phone",
      "In Time (Issued)",
      "Out Time (Collected)",
      "Status",
      "Notes",
    ];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filteredEntries.map((e) => {
      const inFmt = formatLocalDateTime(e.inTime);
      const outFmt = formatLocalDateTime(e.outTime);
      return [
        e.dateKey,
        e.walkieNo,
        e.personName,
        e.department,
        e.phone || "",
        `${inFmt.date} ${inFmt.time}`,
        e.outTime ? `${outFmt.date} ${outFmt.time}` : "Pending",
        e.status === "issued" ? "Out (With User)" : "Returned",
        e.notes || "",
      ]
        .map(escapeCell)
        .join(",");
    });
    const csv = [headers.map(escapeCell).join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `walkie-talkie-register-${dateFilter || "all"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredPeopleTab = useMemo(() => {
    const q = peopleTabQuery.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q)
    );
  }, [people, peopleTabQuery]);

  const previewPhotoUrl =
    photoDataUrl || (entryMode === "reuse" ? selectedPerson?.photoUrl || "" : "");

  return (
    <div className="min-h-screen bg-[#FCF8F2]">
      {/* Top Heritage Banner */}
      <header className="border-b border-amber-200/80 bg-gradient-to-r from-[#5D1414] via-[#7A1C1C] to-[#942917] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() =>
                setZoomImage({
                  url: "/event-poster.jpg",
                  title: settings.eventName,
                })
              }
              title="Click to view event logo"
              className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-amber-300/90 bg-white p-0.5 shadow-md transition hover:scale-105"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/event-poster.jpg"
                alt="Event Logo"
                className="h-full w-full rounded-full object-contain"
              />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-200 ring-1 ring-amber-300/30">
                  <Radio className="h-3 w-3" /> WALKIE-TALKIE DESK
                </span>
                <span className="text-xs font-medium text-amber-200/90">
                  {settings.eventSubtitle}
                </span>
              </div>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                {settings.eventName}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl bg-black/25 px-3.5 py-2 text-xs ring-1 ring-white/15">
              <Clock className="h-4 w-4 text-amber-300" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-200/80">
                  System Clock
                </div>
                <div className="font-mono text-xs font-semibold text-white">
                  {nowClock.toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: true,
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-bold text-[#4A1010] shadow transition hover:bg-amber-300"
            >
              <Settings className="h-4 w-4" />
              Total Sets: {settings.totalSets}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {initialData.persistenceMode === "browser-sync" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                <strong>Browser Backup Mode:</strong> Data is stored in this
                browser only. Add <strong>MONGODB_URI</strong> (like{" "}
                <code>vikaramart</code>) in Vercel Environment Variables to save
                permanently across all devices &amp; redeploys.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="rounded-lg bg-amber-200/80 px-2.5 py-1 font-semibold text-amber-950 hover:bg-amber-300/80"
            >
              Backup / Restore JSON
            </button>
          </div>
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Total Sets
              </span>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
              >
                <Edit3 className="h-3 w-3" /> Edit
              </button>
            </div>
            <div className="mt-2 text-3xl font-extrabold text-stone-900">
              {settings.totalSets}
            </div>
            <p className="mt-0.5 text-xs text-stone-500">Configured inventory</p>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Out Now (Morning/Active)
              </span>
              <Sun className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-amber-700">
              {issuedNowCount}
            </div>
            <p className="mt-0.5 text-xs text-stone-500">Currently with users</p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Available Sets
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div
              className={`mt-2 text-3xl font-extrabold ${
                availableNowCount === 0 ? "text-red-600" : "text-emerald-700"
              }`}
            >
              {availableNowCount}
            </div>
            <p className="mt-0.5 text-xs text-stone-500">Ready to issue</p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Collected (Night Return)
              </span>
              <Moon className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-indigo-700">
              {returnedTodayCount}
            </div>
            <p className="mt-0.5 text-xs text-stone-500">
              {dateFilter ? `On ${dateFilter}` : "Today"}
            </p>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/80 pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("register")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === "register"
                  ? "bg-[#7A1C1C] text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-amber-50"
              }`}
            >
              <History className="h-4 w-4" />
              Issue & Collect Register
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("board")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === "board"
                  ? "bg-[#7A1C1C] text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-amber-50"
              }`}
            >
              <Grid3X3 className="h-4 w-4" />
              Set Board (1–{settings.totalSets})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("people")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === "people"
                  ? "bg-[#7A1C1C] text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-amber-50"
              }`}
            >
              <Users className="h-4 w-4" />
              Saved People ({people.length})
            </button>
          </div>

          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {/* Global Banner */}
        {formBanner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              formBanner.type === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <span>{formBanner.message}</span>
            <button
              type="button"
              onClick={() => setFormBanner(null)}
              className="rounded-lg p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* TAB 1: DAILY REGISTER (ISSUE + COLLECT) */}
        {activeTab === "register" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT: ISSUE FORM */}
            <div className="lg:col-span-4">
              <div className="sticky top-4 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-stone-900">
                      Issue Walkie-Talkie
                    </h2>
                    <p className="text-xs text-stone-500">
                      Morning checkout • System stamps In Time
                    </p>
                  </div>
                  <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                    {availableNowCount} left
                  </span>
                </div>

                {/* Reuse vs New Toggle */}
                <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1">
                  <button
                    type="button"
                    onClick={() => setEntryMode("reuse")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      entryMode === "reuse"
                        ? "bg-white text-[#7A1C1C] shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Reuse Person ({people.length})
                  </button>
                  <button
                    type="button"
                    onClick={switchToNewPerson}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      entryMode === "new"
                        ? "bg-white text-[#7A1C1C] shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    New Person
                  </button>
                </div>

                <form onSubmit={handleIssueSubmit} className="mt-4 space-y-4">
                  {/* REUSE SAVED PERSON PICKER */}
                  {entryMode === "reuse" && (
                    <div className="space-y-2.5">
                      {people.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-4 text-center">
                          <p className="text-xs font-medium text-stone-700">
                            No saved people yet. Sync from Swagat Seva or add a person
                            below — their photo & details stay reusable!
                          </p>
                          <div className="mt-2.5 flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              onClick={handleSyncSwagatSeva}
                              disabled={syncingSwagat}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${
                                  syncingSwagat ? "animate-spin" : ""
                                }`}
                              />
                              {syncingSwagat ? "Syncing..." : "Sync Swagat Seva"}
                            </button>
                            <button
                              type="button"
                              onClick={switchToNewPerson}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#7A1C1C] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add First Person
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
                              <input
                                type="text"
                                placeholder="Search name, phone or dept..."
                                value={peoplePickerQuery}
                                onChange={(e) => setPeoplePickerQuery(e.target.value)}
                                className="w-full rounded-xl border border-stone-300 py-2 pr-3 pl-9 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={handleSyncSwagatSeva}
                              disabled={syncingSwagat}
                              title="Sync volunteers from SGVP Swagat Seva"
                              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${
                                  syncingSwagat ? "animate-spin" : ""
                                }`}
                              />
                              Sync
                            </button>
                          </div>

                          <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-2">
                            {filteredPickerPeople.length === 0 ? (
                              <p className="py-3 text-center text-xs text-stone-500">
                                No matching saved person.
                              </p>
                            ) : (
                              filteredPickerPeople.map((p) => {
                                const isSelected = p.id === selectedPersonId;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => selectSavedPerson(p)}
                                    className={`flex w-full items-center gap-2.5 rounded-lg border p-2 text-left transition ${
                                      isSelected
                                        ? "border-[#7A1C1C] bg-amber-50 ring-1 ring-[#7A1C1C]"
                                        : "border-transparent bg-white hover:border-amber-200 hover:bg-amber-50/40"
                                    }`}
                                  >
                                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                                      {p.photoUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          src={p.photoUrl}
                                          alt={p.name}
                                          className="h-full w-full object-cover"
                                        />
                                      ) : (
                                        <User className="m-2 h-5 w-5 text-stone-400" />
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-xs font-bold text-stone-900">
                                        {p.name}
                                      </div>
                                      <div className="truncate text-[11px] text-stone-500">
                                        {p.department}
                                        {p.lastWalkieNo
                                          ? ` • Usual #${p.lastWalkieNo}`
                                          : ""}
                                      </div>
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* PHOTO SECTION */}
                  {(entryMode === "new" || selectedPerson) && (
                    <>
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                            Photo {entryMode === "reuse" ? "(Reused)" : "(Optional)"}
                          </label>
                          {entryMode === "reuse" && selectedPerson?.photoUrl && (
                            <span className="text-[11px] font-medium text-emerald-700">
                              Auto-loaded from profile
                            </span>
                          )}
                        </div>
                        <PhotoCapture
                          previewUrl={previewPhotoUrl}
                          onChange={(dataUrl) => setPhotoDataUrl(dataUrl)}
                          compact={entryMode === "reuse"}
                        />
                      </div>

                      {/* NAME & DEPARTMENT */}
                      <div className="grid grid-cols-1 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                            Name *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Volunteer / Staff Name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                          />
                        </div>

                        <div>
                          <div className="mb-1 flex items-center justify-between">
                            <label className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                              Department (Optional)
                            </label>
                            <button
                              type="button"
                              onClick={() => setUseCustomDept((v) => !v)}
                              className="text-xs font-semibold text-amber-700 hover:underline"
                            >
                              {useCustomDept ? "Use dropdown" : "+ Custom dept"}
                            </button>
                          </div>
                          {useCustomDept ? (
                            <input
                              type="text"
                              placeholder="Enter department name (optional)"
                              value={customDept}
                              onChange={(e) => setCustomDept(e.target.value)}
                              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                            />
                          ) : (
                            <select
                              value={department}
                              onChange={(e) => setDepartment(e.target.value)}
                              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                            >
                              <option value="">No Department (Optional)</option>
                              {settings.departments.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      {/* WALKIE-TALKIE NO. & PHONE */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                            Walkie No. *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. 12"
                            value={walkieNo}
                            onChange={(e) => setWalkieNo(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm font-bold text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                            Mobile (Opt.)
                          </label>
                          <input
                            type="tel"
                            placeholder="Phone no."
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Quick Available Set Pills */}
                      {availableSetNumbers.length > 0 && (
                        <div>
                          <div className="mb-1 text-[11px] font-medium text-stone-500">
                            Quick pick available set:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {availableSetNumbers.slice(0, 12).map((num) => (
                              <button
                                key={num}
                                type="button"
                                onClick={() => setWalkieNo(num)}
                                className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold transition ${
                                  walkieNo === num
                                    ? "border-[#7A1C1C] bg-[#7A1C1C] text-white"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                }`}
                              >
                                #{num}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* SYSTEM GENERATED IN TIME DISPLAY */}
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-amber-900">
                            In Time (System Generated)
                          </span>
                          <span className="rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                            Auto
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-xs font-semibold text-stone-700">
                          {nowClock.toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}{" "}
                          •{" "}
                          {nowClock.toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                            hour12: true,
                          })}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting || availableNowCount === 0}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7A1C1C] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#611515] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <LogIn className="h-4 w-4" />
                        {submitting
                          ? "Issuing..."
                          : "Issue Walkie-Talkie (Stamp In Time)"}
                      </button>
                    </>
                  )}
                </form>
              </div>
            </div>

            {/* RIGHT: REGISTER TABLE + NIGHT COLLECT CONTROLS */}
            <div className="space-y-4 lg:col-span-8">
              {/* Quick Night Collect Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <form
                  onSubmit={handleQuickReturnByNo}
                  className="flex flex-1 items-center gap-2"
                >
                  <div className="relative flex-1">
                    <Radio className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-indigo-500" />
                    <input
                      type="text"
                      placeholder="Quick Night Collect: Enter Walkie No. (e.g. 12) + Enter"
                      value={quickReturnNo}
                      onChange={(e) => setQuickReturnNo(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 py-2 pr-3 pl-9 text-sm text-stone-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={quickReturnBusy || !quickReturnNo.trim()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Collect Set
                  </button>
                </form>

                {filteredIssuedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleCollectAllPending}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                  >
                    <Moon className="h-3.5 w-3.5" />
                    Collect All Pending ({filteredIssuedCount})
                  </button>
                )}
              </div>

              {/* Register Filters */}
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[180px] flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
                    <input
                      type="text"
                      placeholder="Search name, dept, or walkie no..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 py-2 pr-3 pl-9 text-xs text-stone-900 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700"
                  >
                    <option value="">All Dates</option>
                    {uniqueDates.map((d) => (
                      <option key={d} value={d}>
                        {d === getTodayKey() ? `Today (${d})` : d}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(
                        e.target.value as "all" | "issued" | "returned"
                      )
                    }
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700"
                  >
                    <option value="all">All Status</option>
                    <option value="issued">Out Now (Pending)</option>
                    <option value="returned">Collected (Returned)</option>
                  </select>

                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700"
                  >
                    <option value="all">All Departments</option>
                    {settings.departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>

                {/* Register Table */}
                <div className="mt-4 overflow-x-auto">
                  {filteredEntries.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-stone-200 py-12 text-center">
                      <Radio className="mx-auto h-8 w-8 text-stone-300" />
                      <p className="mt-2 text-sm font-medium text-stone-600">
                        No walkie-talkie entries found for this filter.
                      </p>
                      <p className="mt-1 text-xs text-stone-400">
                        Issue a walkie-talkie from the left form to log an entry.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50/80 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          <th className="rounded-tl-lg px-3 py-2.5">Photo & Name</th>
                          <th className="px-3 py-2.5">Department</th>
                          <th className="px-3 py-2.5">Set No.</th>
                          <th className="px-3 py-2.5">In Time (Issued)</th>
                          <th className="px-3 py-2.5">Out Time (Collected)</th>
                          <th className="rounded-tr-lg px-3 py-2.5 text-right">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {filteredEntries.map((entry) => {
                          const inFmt = formatLocalDateTime(entry.inTime);
                          const outFmt = formatLocalDateTime(entry.outTime);
                          const isOut = entry.status === "issued";

                          return (
                            <tr
                              key={entry.id}
                              className={`transition hover:bg-amber-50/30 ${
                                isOut ? "bg-amber-50/20" : ""
                              }`}
                            >
                              <td className="px-3 py-3">
                                <div className="flex items-center gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      entry.photoUrl &&
                                      setZoomImage({
                                        url: entry.photoUrl,
                                        title: `${entry.personName} (${entry.department})`,
                                      })
                                    }
                                    className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100"
                                  >
                                    {entry.photoUrl ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={entry.photoUrl}
                                        alt={entry.personName}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <User className="m-2.5 h-5 w-5 text-stone-400" />
                                    )}
                                  </button>
                                  <div>
                                    <div className="font-bold text-stone-900">
                                      {entry.personName}
                                    </div>
                                    {entry.phone && (
                                      <div className="text-[11px] text-stone-500">
                                        {entry.phone}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="px-3 py-3">
                                {entry.department ? (
                                  <span className="inline-flex rounded-lg bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-700">
                                    {entry.department}
                                  </span>
                                ) : (
                                  <span className="text-stone-400">—</span>
                                )}
                              </td>

                              <td className="px-3 py-3">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-xs font-extrabold ${
                                    isOut
                                      ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                                      : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                                  }`}
                                >
                                  #{entry.walkieNo}
                                </span>
                              </td>

                              <td className="px-3 py-3 font-mono">
                                <div className="font-semibold text-stone-800">
                                  {inFmt.time}
                                </div>
                                <div className="text-[10px] text-stone-400">
                                  {inFmt.date}
                                </div>
                              </td>

                              <td className="px-3 py-3 font-mono">
                                {isOut ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-sans text-[11px] font-semibold text-amber-800">
                                    With User
                                  </span>
                                ) : (
                                  <>
                                    <div className="font-semibold text-emerald-800">
                                      {outFmt.time}
                                    </div>
                                    <div className="text-[10px] text-stone-400">
                                      {outFmt.date}
                                    </div>
                                  </>
                                )}
                              </td>

                              <td className="px-3 py-3 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {isOut ? (
                                    <button
                                      type="button"
                                      onClick={() => handleReturnEntry(entry.id)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-indigo-800"
                                    >
                                      <LogOut className="h-3 w-3" /> Collect
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const person = people.find(
                                          (p) => p.id === entry.personId
                                        );
                                        if (person) {
                                          selectSavedPerson(person);
                                        }
                                      }}
                                      title="Reuse person for a new issue"
                                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                    >
                                      <RefreshCw className="h-3 w-3" /> Re-issue
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEntry(entry)}
                                    title="Delete entry"
                                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SET BOARD (1..N) */}
        {activeTab === "board" && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Live Walkie-Talkie Set Board (1 to {settings.totalSets})
                </h2>
                <p className="text-xs text-stone-500">
                  Click any green set to issue it, or click &ldquo;Collect&rdquo; on an
                  issued set to stamp Out Time.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Available ({availableNowCount})
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-800">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Issued ({issuedNowCount})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {Array.from({ length: settings.totalSets }, (_, idx) => {
                const setNo = String(idx + 1);
                const active = activeByWalkieNo.get(setNo);

                if (active) {
                  const inFmt = formatLocalDateTime(active.inTime);
                  return (
                    <div
                      key={setNo}
                      className="flex flex-col justify-between rounded-xl border border-amber-300 bg-amber-50/70 p-3 shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-extrabold text-amber-900">
                          #{setNo}
                        </span>
                        <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          OUT
                        </span>
                      </div>

                      <div className="my-2.5 flex items-center gap-2">
                        <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-amber-200 bg-white">
                          {active.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={active.photoUrl}
                              alt={active.personName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <User className="m-1.5 h-5 w-5 text-stone-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-stone-900">
                            {active.personName}
                          </div>
                          <div className="truncate text-[10px] text-stone-600">
                            {active.department}
                          </div>
                          <div className="font-mono text-[10px] text-stone-500">
                            In: {inFmt.time}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleReturnEntry(active.id)}
                        className="w-full rounded-lg bg-indigo-700 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-800"
                      >
                        Collect
                      </button>
                    </div>
                  );
                }

                return (
                  <button
                    key={setNo}
                    type="button"
                    onClick={() => {
                      setWalkieNo(setNo);
                      setActiveTab("register");
                    }}
                    className="flex flex-col items-start justify-between rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-mono text-sm font-extrabold text-emerald-900">
                        #{setNo}
                      </span>
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        FREE
                      </span>
                    </div>
                    <div className="mt-4 text-[11px] font-medium text-emerald-700">
                      Click to issue →
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: SAVED PEOPLE (REUSABLE PROFILES) */}
        {activeTab === "people" && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Saved People (Reusable Profiles)
                </h2>
                <p className="text-xs text-stone-500">
                  Photo, name & department are stored once and reused across all event
                  days.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Search people..."
                    value={peopleTabQuery}
                    onChange={(e) => setPeopleTabQuery(e.target.value)}
                    className="rounded-xl border border-stone-300 py-2 pr-3 pl-9 text-xs text-stone-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSyncSwagatSeva}
                  disabled={syncingSwagat}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncingSwagat ? "animate-spin" : ""}`}
                  />
                  {syncingSwagat ? "Syncing..." : "Sync from Swagat Seva"}
                </button>
                <button
                  type="button"
                  onClick={() => setPersonModalTarget("new")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A1C1C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#611515]"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Add Person
                </button>
              </div>
            </div>

            {filteredPeopleTab.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-200 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-stone-300" />
                <p className="mt-2 text-sm font-medium text-stone-600">
                  No saved profiles yet.
                </p>
                <p className="mt-1 text-xs text-stone-400">
                  People are saved automatically when you issue a walkie-talkie, or you
                  can pre-register them here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPeopleTab.map((person) => {
                  const activeEntry = entries.find(
                    (e) => e.personId === person.id && e.status === "issued"
                  );
                  return (
                    <div
                      key={person.id}
                      className="flex items-center gap-3.5 rounded-xl border border-stone-200 bg-stone-50/50 p-3.5 transition hover:border-amber-300 hover:bg-white"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          person.photoUrl &&
                          setZoomImage({
                            url: person.photoUrl,
                            title: `${person.name} (${person.department})`,
                          })
                        }
                        className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-white"
                      >
                        {person.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={person.photoUrl}
                            alt={person.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="m-4 h-6 w-6 text-stone-400" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-stone-900">
                          {person.name}
                        </div>
                        <div className="truncate text-xs font-medium text-amber-800">
                          {person.department}
                        </div>
                        <div className="mt-0.5 text-[11px] text-stone-500">
                          {person.phone ? `${person.phone} • ` : ""}
                          {person.lastWalkieNo
                            ? `Last Set #${person.lastWalkieNo}`
                            : "No set yet"}
                        </div>
                        {activeEntry && (
                          <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            Currently holds #{activeEntry.walkieNo}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            selectSavedPerson(person);
                            setActiveTab("register");
                          }}
                          className="rounded-lg bg-[#7A1C1C] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#611515]"
                        >
                          Issue
                        </button>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPersonModalTarget(person)}
                            title="Edit profile"
                            className="rounded-lg p-1 text-stone-500 hover:bg-stone-200 hover:text-stone-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePerson(person)}
                            title="Delete profile"
                            className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Modals */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          persistenceMode={initialData.persistenceMode}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
          onGetBackupData={handleGetBackupData}
          onRestoreBackupData={handleRestoreBackupData}
        />
      )}

      {personModalTarget && (
        <PersonModal
          person={personModalTarget === "new" ? null : personModalTarget}
          departments={settings.departments}
          onClose={() => setPersonModalTarget(null)}
          onSavePerson={handleSavePerson}
        />
      )}

      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-md overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              className="absolute top-4 right-4 rounded-full bg-black/60 p-1.5 text-white hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImage.url}
              alt={zoomImage.title}
              className="max-h-[75vh] w-full rounded-xl object-contain"
            />
            <p className="mt-2 text-center text-xs font-semibold text-stone-700">
              {zoomImage.title}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
