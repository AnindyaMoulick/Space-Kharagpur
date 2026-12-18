import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { formatAadhaarNumber, type TicketPassenger, type TrainTicket, type Yatra, type YatraRoom } from "@space-kharagpur/api";
import {
  ageFrom,
  dash,
  dateRange,
  formatShortDate,
  GENDER_LABEL,
  MODE_LABEL,
  PAYMENT_LABEL,
  ROOM_TYPE_LABEL,
  rupees,
  type Person,
} from "../components/yatra/shared";

// Live Yatra reports: built from the data on screen every time, never
// stored. One Report shape feeds the on-screen view, the WhatsApp text,
// the CSV and the print page.

export type ReportType = "registrations" | "families" | "rooms" | "tickets" | "payments" | "gender";

export const REPORT_TYPES: { value: ReportType; label: string }[] = [
  { value: "registrations", label: "Devotee-wise" },
  { value: "families", label: "Family-wise" },
  { value: "rooms", label: "Rooms" },
  { value: "tickets", label: "Train & Seats" },
  { value: "payments", label: "Payments" },
  { value: "gender", label: "Gender count" },
];

export type ReportSection = {
  heading?: string;
  columns: string[];
  rows: string[][];
  footer?: string;
};

export type Report = {
  title: string;
  /** Short "label: value" lines shown above the tables. */
  summary: string[];
  sections: ReportSection[];
};

type Inputs = {
  type: ReportType;
  people: Person[];
  rooms: YatraRoom[];
  roomOf: Map<string, string>;
  tickets: TrainTicket[];
  passengers: TicketPassenger[];
};

const genderOf = (p: Person) => (p.gender ? GENDER_LABEL[p.gender] : "—");
const ageOf = (p: Person) => dash(ageFrom(p.dateOfBirth));
const balance = (p: Person) => Math.max(0, Number(p.registration.amount_due) - Number(p.registration.amount_paid));

