import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { EventForm, FormAnswer, FormResponse, OptionalRegistrationField } from "@space-kharagpur/api";

export type ResponseColumn = { key: string; label: string; value: (r: FormResponse) => string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatSubmittedAt(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

function answerText(answer: FormAnswer | undefined): string {
  const v = answer?.value;
  if (v === null || v === undefined) return "";
  return Array.isArray(v) ? v.join("; ") : String(v);
}

const STANDARD: { key: OptionalRegistrationField; label: string }[] = [
  { key: "roll_no", label: "Roll No" },
  { key: "hall", label: "Hall" },
  { key: "year", label: "Year" },
  { key: "position", label: "Category" },
  { key: "category", label: "Group" },
];

/**
 * The columns of a form's responses, in order: Submitted At, User Name,
 * Contact, then the standard fields the form asks (registration forms),
 * then every one of the form's own questions in the form's order.
 */
export function responseColumns(form: EventForm): ResponseColumn[] {
  const hidden = form.hidden_fields ?? [];
  const columns: ResponseColumn[] = [
    { key: "submitted_at", label: "Submitted At", value: (r) => formatSubmittedAt(r.submittedAt) },
    { key: "name", label: "User Name", value: (r) => r.name ?? "" },
    {
      key: "contact",
      label: "Contact",
      value: (r) => [r.email, r.phone].filter(Boolean).join(" / "),
    },
  ];
  if (form.kind === "registration") {
    for (const field of STANDARD) {
      if (!hidden.includes(field.key)) {
        columns.push({ key: field.key, label: field.label, value: (r) => r.standard[field.key] ?? "" });
        if (field.key === "position") {
          columns.push({
            key: "family_count",
            label: "Family Members",
            value: (r) => r.standard.family_count ?? "0",
          });
        }
      }
    }
    if (form.ask_prasad) {
      columns.push({ key: "prasad", label: "Prasad", value: (r) => r.standard.prasad ?? "" });
    }
  }
  for (const q of form.questions ?? []) {
    columns.push({ key: `q:${q.id}`, label: q.label, value: (r) => answerText(r.answers[q.id]) });
  }
  if (form.kind === "registration") {
    columns.push({ key: "status", label: "Status", value: (r) => (r.status === "duplicate" ? "Duplicate" : "Valid") });
    columns.push({ key: "code", label: "Pass Code", value: (r) => r.code ?? "" });
  }
  return columns;
}

/**
 * One CSV cell. Quoted when it holds a comma, quote or line break, quotes
 * doubled. A leading = or @ (or +/- not starting a number) is prefixed with
 * an apostrophe so Sheets/Excel never run a typed answer as a formula.
 */
function cell(text: string): string {
  let t = text;
  if (/^[=@]/.test(t) || /^[+-](?![\d\s])/.test(t)) t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function buildCsv(columns: ResponseColumn[], rows: FormResponse[]): string {
  const lines = [columns.map((c) => cell(c.label)).join(",")];
  for (const r of rows) lines.push(columns.map((c) => cell(c.value(r))).join(","));
  // BOM so Excel reads it as UTF-8 (names in Bengali/Hindi, ₹, emoji).
  return `﻿${lines.join("\r\n")}\r\n`;
}

export function csvFileName(title: string, now = new Date()): string {
  const safe = title.trim().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "Form";
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `${safe}_Responses_${date}.csv`;
}

/**
 * Saves the CSV where the admin can open it in Google Sheets or Excel.
 * Android: asks which folder (e.g. Downloads) and writes the file there;
 * if that's cancelled, falls back to the share sheet. iPhone: share sheet
 * (Save to Files, Sheets, Mail…). Web: an ordinary browser download.
 * Returns a short description of where it went.
 */
export async function saveCsv(fileName: string, csv: string): Promise<"saved" | "shared" | "cancelled"> {
  if (Platform.OS === "web") {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return "saved";
  }

  if (Platform.OS === "android") {
    const saf = FileSystem.StorageAccessFramework;
    const permission = await saf.requestDirectoryPermissionsAsync();
    if (permission.granted) {
      const uri = await saf.createFileAsync(permission.directoryUri, fileName.replace(/\.csv$/, ""), "text/csv");
      await FileSystem.writeAsStringAsync(uri, csv, { encoding: FileSystem.EncodingType.UTF8 });
      return "saved";
    }
  }

  const path = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(path, csv, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) return "cancelled";
  await Sharing.shareAsync(path, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
    dialogTitle: fileName,
  });
  return "shared";
}
