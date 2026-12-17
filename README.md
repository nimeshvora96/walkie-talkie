# Walkie-Talkie Management System

Event Walkie-Talkie inventory & daily issue/collection register built with **Next.js (App Router)**, **TypeScript**, and **Tailwind CSS** for **SGVP Suvarna Jayanti Mahotsav (17–22 December 2026)**.

## Features

- **Total Walkie-Talkie Set Configuration**: Set and update total available sets (e.g. `50`), view live counts (`Total`, `Out Now`, `Available`, `Collected`), and inspect every unit `#1..N` on the **Set Board**.
- **Morning Issue & Night Collection Register**:
  - Tracks **Photo** (live webcam capture or file upload), **Name**, **Department**, **Walkie-Talkie No.**, **In Time**, and **Out Time**.
  - **System-Generated Timestamps**: Both `In Time` (on issue) and `Out Time` (on collection) are automatically stamped by the server and cannot be manually altered.
  - **Quick Night Collect**: Return by Walkie-Talkie number (`Enter` to stamp Out Time) or **Collect All Pending** at end of day.
- **Reusable People Profiles**: Once a person is added (photo, name, department, optional phone), their profile is saved in the **Saved People** directory and can be selected in one click for future shifts/days.
- **Local Persistence & CSV Export**: Stores data in `data/store.json` and photos in `data/photos/` (git-ignored), with one-click CSV export.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
