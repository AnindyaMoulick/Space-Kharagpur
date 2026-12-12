-- Forms & Attendance module — Phase 1: tables, roles, security, public RPCs.
--
-- What this adds (all new; no existing table or policy is changed except
-- one new nullable column on devotees):
--   events, seva_types, event_seva, forms, registrations, check_ins,
--   event_volunteers, email_log, event_photos, app_settings,
--   feedback_responses
--
-- Who can do what:
--   * Anyone, signed in or not (the `anon` role), can open a public form
--     and submit it — but only through get_public_form() /
--     submit_form(), never by touching the tables. Those functions check
--     the form is open, validate the answers, and block duplicates.
--   * devotees.role adds Scanner and Viewer on top of the existing
--     is_admin flag. Admin = is_admin true (unchanged). Scanner may run
--     check_in(). Viewer may read the summary numbers.
--   * Everything else in this module is admin-only, enforced by RLS.
--
-- Run this once in the Supabase SQL editor for the live project.

-- =========================================================================
-- Roles
-- =========================================================================

alter table devotees add column if not exists role text;
alter table devotees drop constraint if exists devotees_role_check;
alter table devotees
  add constraint devotees_role_check check (role in ('scanner', 'viewer'));

comment on column devotees.role is
  'Forms & Attendance role. null = ordinary devotee. Admins are still marked by is_admin; this only adds scanner (check-in only) and viewer (summary counts only).';

-- 'admin' | 'scanner' | 'viewer' | null for the signed-in caller.
create or replace function app_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select case
    when d.is_admin then 'admin'
    else d.role
  end
  from devotees d
  where d.id = auth.uid();
$$;
grant execute on function app_role() to authenticated;

create or replace function can_scan()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(app_role() in ('admin', 'scanner'), false);
$$;
grant execute on function can_scan() to authenticated;

create or replace function can_view_summaries()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(app_role() in ('admin', 'viewer'), false);
$$;
grant execute on function can_view_summaries() to authenticated;

-- Short random code, upper-case hex. Used for registration codes and form
-- slugs. Uniqueness is enforced by the column's unique index; callers retry.
create or replace function short_code(len integer)
returns text
language sql
volatile
as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, len));
$$;

-- =========================================================================
-- Tables
-- =========================================================================

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  location_type text not null default 'physical'
    check (location_type in ('physical', 'virtual', 'hybrid')),
  venue text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity integer check (capacity is null or capacity > 0),
  reg_charge numeric(10, 2) not null default 0 check (reg_charge >= 0),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'canceled', 'completed')),
  -- Hides test and old events from every event picker without deleting them.
  is_hidden boolean not null default false,
  created_by uuid references devotees (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint events_ends_after_starts check (ends_at > starts_at)
);

create table if not exists seva_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists event_seva (
  event_id uuid not null references events (id) on delete cascade,
  seva_type_id uuid not null references seva_types (id) on delete cascade,
  people_needed integer not null default 0 check (people_needed >= 0),
  primary key (event_id, seva_type_id)
);

