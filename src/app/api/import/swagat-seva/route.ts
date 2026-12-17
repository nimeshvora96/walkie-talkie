import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";

const DEFAULT_SWAGAT_URL =
  "https://lime-bee-814446.hostingersite.com/sgvp-swagat-seva/";

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePhone(raw: string): string {
  return raw.replace(/\D+/g, "");
}

interface ParsedMember {
  name: string;
  phone: string;
  department: string;
  photoUrl: string;
}

function parseSwagatHtml(html: string): ParsedMember[] {
  const tbodyMatch = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const bodyHtml = tbodyMatch ? tbodyMatch[1] : html;
  const rowMatches = bodyHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];

  const members: ParsedMember[] = [];
  for (const rowHtml of rowMatches) {
    const cells = rowHtml.match(/<td[^>]*>[\s\S]*?<\/td>/gi) || [];
    if (cells.length < 4) continue;

    const photoCell = cells[1] || "";
    const nameCell = cells[2] || "";
    const phoneCell = cells[3] || "";
    const locationCell = cells[7] || "";

    const name = stripTags(nameCell);
    if (!name) continue;

    const imgMatch = photoCell.match(/<img[^>]+src=["']([^"']+)["']/i);
    const photoUrl =
      imgMatch && imgMatch[1].startsWith("http") ? imgMatch[1].trim() : "";

    const phone = stripTags(phoneCell);
    const department = stripTags(locationCell);

    members.push({ name, phone, department, photoUrl });
  }

  return members;
}

export async function POST(req: NextRequest) {
  try {
    let targetUrl = DEFAULT_SWAGAT_URL;
    try {
      const body = await req.json();
      if (typeof body?.url === "string" && body.url.trim()) {
        const parsed = new URL(body.url.trim());
        if (parsed.hostname === "lime-bee-814446.hostingersite.com") {
          targetUrl = parsed.toString();
        }
      }
    } catch {
      // Optional JSON body; fall back to default URL
    }

    const res = await fetch(targetUrl, {
      cache: "no-store",
      headers: {
        "User-Agent": "SGVP-Walkie-Talkie-Manager/1.0",
      },
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to fetch Swagat Seva page (HTTP ${res.status}).` },
        { status: 502 }
      );
    }

    const html = await res.text();
    const parsedMembers = parseSwagatHtml(html);

    if (parsedMembers.length === 0) {
      return NextResponse.json(
        { error: "No volunteer rows found on the Swagat Seva page." },
        { status: 422 }
      );
    }

    const summary = await updateStore((store) => {
      const now = new Date().toISOString();
      let addedCount = 0;
      let updatedCount = 0;

      for (const member of parsedMembers) {
        const memberPhoneDigits = normalizePhone(member.phone);

        const existing = store.people.find((p) => {
          const pDigits = normalizePhone(p.phone || "");
          if (memberPhoneDigits.length >= 8 && pDigits.length >= 8) {
            return pDigits === memberPhoneDigits;
          }
          return p.name.toLowerCase() === member.name.toLowerCase();
        });

        if (
          member.department &&
          !store.settings.departments.some(
            (d) => d.toLowerCase() === member.department.toLowerCase()
          )
        ) {
          store.settings.departments.push(member.department);
        }

        if (existing) {
          existing.name = member.name;
          if (member.department) existing.department = member.department;
          if (member.phone) existing.phone = member.phone;
          if (member.photoUrl) existing.photoUrl = member.photoUrl;
          existing.updatedAt = now;
          updatedCount++;
        } else {
          store.people.push({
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
        parsedRows: parsedMembers.length,
        addedCount,
        updatedCount,
        totalPeople: store.people.length,
        parsedMembers,
      };
    });

    return NextResponse.json(summary);
  } catch {
    return NextResponse.json(
      { error: "Error importing data from Swagat Seva." },
      { status: 500 }
    );
  }
}
