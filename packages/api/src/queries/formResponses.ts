import { useQuery } from "@tanstack/react-query";
import { supabase } from "../client";
import type { EventForm, FeedbackResponse, FormAnswer, Registration } from "../types";

/**
 * Every submission of one form, newest first, in one shape for the admin's
 * response viewer and CSV export. Registration forms read `registrations`
 * (which also carries the standard fields: name, email, phone, roll no…),
 * feedback forms read `feedback_responses`. RLS: manage_events.
 */
export type FormResponse = {
  id: string;
  submittedAt: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  /** Registration forms: "valid" or "duplicate". */
  status: string | null;
  /** Standard registration fields, by column name (roll_no, hall, year, position, category, prasad). */
  standard: Record<string, string | null>;
  /** Answers to the form's own questions, by question id. */
  answers: Record<string, FormAnswer>;
  /** Pass code, registration forms only. */
  code: string | null;
  /** Registration forms: prasad check-in done for this pass. */
  prasadServed?: boolean;
};

function byId(answers: FormAnswer[] | null | undefined): Record<string, FormAnswer> {
  const out: Record<string, FormAnswer> = {};
  for (const a of answers ?? []) if (a?.id) out[a.id] = a;
  return out;
}

export const formResponsesKey = (formId: string) => ["forms", formId, "responses"] as const;

export function useFormResponses(form: Pick<EventForm, "id" | "kind"> | undefined) {
  return useQuery({
    queryKey: formResponsesKey(form?.id ?? ""),
    enabled: Boolean(form),
    queryFn: async (): Promise<FormResponse[]> => {
      if (!form) return [];
      if (form.kind === "registration") {
        const { data, error } = await supabase
          .from("registrations")
          .select("*, check_ins(type)")
          .eq("form_id", form.id)
          .order("submitted_at", { ascending: false });
        if (error) throw error;
        type Row = Registration & { check_ins: { type: string }[] | null };
        return (data as unknown as Row[]).map((r) => ({
          id: r.id,
          submittedAt: r.submitted_at,
          name: r.name,
          email: r.email,
          phone: r.phone,
          status: r.status,
          code: r.code,
          prasadServed: (r.check_ins ?? []).some((c) => c.type === "prasad"),
          standard: {
            roll_no: r.roll_no,
            hall: r.hall,
            year: r.year,
            position: r.position,
            category: r.category,
            family_count: r.family_count == null ? null : String(r.family_count),
            prasad: r.prasad,
          },
          answers: byId(r.answers),
        }));
      }
      const { data, error } = await supabase
        .from("feedback_responses")
        .select("*, devotee:devotees(name, email, mobile)")
        .eq("form_id", form.id)
        .order("submitted_at", { ascending: false });
      if (error) throw error;
      type Row = FeedbackResponse & { devotee: { name: string | null; email: string | null; mobile: string | null } | null };
      return (data as unknown as Row[]).map((r) => ({
        id: r.id,
        submittedAt: r.submitted_at,
        name: r.devotee?.name ?? null,
        email: r.devotee?.email ?? null,
        phone: r.devotee?.mobile ?? null,
        status: null,
        code: null,
        standard: {},
        answers: byId(r.answers),
      }));
    },
  });
}

/** Response counts per form id (valid registrations, or feedback responses). */
export function useFormResponseCounts(forms: Pick<EventForm, "id" | "kind">[] | undefined) {
  const ids = (forms ?? []).map((f) => f.id).sort();
  return useQuery({
    queryKey: ["forms", "response-counts", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async (): Promise<Record<string, number>> => {
      const counts: Record<string, number> = {};
      const [regs, feedback] = await Promise.all([
        supabase.from("registrations").select("form_id").in("form_id", ids).eq("status", "valid"),
        supabase.from("feedback_responses").select("form_id").in("form_id", ids),
      ]);
      if (regs.error) throw regs.error;
      if (feedback.error) throw feedback.error;
      for (const row of [...regs.data, ...feedback.data]) counts[row.form_id] = (counts[row.form_id] ?? 0) + 1;
      return counts;
    },
  });
}