create table if not exists forms (
  id uuid primary key default gen_random_uuid(),
  -- Short code in the public link: <web app>/f/<slug>. Short so the form
  -- QR stays small and scans easily from a poster.
  slug text not null unique default lower(short_code(8)),
  event_id uuid references events (id) on delete cascade,
  kind text not null default 'registration' check (kind in ('registration', 'feedback')),
  title text not null,
  description text,
  -- Custom questions, after the fixed fields. Each item:
  --   { "id": "q_ab12", "type": "short_text" | "long_text" | "single_choice"
  --     | "multi_choice" | "dropdown" | "number" | "date" | "rating",
  --     "label": "…", "required": true, "options": ["…"] }
  -- The fixed registration fields (name, email, phone, roll no, hall, year,
  -- position, category, prasad, seva) are real columns on registrations,
  -- so filters and duplicate checks always work, on every form.
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  source_form_id uuid references forms (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'closed')),
  deadline timestamptz,
  ask_seva boolean not null default true,
  ask_prasad boolean not null default true,
  created_by uuid references devotees (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists registrations (
  id uuid primary key default gen_random_uuid(),
  -- What the personal QR encodes, as "SSF:REG:<code>".
  code text not null unique,
  form_id uuid not null references forms (id) on delete cascade,
  event_id uuid references events (id) on delete cascade,
  name text not null,
  email text not null,
  phone text,
  roll_no text,
  hall text,
  year text,
  position text,
  category text,
  prasad text check (prasad in ('normal', 'phalahar')),
  seva_type_ids uuid[] not null default '{}',
  -- Every custom question's label and answer, so a response still reads
  -- correctly after the form's questions are edited.
  answers jsonb not null default '[]'::jsonb,
  status text not null default 'valid' check (status in ('valid', 'duplicate')),
  -- For a duplicate: the original registration whose QR was re-sent.
  duplicate_of uuid references registrations (id) on delete cascade,
  submitted_at timestamptz not null default now()
);

-- One valid registration per form per email, and per roll number. These
-- are what make duplicate blocking race-proof.
create unique index if not exists registrations_one_email_per_form
  on registrations (form_id, lower(email)) where status = 'valid';
create unique index if not exists registrations_one_roll_per_form
  on registrations (form_id, upper(roll_no)) where status = 'valid' and roll_no is not null;
create index if not exists registrations_event on registrations (event_id, status);

create table if not exists check_ins (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references registrations (id) on delete cascade,
  event_id uuid references events (id) on delete cascade,
  type text not null check (type in ('event', 'prasad')),
  scanned_by uuid references devotees (id) on delete set null,
  scanned_at timestamptz not null default now(),
  -- A second scan of the same type is rejected, not counted twice.
  unique (registration_id, type)
);
create index if not exists check_ins_event on check_ins (event_id, type);

create table if not exists event_volunteers (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references registrations (id) on delete cascade,
  event_id uuid references events (id) on delete cascade,
  seva_type_id uuid not null references seva_types (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'assigned')),
  created_at timestamptz not null default now(),
  unique (registration_id, seva_type_id)
);
create index if not exists event_volunteers_event on event_volunteers (event_id, seva_type_id);

create table if not exists email_log (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  type text not null check (type in ('qr', 'invite', 'volunteer_confirmation')),
  event_id uuid references events (id) on delete set null,
  registration_id uuid references registrations (id) on delete set null,
  result text not null check (result in ('sent', 'failed', 'skipped')),
  error text,
  sent_at timestamptz not null default now()
);
create index if not exists email_log_sent_at on email_log (sent_at desc);

create table if not exists event_photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  storage_path text not null,
  caption text,
  uploaded_by uuid references devotees (id) on delete set null,
  uploaded_at timestamptz not null default now()
);
create index if not exists event_photos_event on event_photos (event_id, uploaded_at desc);

create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references devotees (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists feedback_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references forms (id) on delete cascade,
  event_id uuid references events (id) on delete set null,
  answers jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now()
);
create index if not exists feedback_responses_event on feedback_responses (event_id, submitted_at desc);

-- Dropdown lists shared by every form, editable by admins in the app.
insert into app_settings (key, value) values
  ('halls', '["MMM", "ABV"]'::jsonb),
  ('years', '["1", "2", "3", "4", "5"]'::jsonb),
  ('positions', '["Student", "Faculty", "Staff", "Congregation", "Family Member", "Other"]'::jsonb),
  ('categories', '["UNALLOCATED", "SPACE", "PURI"]'::jsonb),
  ('current_feedback_form_id', 'null'::jsonb)
on conflict (key) do nothing;

-- =========================================================================
-- Row level security: admin-only tables, plus narrow role exceptions
-- =========================================================================

alter table events enable row level security;
alter table seva_types enable row level security;
alter table event_seva enable row level security;
alter table forms enable row level security;
alter table registrations enable row level security;
alter table check_ins enable row level security;
alter table event_volunteers enable row level security;
alter table email_log enable row level security;
alter table event_photos enable row level security;
alter table app_settings enable row level security;
alter table feedback_responses enable row level security;

-- Events and seva types: readable by any staff role (scanners need the
-- event name on screen), written by admins.
create policy events_select on events for select using (app_role() is not null);
create policy events_write on events for all using (is_admin()) with check (is_admin());

create policy seva_types_select on seva_types for select using (app_role() is not null);
create policy seva_types_write on seva_types for all using (is_admin()) with check (is_admin());

create policy event_seva_select on event_seva for select using (app_role() is not null);
create policy event_seva_write on event_seva for all using (is_admin()) with check (is_admin());

