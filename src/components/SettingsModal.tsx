"use client";

import React, { useRef, useState } from "react";
import { Download, Plus, Settings, Trash2, Upload, X } from "lucide-react";
import type { AppSettings, PersistenceMode, StoreData } from "@/lib/types";

interface SettingsModalProps {
  settings: AppSettings;
  persistenceMode?: PersistenceMode;
  onClose: () => void;
  onSave: (updated: AppSettings) => Promise<void>;
  onRestored: () => Promise<void>;
}

export default function SettingsModal({
  settings,
  persistenceMode,
  onClose,
  onSave,
  onRestored,
}: SettingsModalProps) {
  const [totalSets, setTotalSets] = useState(String(settings.totalSets));
  const [eventName, setEventName] = useState(settings.eventName);
  const [eventSubtitle, setEventSubtitle] = useState(settings.eventSubtitle);
  const [departments, setDepartments] = useState<string[]>(settings.departments);
  const [newDept, setNewDept] = useState("");
  const [saving, setSaving] = useState(false);
  const [backupMsg, setBackupMsg] = useState("");
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddDept = () => {
    const trimmed = newDept.trim();
    if (!trimmed) return;
    if (!departments.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
      setDepartments((prev) => [...prev, trimmed]);
    }
    setNewDept("");
  };

  const handleRemoveDept = (dept: string) => {
    if (departments.length <= 1) return;
    setDepartments((prev) => prev.filter((d) => d !== dept));
  };

  const handleDownloadBackup = async () => {
    setBackupMsg("");
    const res = await fetch("/api/state", { cache: "no-store" });
    if (!res.ok) return;
    const data: StoreData = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `walkie-talkie-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg("Backup JSON downloaded.");
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<StoreData>;
      const res = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed, forceRestore: true }),
      });
      if (!res.ok) {
        setBackupMsg("Invalid backup file.");
        return;
      }
      await onRestored();
      setBackupMsg("Backup restored successfully!");
    } catch {
      setBackupMsg("Could not read JSON backup file.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTotal = Math.max(1, Math.min(5000, Number(totalSets) || 1));
    setSaving(true);
    try {
      await onSave({
        eventName: eventName.trim() || settings.eventName,
        eventSubtitle: eventSubtitle.trim(),
        totalSets: parsedTotal,
        departments,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-amber-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Event & Inventory Settings
              </h2>
              <p className="text-xs text-stone-500">
                Storage:{" "}
                {persistenceMode === "cloud-kv"
                  ? "Cloud Database (Redis Connected)"
                  : persistenceMode === "browser-sync"
                    ? "Browser Backup Mode (Add Upstash Redis in Vercel Storage)"
                    : "Local Disk (data/store.json)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
              Total Walkie-Talkie Sets
            </label>
            <input
              type="number"
              min={1}
              max={5000}
              required
              value={totalSets}
              onChange={(e) => setTotalSets(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
            />
            <p className="mt-1 text-xs text-stone-500">
              Sets are numbered 1 to {Math.max(1, Number(totalSets) || 1)} on the Set Board.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                Event Name
              </label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                Dates / Venue Subtitle
              </label>
              <input
                type="text"
                value={eventSubtitle}
                onChange={(e) => setEventSubtitle(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
              Departments ({departments.length})
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add new department..."
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddDept();
                  }
                }}
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddDept}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>

            <div className="mt-2.5 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              {departments.map((dept) => (
                <span
                  key={dept}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700"
                >
                  {dept}
                  {departments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveDept(dept)}
                      className="text-stone-400 hover:text-red-600"
                      title={`Remove ${dept}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-stone-600">
              Data Backup & Restore (All People, Photos & Logs)
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <Download className="h-3.5 w-3.5" /> Download JSON Backup
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>
            {backupMsg && (
              <p className="mt-2 text-xs font-medium text-emerald-700">{backupMsg}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#7A1C1C] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#611515] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