export function buildReport({ type, people, rooms, roomOf, tickets, passengers }: Inputs): Report {
  const total = people.length;
  const male = people.filter((p) => p.gender === "male").length;
  const female = people.filter((p) => p.gender === "female").length;
  const counts = [`Total: ${total}`, `Male: ${male}`, `Female: ${female}`];

  switch (type) {
    case "registrations":
      return {
        title: "Registration List (devotee-wise)",
        summary: counts,
        sections: [
          {
            columns: ["#", "Name", "Gender", "Age", "Mobile", "Aadhaar", "Family", "Spiritual Guide", "Payment"],
            rows: [...people]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((p, i) => [
                String(i + 1),
                p.name,
                genderOf(p),
                ageOf(p),
                dash(p.mobile),
                p.aadhaarNumber ? formatAadhaarNumber(p.aadhaarNumber) : dash(null),
                p.familyName,
                dash(p.spiritualGuide),
                PAYMENT_LABEL[p.registration.payment_status],
              ]),
          },
        ],
      };

    case "families": {
      const groups = new Map<string, Person[]>();
      for (const p of people) {
        const key = p.familyHeadId ?? `solo:${p.id}`;
        groups.set(key, [...(groups.get(key) ?? []), p]);
      }
      const sections = [...groups.values()]
        .sort((a, b) => (a[0]?.familyName ?? "").localeCompare(b[0]?.familyName ?? ""))
        .map((list): ReportSection => {
          const due = list.reduce((s, p) => s + Number(p.registration.amount_due), 0);
          const paid = list.reduce((s, p) => s + Number(p.registration.amount_paid), 0);
          return {
            heading: `${list[0]?.familyName ?? "—"} family (${list.length})`,
            columns: ["Name", "Relation", "Gender", "Age", "Payment"],
            rows: list.map((p) => [p.name, dash(p.relation), genderOf(p), ageOf(p), PAYMENT_LABEL[p.registration.payment_status]]),
            footer: `Due ${rupees(due)} · Paid ${rupees(paid)} · Balance ${rupees(Math.max(0, due - paid))}`,
          };
        });
      return { title: "Registration List (family-wise)", summary: [...counts, `Families: ${groups.size}`], sections };
    }

    case "rooms": {
      const sections: ReportSection[] = rooms.map((room) => {
        const list = people.filter((p) => roomOf.get(p.id) === room.id);
        return {
          heading: `${room.room_name}${room.place ? ` · ${room.place}` : ""} · ${ROOM_TYPE_LABEL[room.type]} · ${list.length}/${room.capacity}`,
          columns: ["Name", "Gender", "Age", "Family"],
          rows: list.map((p) => [p.name, genderOf(p), ageOf(p), p.familyName]),
        };
      });
      const unassigned = people.filter((p) => !roomOf.has(p.id));
      if (unassigned.length) {
        sections.push({
          heading: `Unassigned (${unassigned.length})`,
          columns: ["Name", "Gender", "Age", "Family"],
          rows: unassigned.map((p) => [p.name, genderOf(p), ageOf(p), p.familyName]),
        });
      }
      return {
        title: "Room Allocation",
        summary: [`Rooms: ${rooms.length}`, `Beds: ${rooms.reduce((s, r) => s + r.capacity, 0)}`, `Assigned: ${total - unassigned.length}`, `Unassigned: ${unassigned.length}`],
        sections,
      };
    }

    case "tickets": {
      const ids = new Set(people.map((p) => p.id));
      const byId = new Map(people.map((p) => [p.id, p]));
      const sections: ReportSection[] = tickets.map((t) => {
        const list = passengers.filter((x) => x.ticket_id === t.id && ids.has(x.registration_id));
        return {
          heading: `${t.journey} · ${[t.train_number, t.train_name].filter(Boolean).join(" ") || "Train"} · ${formatShortDate(t.travel_date)} · PNR ${dash(t.pnr)}`,
          columns: ["Name", "Gender", "Coach", "Seat/Berth"],
          rows: list.map((x) => {
            const p = byId.get(x.registration_id);
            return [p?.name ?? "—", p ? genderOf(p) : "—", dash(x.coach), dash(x.seat)];
          }),
          footer: t.booked_by ? `Booked by ${t.booked_by}` : undefined,
        };
      });
      const journeys = [...new Set(tickets.map((t) => t.journey))];
      for (const j of journeys) {
        const on = new Set(
          passengers.filter((x) => tickets.find((t) => t.id === x.ticket_id)?.journey === j).map((x) => x.registration_id),
        );
        const missing = people.filter((p) => !on.has(p.id));
        if (missing.length) {
          sections.push({
            heading: `No ${j} ticket (${missing.length})`,
            columns: ["Name", "Gender", "Family"],
            rows: missing.map((p) => [p.name, genderOf(p), p.familyName]),
          });
        }
      }
      return {
        title: "Train Tickets & Seats",
        summary: [`Tickets: ${tickets.length}`, `Seats: ${passengers.filter((x) => ids.has(x.registration_id)).length}`, `Registered: ${total}`],
        sections,
      };
    }

    case "payments": {
      const due = people.reduce((s, p) => s + Number(p.registration.amount_due), 0);
      const paid = people.reduce((s, p) => s + Number(p.registration.amount_paid), 0);
      const owing = people.filter((p) => balance(p) > 0).sort((a, b) => balance(b) - balance(a));
      const byMode = new Map<string, number>();
      for (const p of people) {
        if (Number(p.registration.amount_paid) > 0) {
          const mode = p.registration.payment_mode ? MODE_LABEL[p.registration.payment_mode] : "Not set";
          byMode.set(mode, (byMode.get(mode) ?? 0) + Number(p.registration.amount_paid));
        }
      }
      return {
        title: "Payment Summary",
        summary: [
          `Total due: ${rupees(due)}`,
          `Collected: ${rupees(paid)}`,
          `Pending: ${rupees(Math.max(0, due - paid))}`,
          `Paid: ${people.filter((p) => p.registration.payment_status === "paid").length}`,
          `Partial: ${people.filter((p) => p.registration.payment_status === "partial").length}`,
          `Pending: ${people.filter((p) => p.registration.payment_status === "pending").length}`,
        ],
        sections: [
          {
            heading: `Collected by mode`,
            columns: ["Mode", "Amount"],
            rows: [...byMode.entries()].map(([m, amt]) => [m, rupees(amt)]),
          },
          {
            heading: `Who owes (${owing.length})`,
            columns: ["Name", "Family", "Mobile", "Due", "Paid", "Balance"],
            rows: owing.map((p) => [
              p.name,
              p.familyName,
              dash(p.mobile),
              rupees(p.registration.amount_due),
              rupees(p.registration.amount_paid),
              rupees(balance(p)),
            ]),
          },
        ],
      };
    }

    case "gender": {
      const unset = total - male - female;
      const children = people.filter((p) => {
        const a = ageFrom(p.dateOfBirth);
        return a != null && a < 12;
      }).length;
      return {
        title: "Gender-wise Count",
        summary: counts,
        sections: [
          {
            columns: ["Group", "Count"],
            rows: [
              ["Male", String(male)],
              ["Female", String(female)],
              ...(unset ? [["Not set", String(unset)]] : []),
              ["Children under 12", String(children)],
              ["Total", String(total)],
            ],
          },
        ],
      };
    }
  }
}