-- Everything holding personal data or configuration: admins only. The
-- public form and the scanner reach these tables only through the
-- security-definer functions below.
create policy forms_admin on forms for all using (is_admin()) with check (is_admin());
create policy registrations_admin on registrations for all using (is_admin()) with check (is_admin());
create policy check_ins_admin on check_ins for all using (is_admin()) with check (is_admin());
create policy event_volunteers_admin on event_volunteers for all using (is_admin()) with check (is_admin());
create policy email_log_admin on email_log for all using (is_admin()) with check (is_admin());
create policy event_photos_admin on event_photos for all using (is_admin()) with check (is_admin());
create policy app_settings_admin on app_settings for all using (is_admin()) with check (is_admin());
create policy feedback_responses_admin on feedback_responses for all using (is_admin()) with check (is_admin());

-- =========================================================================
-- Public form: read and submit (callable without signing in)
-- =========================================================================

-- Everything the public form page needs, in one call. Returns null for an
-- unknown slug. `accepting` is false when the form is closed, past its
-- deadline, or its event is not published.
create or replace function get_public_form(form_slug text)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'slug', f.slug,
    'kind', f.kind,
    'title', f.title,
    'description', f.description,
    'questions', f.questions,
    'ask_seva', f.ask_seva,
    'ask_prasad', f.ask_prasad,
    'deadline', f.deadline,
    'accepting',
      f.status = 'open'
      and (f.deadline is null or f.deadline > now())
      and (e.id is null or e.status = 'published'),
    'event', case when e.id is null then null else jsonb_build_object(
      'name', e.name, 'venue', e.venue, 'starts_at', e.starts_at, 'ends_at', e.ends_at
    ) end,
    'seva_options', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name) order by st.sort_order, st.name)
      from event_seva es
      join seva_types st on st.id = es.seva_type_id
      where es.event_id = f.event_id and st.active
    ), '[]'::jsonb),
    'halls', (select value from app_settings where key = 'halls'),
    'years', (select value from app_settings where key = 'years'),
    'positions', (select value from app_settings where key = 'positions'),
    'categories', (select value from app_settings where key = 'categories')
  )
  from forms f
  left join events e on e.id = f.event_id
  where f.slug = lower(form_slug);
$$;
grant execute on function get_public_form(text) to anon, authenticated;

-- Submits a public form. `payload` is the form page's answers:
--   { "name", "email", "phone", "roll_no", "hall", "year", "position",
--     "category", "prasad", "seva_type_ids": [uuid…],
--     "answers": [ { "id", "label", "value" } … ] }
-- Registration forms return
--   { "result": "created" | "duplicate", "code": "<code>", "name": "…" }
-- where a duplicate returns the ORIGINAL registration's code, so the same
-- pass can be re-sent instead of issuing a second one.
-- Feedback forms return { "result": "created" }.
-- Errors (closed form, missing required field) raise with a readable message.
create or replace function submit_form(form_slug text, payload jsonb)
returns jsonb
language plpgsql
security definer
volatile
set search_path = public
as $$
declare
  f forms;
  e events;
  q jsonb;
  answer jsonb;
  v_name text := nullif(btrim(payload ->> 'name'), '');
  v_email text := lower(nullif(btrim(payload ->> 'email'), ''));
  v_roll text := upper(nullif(btrim(payload ->> 'roll_no'), ''));
  v_seva uuid[];
  v_existing registrations;
  v_new registrations;
  v_code text;
  v_feedback_event uuid;
  attempt integer;
