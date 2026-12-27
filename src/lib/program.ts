import { asset } from "@/lib/asset";
import type { ProgramDay, TripProgram } from "@/lib/types";

const MONTHS: Record<string, number> = {
  JAN: 1,
  FEV: 2,
  MAR: 3,
  ABR: 4,
  MAI: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  SET: 9,
  OUT: 10,
  NOV: 11,
  DEZ: 12,
};

const HEADER =
  /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s+(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)(?![A-Za-zÀ-ÿ])(?:\s*\([^)]*\))?(?:\s*[-–]\s*(\d{1,2})\s+(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)(?![A-Za-zÀ-ÿ])\s*(?:\([^)]*\))?)?\s*(.*)$/i;

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function yearForMonth(month: number, start?: string, end?: string) {
  const startYear = start ? Number(start.slice(0, 4)) : new Date().getFullYear();
  const startMonth = start ? Number(start.slice(5, 7)) : 1;
  const endYear = end ? Number(end.slice(0, 4)) : startYear;
  if (endYear > startYear && month < startMonth) return endYear;
  return startYear;
}

function whoFrom(title: string, body: string) {
  const first = body.split("\n")[0]?.trim().toUpperCase() ?? "";
  const hay = `${title} ${first}`.toUpperCase();
  if (hay.includes("AMBAS")) return "Ambas as famílias";
  if (hay.includes("FAMILIA 1") || hay.includes("FAMÍLIA 1") || hay.includes("FAMILIA 1")) {
    return "Família 1";
  }
  if (hay.includes("FAMILIA 2") || hay.includes("FAMÍLIA 2")) return "Família 2";
  return "";
}

export function parseProgramText(
  text: string,
  options: { start?: string; end?: string; fileName: string },
): TripProgram {
  const lines = text.replace(/\u00a0/g, " ").split(/\r?\n/);
  const days: ProgramDay[] = [];
  let current: (ProgramDay & { bodyLines: string[] }) | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    const match = HEADER.exec(line);
    if (match) {
      if (current) {
        days.push({
          start: current.start,
          end: current.end,
          label: current.label,
          title: current.title,
          body: current.bodyLines.join("\n").trim(),
          who: current.who,
        });
      }
      const day1 = Number(match[1]);
      const day2 = Number(match[2] || match[4] || match[1]);
      const month1 = MONTHS[match[3].toUpperCase()];
      const month2 = MONTHS[(match[5] || match[3]).toUpperCase()];
      const title = (match[6] || "").trim();
      const label = title ? line.slice(0, match.index + match[0].lastIndexOf(title)).trim() : line;
      current = {
        start: iso(yearForMonth(month1, options.start, options.end), month1, day1),
        end: iso(yearForMonth(month2, options.start, options.end), month2, day2),
        label: label.replace(/\s+/g, " "),
        title,
        body: "",
        who: "",
        bodyLines: [],
      };
      continue;
    }
    if (!current) continue;
    if (!current.title && line) {
      current.title = line;
      continue;
    }
    current.bodyLines.push(raw.replace(/\u00a0/g, " ").trimEnd());
  }

  if (current) {
    days.push({
      start: current.start,
      end: current.end,
      label: current.label,
      title: current.title || current.label,
      body: current.bodyLines.join("\n").trim(),
      who: "",
    });
  }

  for (const day of days) {
    if (!day.title) day.title = day.label;
    day.who = whoFrom(day.title, day.body);
  }

  return {
    fileName: options.fileName,
    title: "Programa da viagem",
    rangeLabel: days.length
      ? `${days[0].label} → ${days[days.length - 1].label}`
      : options.fileName,
    days,
    uploadedAt: new Date().toISOString(),
  };
}

export async function extractPdfText(file: Blob) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = asset("/pdf.worker.min.mjs");
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let current = "";
    let lastY: number | null = null;
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = item.transform?.[5] ?? 0;
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        if (current.trim()) lines.push(current.trim());
        current = item.str;
      } else {
        current = current ? `${current} ${item.str}` : item.str;
      }
      lastY = y;
    }
    if (current.trim()) lines.push(current.trim());
    pages.push(lines.join("\n"));
  }
  return pages.join("\n");
}

export function daysForDate(days: ProgramDay[], date: string) {
  return days.filter((day) => day.start <= date && date <= day.end);
}

export function uniqueProgramDates(days: ProgramDay[]) {
  const dates = new Set<string>();
  for (const day of days) {
    const cursor = new Date(`${day.start}T12:00:00`);
    const last = new Date(`${day.end}T12:00:00`);
    while (cursor <= last) {
      dates.add(cursor.toISOString().slice(0, 10));
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return [...dates];
}

export function programAsset(path: string) {
  return asset(path);
}