function headerLines(yatra: Yatra): string[] {
  return [yatra.name, [yatra.place, dateRange(yatra.start_date, yatra.end_date)].filter(Boolean).join(" · ")];
}

function generatedOn(): string {
  return new Date().toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Clean plain text for WhatsApp: *bold* headings, one line per person. */
export function reportToText(report: Report, yatra: Yatra): string {
  const [name, sub] = headerLines(yatra);
  const lines = [`*${name}*`, sub ?? "", `_${report.title}_`, "", report.summary.join(" | ")];
  for (const s of report.sections) {
    lines.push("");
    if (s.heading) lines.push(`*${s.heading}*`);
    if (!s.rows.length) lines.push("(none)");
    s.rows.forEach((row, i) => {
      const cells = s.columns[0] === "#" ? row.slice(1) : row;
      const prefix = s.columns[0] === "#" ? `${row[0]}. ` : `${i + 1}. `;
      lines.push(prefix + cells.filter((c) => c && c !== "—").join(" – "));
    });
    if (s.footer) lines.push(`_${s.footer}_`);
  }
  lines.push("", `Generated ${generatedOn()} · SPACE Kharagpur`);
  return lines.join("\n");
}

function csvCell(text: string): string {
  let t = text;
  if (/^[=@]/.test(t) || /^[+-](?![\d\s])/.test(t)) t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function reportToCsv(report: Report, yatra: Yatra): string {
  const [name, sub] = headerLines(yatra);
  const lines: string[][] = [[name ?? ""], [sub ?? ""], [report.title], [report.summary.join(" | ")], []];
  for (const s of report.sections) {
    if (s.heading) lines.push([s.heading]);
    lines.push(s.columns);
    lines.push(...s.rows);
    if (s.footer) lines.push([s.footer]);
    lines.push([]);
  }
  // BOM so Excel reads it as UTF-8 (₹, Bengali/Hindi names).
  return `﻿${lines.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function reportFileName(report: Report, yatra: Yatra, ext: string): string {
  const safe = (s: string) => s.trim().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
  const d = new Date();
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `${safe(yatra.name) || "Yatra"}_${safe(report.title)}_${date}.${ext}`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A printer-friendly page: yatra name and dates on top, plain tables. */
export function reportToHtml(report: Report, yatra: Yatra): string {
  const [name, sub] = headerLines(yatra);
  const sections = report.sections
    .map(
      (s) => `
      ${s.heading ? `<h3>${esc(s.heading)}</h3>` : ""}
      <table><thead><tr>${s.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${s.rows.length ? s.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${s.columns.length}">None</td></tr>`}</tbody></table>
      ${s.footer ? `<p class="foot">${esc(s.footer)}</p>` : ""}`,
    )
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name ?? "Yatra")} – ${esc(report.title)}</title>
<style>
  body { font-family: -apple-system, Roboto, "Segoe UI", sans-serif; color: #111; margin: 24px; }
  h1 { font-size: 20px; margin: 0; } h2 { font-size: 15px; font-weight: 600; margin: 4px 0 2px; }
  .sub { color: #444; font-size: 13px; margin: 0 0 12px; } .summary { font-size: 13px; margin: 8px 0 16px; }
  h3 { font-size: 14px; margin: 18px 0 6px; } table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #999; padding: 4px 6px; text-align: left; } th { background: #eee; }
  .foot { font-size: 12px; color: #444; margin: 4px 0 0; } .gen { margin-top: 24px; font-size: 11px; color: #666; }
  tr { page-break-inside: avoid; }
</style></head><body>
<h1>${esc(name ?? "")}</h1><p class="sub">${esc(sub ?? "")}</p>
<h2>${esc(report.title)}</h2><p class="summary">${esc(report.summary.join("  ·  "))}</p>
${sections}
<p class="gen">Generated ${esc(generatedOn())} · SPACE Kharagpur</p>
</body></html>`;
}

/**
 * Print: on the web, the browser's print dialog (Save as PDF lives there).
 * On a phone, the page goes to the share sheet as a temporary file: open it
 * in Chrome or Safari and use Print / Save as PDF from there. Nothing is
 * kept in app storage.
 */
export async function printReport(html: string, fileName: string): Promise<void> {
  if (Platform.OS === "web") {
    const w = window.open("", "_blank");
    if (!w) throw new Error("Allow pop-ups to print.");
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
    return;
  }
  const path = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(path, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
  await Sharing.shareAsync(path, { mimeType: "text/html", UTI: "public.html", dialogTitle: fileName });
}
