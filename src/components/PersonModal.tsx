"use client";

import React, { useState } from "react";
import { UserPlus, X } from "lucide-react";
import type { PersonProfile } from "@/lib/types";
import PhotoCapture from "./PhotoCapture";

interface PersonModalProps {
  person?: PersonProfile | null;
  departments: string[];
  onClose: () => void;
  onSaved: (person: PersonProfile) => void;
}

export default function PersonModal({
  person,
  departments,
  onClose,
  onSaved,
}: PersonModalProps) {
  const [name, setName] = useState(person?.name || "");
  const [department, setDepartment] = useState(person?.department || "");
  const [customDept, setCustomDept] = useState("");
  const [useCustomDept, setUseCustomDept] = useState(false);
  const [phone, setPhone] = useState(person?.phone || "");
  const [newPhotoDataUrl, setNewPhotoDataUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const previewUrl = newPhotoDataUrl || person?.photoUrl || "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const finalDept = useCustomDept ? customDept.trim() : department.trim();
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }

    setSaving(true);
    try {
      const url = person ? `/api/people/${person.id}` : "/api/people";
      const method = person ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          department: finalDept,
          phone: phone.trim(),
          photoDataUrl: newPhotoDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save person.");
        return;
      }
      onSaved(data.person);
      onClose();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                {person ? "Edit Reusable Profile" : "Add Reusable Person"}
              </h2>
              <p className="text-xs text-stone-500">
                Photo, name & department can be reused anytime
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
              Photo (Optional)
            </label>
            <PhotoCapture
              previewUrl={previewUrl}
              onChange={(dataUrl) => setNewPhotoDataUrl(dataUrl)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
              Full Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Rameshbhai Patel"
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
                {useCustomDept ? "Choose from list" : "+ New department"}
              </button>
            </div>
            {useCustomDept ? (
              <input
                type="text"
                placeholder="Enter custom department (optional)"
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
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600">
              Mobile No. (Optional)
            </label>
            <input
              type="tel"
              placeholder="e.g. 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-stone-200 pt-3">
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
              {saving ? "Saving..." : person ? "Update Profile" : "Save Profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
