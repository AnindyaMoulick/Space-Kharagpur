import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type {
  AppEvent,
  CheckInResult,
  CheckInType,
  EventForm,
  EventSummary,
  FormQuestion,
  PublicForm,
  SubmitFormResult,
} from "../types";

// Forms & Attendance: events, forms and the shared dropdown settings.
// Same shape as queries/services.ts: keys, fetch-fn + useQuery hook,
// mutations that invalidate on success. All of these tables are admin-only
// under RLS (see the forms-and-attendance migration).

/**
 * Where the public form pages live: the app's web build, hosted on EAS
 * Hosting (Phase 3). Override with EXPO_PUBLIC_PUBLIC_WEB_URL once the real
 * address is known.
 */
export const PUBLIC_WEB_URL = (process.env.EXPO_PUBLIC_PUBLIC_WEB_URL || "https://space-kharagpur.expo.app").replace(
  /\/+$/,
  "",
);

/** The public link for a form, as shared on WhatsApp and encoded in its QR. */
export function publicFormUrl(slug: string): string {
  return `${PUBLIC_WEB_URL}/f/${slug}`;
}

export const eventsKeys = {
  all: ["events"] as const,
  detail: (id: string) => ["events", id] as const,
  forms: (eventId: string) => ["events", eventId, "forms"] as const,
  form: (formId: string) => ["forms", formId] as const,
  allForms: ["forms"] as const,
  formCounts: (eventId: string) => ["events", eventId, "form-counts"] as const,
  settings: ["app-settings"] as const,
  summary: (eventId: string) => ["events", eventId, "summary"] as const,
};

// ---- Events ---------------------------------------------------------------

/** Newest first. Hidden (test/old) events are left out unless asked for. */
export async function fetchEvents(includeHidden: boolean): Promise<AppEvent[]> {
  let query = supabase.from("events").select("*").order("starts_at", { ascending: false });
  if (!includeHidden) query = query.eq("is_hidden", false);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export function useEvents(includeHidden = false) {
  return useQuery({
    queryKey: [...eventsKeys.all, { includeHidden }],
    queryFn: () => fetchEvents(includeHidden),
  });
}

export function useEvent(eventId: string | undefined) {
  return useQuery({
    queryKey: eventsKeys.detail(eventId ?? ""),
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("*").eq("id", eventId as string).single();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(eventId),
  });
}

export type EventInput = Pick<
  AppEvent,
  "name" | "description" | "location_type" | "venue" | "starts_at" | "ends_at" | "capacity" | "reg_charge" | "status"
>;

export function useSaveEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<AppEvent> & { id?: string }) => {
      if (id) {
        const { data, error } = await supabase.from("events").update(input).eq("id", id).select().single();
        if (error) throw error;
        return data;
      }
      const { data: session } = await supabase.auth.getSession();
      const { data, error } = await supabase
        .from("events")
        .insert({ ...(input as EventInput), created_by: session.session?.user.id ?? null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: eventsKeys.all });
      queryClient.setQueryData(eventsKeys.detail(data.id), data);
    },
  });
}

export function useDeleteEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("events").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: eventsKeys.all }),
  });
}

// ---- Forms ----------------------------------------------------------------

export function useEventForms(eventId: string | undefined) {
  return useQuery({
    queryKey: eventsKeys.forms(eventId ?? ""),
    queryFn: async (): Promise<EventForm[]> => {
      const { data, error } = await supabase
        .from("forms")
        .select("*")
        .eq("event_id", eventId as string)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: Boolean(eventId),
  });
}

/** Every form, newest first: the "copy questions from" list. */
export function useAllForms() {
  return useQuery({
    queryKey: eventsKeys.allForms,
    queryFn: async (): Promise<EventForm[]> => {
      const { data, error } = await supabase.from("forms").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useForm(formId: string | undefined) {
  return useQuery({
    queryKey: eventsKeys.form(formId ?? ""),
    queryFn: async (): Promise<EventForm> => {
      const { data, error } = await supabase.from("forms").select("*").eq("id", formId as string).single();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(formId),
  });
}

/** Valid registrations per form for one event: { [formId]: count }. */
export function useFormRegistrationCounts(eventId: string | undefined) {
  return useQuery({
    queryKey: eventsKeys.formCounts(eventId ?? ""),
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase
        .from("registrations")
        .select("form_id")
        .eq("event_id", eventId as string)
        .eq("status", "valid");
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data) counts[row.form_id] = (counts[row.form_id] ?? 0) + 1;
      return counts;
    },
    enabled: Boolean(eventId),
  });
}

export type FormInput = Pick<
  EventForm,
  "event_id" | "kind" | "title" | "description" | "questions" | "status" | "deadline" | "ask_seva" | "ask_prasad" | "hidden_fields" | "positions"
> & { source_form_id?: string | null };

export function useSaveForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<FormInput> & { id?: string }) => {
      if (id) {
        const { data, error } = await supabase
          .from("forms")
          .update({ ...input, updated_at: new Date().toISOString() })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return data;
      }
      const { data: session } = await supabase.auth.getSession();
      const { data, error } = await supabase
        .from("forms")
        .insert({ ...(input as FormInput), created_by: session.session?.user.id ?? null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: eventsKeys.allForms });
      if (data.event_id) queryClient.invalidateQueries({ queryKey: eventsKeys.forms(data.event_id) });
      queryClient.setQueryData(eventsKeys.form(data.id), data);
    },
  });
}

