import mongoose, { Schema } from "mongoose";

const WalkieSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    eventName: { type: String, required: true },
    eventSubtitle: { type: String, default: "" },
    totalSets: { type: Number, required: true, default: 50 },
    departments: { type: [String], default: [] },
  },
  { timestamps: true }
);

const WalkiePersonSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    department: { type: String, default: "" },
    phone: { type: String },
    photoUrl: { type: String, default: "" },
    lastWalkieNo: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false }
);

const WalkieEntrySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    personId: { type: String, required: true, index: true },
    personName: { type: String, required: true },
    department: { type: String, default: "" },
    phone: { type: String },
    photoUrl: { type: String, default: "" },
    walkieNo: { type: String, required: true, index: true },
    inTime: { type: String, required: true },
    outTime: { type: String, default: null },
    status: { type: String, enum: ["issued", "returned"], required: true },
    dateKey: { type: String, required: true, index: true },
    notes: { type: String },
  },
  { versionKey: false }
);

export const WalkieSettingModel =
  mongoose.models.WalkieSetting ||
  mongoose.model("WalkieSetting", WalkieSettingSchema, "walkie_settings");

export const WalkiePersonModel =
  mongoose.models.WalkiePerson ||
  mongoose.model("WalkiePerson", WalkiePersonSchema, "walkie_people");

export const WalkieEntryModel =
  mongoose.models.WalkieEntry ||
  mongoose.model("WalkieEntry", WalkieEntrySchema, "walkie_entries");