begin
  select * into f from forms where slug = lower(form_slug);
  if not found then
    raise exception 'This form does not exist.' using errcode = 'P0002';
  end if;
  select * into e from events where id = f.event_id;

  if f.status <> 'open' or (f.deadline is not null and f.deadline <= now())
     or (e.id is not null and e.status <> 'published') then
    raise exception 'This form is no longer accepting responses.' using errcode = 'P0001';
  end if;

  -- Required custom questions must have a non-empty answer.
  for q in select * from jsonb_array_elements(f.questions) loop
    if coalesce((q ->> 'required')::boolean, false) then
      select a into answer
      from jsonb_array_elements(coalesce(payload -> 'answers', '[]'::jsonb)) a
      where a ->> 'id' = q ->> 'id';
      if answer is null
         or answer -> 'value' is null
         or answer -> 'value' = 'null'::jsonb
         or answer ->> 'value' = ''
         or answer -> 'value' = '[]'::jsonb then
        raise exception 'Please answer: %', q ->> 'label' using errcode = 'P0001';
      end if;
    end if;
  end loop;

  if f.kind = 'feedback' then
    v_feedback_event := coalesce(
      f.event_id,
      (select (value #>> '{}')::uuid from app_settings where key = 'current_feedback_event_id')
    );
    insert into feedback_responses (form_id, event_id, answers)
    values (f.id, v_feedback_event, coalesce(payload -> 'answers', '[]'::jsonb));
    return jsonb_build_object('result', 'created');
  end if;

  -- Registration: fixed fields.
  if v_name is null then
    raise exception 'Please enter your name.' using errcode = 'P0001';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;

  -- Only seva types actually offered for this event are kept.
  select coalesce(array_agg(es.seva_type_id), '{}') into v_seva
  from event_seva es
  join seva_types st on st.id = es.seva_type_id and st.active
  where es.event_id = f.event_id
    and es.seva_type_id::text in (
      select jsonb_array_elements_text(coalesce(payload -> 'seva_type_ids', '[]'::jsonb))
    );

  -- Duplicate: same email, or same roll number, already registered on this form.
  select * into v_existing
  from registrations r
  where r.form_id = f.id and r.status = 'valid'
    and (lower(r.email) = v_email or (v_roll is not null and upper(r.roll_no) = v_roll))
  order by r.submitted_at
  limit 1;

  if found then
    insert into registrations (
      code, form_id, event_id, name, email, phone, roll_no, hall, year, position,
      category, prasad, seva_type_ids, answers, status, duplicate_of
    ) values (
      short_code(10), f.id, f.event_id, v_name, v_email,
      nullif(btrim(payload ->> 'phone'), ''), v_roll,
      nullif(payload ->> 'hall', ''), nullif(payload ->> 'year', ''),
      nullif(payload ->> 'position', ''), nullif(payload ->> 'category', ''),
      case when f.ask_prasad then nullif(payload ->> 'prasad', '') end,
      v_seva, coalesce(payload -> 'answers', '[]'::jsonb), 'duplicate', v_existing.id
    );
    return jsonb_build_object('result', 'duplicate', 'code', v_existing.code, 'name', v_existing.name);
  end if;

  -- New registration. Retry on the (astronomically unlikely) code collision.
  for attempt in 1..5 loop
    begin
      v_code := short_code(10);
      insert into registrations (
        code, form_id, event_id, name, email, phone, roll_no, hall, year, position,
        category, prasad, seva_type_ids, answers
      ) values (
        v_code, f.id, f.event_id, v_name, v_email,
        nullif(btrim(payload ->> 'phone'), ''), v_roll,
        nullif(payload ->> 'hall', ''), nullif(payload ->> 'year', ''),
        nullif(payload ->> 'position', ''), nullif(payload ->> 'category', ''),
        case when f.ask_prasad then nullif(payload ->> 'prasad', '') end,
        v_seva, coalesce(payload -> 'answers', '[]'::jsonb)
      )
      returning * into v_new;
      exit;
    exception when unique_violation then
      -- Either a code collision (retry) or a duplicate that arrived in the
      -- same instant as another submission: return the winner.
      select * into v_existing
      from registrations r
      where r.form_id = f.id and r.status = 'valid'
        and (lower(r.email) = v_email or (v_roll is not null and upper(r.roll_no) = v_roll))
      limit 1;
      if found then
        return jsonb_build_object('result', 'duplicate', 'code', v_existing.code, 'name', v_existing.name);
      end if;
    end;
  end loop;

  if v_new.id is null then
    raise exception 'Could not save your registration. Please try again.' using errcode = 'P0001';
  end if;

  -- Seva choices become pending volunteer rows.
  insert into event_volunteers (registration_id, event_id, seva_type_id)
  select v_new.id, v_new.event_id, unnest(v_seva)
  on conflict do nothing;

  return jsonb_build_object('result', 'created', 'code', v_new.code, 'name', v_new.name);
end;
$$;
grant execute on function submit_form(text, jsonb) to anon, authenticated;

-- =========================================================================
-- Check-in (Scanner and Admin roles)
-- =========================================================================

-- Takes whatever the camera read and the scan type. Returns
--   { "result": "checked_in" | "already" | "invalid" | "form_link"
--              | "not_allowed" | "wrong_event" | "duplicate_pass",
--     "name": "…", "event": "…", "scanned_at": "…" }
-- `for_event` is optional: when given, a pass for a different event is
-- rejected as wrong_event instead of being checked in.
create or replace function check_in(scanned text, scan_type text, for_event uuid default null)
returns jsonb
language plpgsql
security definer
volatile
set search_path = public
as $$
declare
  v_value text := btrim(coalesce(scanned, ''));
  v_code text;
  r registrations;
  v_event_name text;
  v_existing check_ins;
begin
  if not can_scan() then
    return jsonb_build_object('result', 'not_allowed');
  end if;
  if scan_type not in ('event', 'prasad') then
    raise exception 'Unknown scan type %', scan_type;
  end if;

  if v_value ~* '^https?://' or v_value ~* '/f/[a-z0-9]+' then
    return jsonb_build_object('result', 'form_link');
  end if;

  if v_value ~* '^SSF:REG:' then
    v_code := upper(substr(v_value, 9));
  else
    -- Lets a volunteer type the code under the QR if the camera struggles.
    v_code := upper(v_value);
  end if;

  select * into r from registrations where code = v_code;
  if not found then
    return jsonb_build_object('result', 'invalid');
  end if;
  if r.status = 'duplicate' then
    -- Duplicates were given the original's code, so a duplicate's own code
    -- should never be in anyone's hands; treat it as invalid.
    return jsonb_build_object('result', 'invalid');
  end if;

  select name into v_event_name from events where id = r.event_id;

  if for_event is not null and r.event_id is distinct from for_event then
    return jsonb_build_object('result', 'wrong_event', 'name', r.name, 'event', v_event_name);
  end if;

  insert into check_ins (registration_id, event_id, type, scanned_by)
  values (r.id, r.event_id, scan_type, auth.uid())
  on conflict (registration_id, type) do nothing;

  if not found then
    select * into v_existing from check_ins where registration_id = r.id and type = scan_type;
    return jsonb_build_object(
      'result', 'already', 'name', r.name, 'event', v_event_name,
      'scanned_at', v_existing.scanned_at
    );
  end if;

  return jsonb_build_object('result', 'checked_in', 'name', r.name, 'event', v_event_name, 'prasad', r.prasad);
end;
$$;
grant execute on function check_in(text, text, uuid) to authenticated;

-- =========================================================================
-- Summary counts (Admin and Viewer roles)
-- =========================================================================

-- One event's numbers. Every total is the sum of its parts by construction:
-- people with a blank position/category are counted under "Not given"
-- rather than silently dropped, and duplicates are counted separately
-- instead of inflating the total.
create or replace function event_summary(for_event uuid)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  result jsonb;
begin
  if not can_view_summaries() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'registrations', (select count(*) from registrations where event_id = for_event and status = 'valid'),
    'duplicates', (select count(*) from registrations where event_id = for_event and status = 'duplicate'),
    'by_position', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(nullif(position, ''), 'Not given') k, count(*) n
        from registrations where event_id = for_event and status = 'valid' group by 1
      ) s), '{}'::jsonb),
    'by_category', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(nullif(category, ''), 'Not given') k, count(*) n
        from registrations where event_id = for_event and status = 'valid' group by 1
      ) s), '{}'::jsonb),
    'by_prasad', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(prasad, 'not_given') k, count(*) n
        from registrations where event_id = for_event and status = 'valid' group by 1
      ) s), '{}'::jsonb),
    'checked_in', (select count(*) from check_ins where event_id = for_event and type = 'event'),
    'prasad_served', (select count(*) from check_ins where event_id = for_event and type = 'prasad'),
    'checked_in_by_position', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(nullif(r.position, ''), 'Not given') k, count(*) n
        from check_ins c join registrations r on r.id = c.registration_id
        where c.event_id = for_event and c.type = 'event' group by 1
      ) s), '{}'::jsonb),
    'feedback', (select count(*) from feedback_responses where event_id = for_event)
  ) into result;

  return result;
end;
$$;
grant execute on function event_summary(uuid) to authenticated;