export function useDeleteForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (form: Pick<EventForm, "id" | "event_id">) => {
      const { error } = await supabase.from("forms").delete().eq("id", form.id);
      if (error) throw error;
      return form;
    },
    onSuccess: (form) => {
      queryClient.invalidateQueries({ queryKey: eventsKeys.allForms });
      if (form.event_id) queryClient.invalidateQueries({ queryKey: eventsKeys.forms(form.event_id) });
    },
  });
}

/** A fresh, unique id for a new question (stable across edits). */
export function newQuestionId(): string {
  return `q_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

/** Copies questions with new ids, so two forms never share question ids. */
export function cloneQuestions(questions: FormQuestion[]): FormQuestion[] {
  return questions.map((q) => ({ ...q, id: newQuestionId(), options: q.options ? [...q.options] : undefined }));
}

// ---- Shared dropdown lists (halls, years, positions, categories) ----------

export type FormListSettings = {
  halls: string[];
  years: string[];
  positions: string[];
  categories: string[];
};

const LIST_KEYS = ["halls", "years", "positions", "categories"] as const;

export function useFormListSettings() {
  return useQuery({
    queryKey: eventsKeys.settings,
    queryFn: async (): Promise<FormListSettings> => {
      const { data, error } = await supabase.from("app_settings").select("key, value").in("key", [...LIST_KEYS]);
      if (error) throw error;
      const out: FormListSettings = { halls: [], years: [], positions: [], categories: [] };
      for (const row of data) {
        if ((LIST_KEYS as readonly string[]).includes(row.key) && Array.isArray(row.value)) {
          out[row.key as keyof FormListSettings] = row.value.map(String);
        }
      }
      return out;
    },
  });
}

export function useSaveFormList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ key, values }: { key: keyof FormListSettings; values: string[] }) => {
      const { data: session } = await supabase.auth.getSession();
      const { error } = await supabase.from("app_settings").upsert({
        key,
        value: values,
        updated_by: session.session?.user.id ?? null,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: eventsKeys.settings });
      queryClient.invalidateQueries({ queryKey: ["public-form"] });
    },
  });
}

/**
 * Replaces the options of one choice/dropdown question on a form, found by
 * the form's public slug. Admin-only (forms RLS: manage_events).
 */
/** Saves one form's Category options (the public form's admin "+"). */
export function useSaveFormPositions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ slug, positions }: { slug: string; positions: string[] }) => {
      const { error } = await supabase.from("forms").update({ positions }).eq("slug", slug.toLowerCase());
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["public-form"] });
      queryClient.invalidateQueries({ queryKey: eventsKeys.allForms });
    },
  });
}

export function useSaveQuestionOptions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ slug, questionId, options }: { slug: string; questionId: string; options: string[] }) => {
      const { data: form, error } = await supabase
        .from("forms")
        .select("id, questions")
        .eq("slug", slug.toLowerCase())
        .single();
      if (error) throw error;
      const questions = (form.questions as FormQuestion[]).map((q) => (q.id === questionId ? { ...q, options } : q));
      const { error: updateError } = await supabase.from("forms").update({ questions }).eq("id", form.id);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["public-form"] });
      queryClient.invalidateQueries({ queryKey: eventsKeys.allForms });
    },
  });
}

// ---- Summary --------------------------------------------------------------

/** event_summary(): live counts for one event (admins and viewers). */
export function useEventSummary(eventId: string | undefined) {
  return useQuery({
    queryKey: eventsKeys.summary(eventId ?? ""),
    queryFn: async (): Promise<EventSummary> => {
      const { data, error } = await supabase.rpc("event_summary", { for_event: eventId as string });
      if (error) throw error;
      return data;
    },
    enabled: Boolean(eventId),
  });
}

// ---- Check-in (admins and scanners) ---------------------------------------

/**
 * check_in(): marks a pass as checked in for the event or for prasad.
 * `scanned` is the raw QR text (SSF:REG:<code>) or a typed code. Pass
 * `eventId` to reject passes for a different event as wrong_event.
 * A repeat scan is not an error: it comes back as "already".
 */
export function useCheckIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      scanned,
      type,
      eventId,
    }: {
      scanned: string;
      type: CheckInType;
      eventId?: string | null;
    }): Promise<CheckInResult> => {
      const { data, error } = await supabase.rpc("check_in", {
        scanned,
        scan_type: type,
        for_event: eventId ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, { eventId }) => {
      if (eventId) queryClient.invalidateQueries({ queryKey: eventsKeys.summary(eventId) });
    },
  });
}

// ---- Public form (no sign-in needed) --------------------------------------

/** get_public_form(): null when the link's code doesn't exist. */
export function usePublicForm(slug: string | undefined) {
  return useQuery({
    queryKey: ["public-form", slug ?? ""],
    queryFn: async (): Promise<PublicForm | null> => {
      const { data, error } = await supabase.rpc("get_public_form", { form_slug: slug as string });
      if (error) throw error;
      return data ?? null;
    },
    enabled: Boolean(slug),
    // A form being filled in must not refetch and reset under the person.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

/** submit_form(): the database validates and blocks duplicates. */
export async function submitPublicForm(slug: string, payload: Record<string, unknown>): Promise<SubmitFormResult> {
  const { data, error } = await supabase.rpc("submit_form", { form_slug: slug, payload });
  if (error) throw new Error(error.message);
  return data;
}
