-- Event registrations: category breakdown and family member count.
--
-- * forms.positions: the Category options (stored in registrations.position,
--   shown as "Category" on the form) are now kept per form. Every form,
--   existing and new, starts with Student, Faculty, Staff, Congregation
--   Devotee, Others; admins can edit each form's list.
-- * registrations.family_count: family members coming along, 0 to 10,
--   always 0 for students. Existing registrations get 0.
-- * submit_form(): Category is required when the form asks it; stores
--   family_count. Otherwise unchanged.
-- * get_public_form(): serves the form's own Category options.
-- * event_summary(): adds total_people = sum of (1 + family_count) over
--   valid registrations.

alter table forms
  add column if not exists positions text[] not null
  default array['Student', 'Faculty', 'Staff', 'Congregation Devotee', 'Others']::text[];

alter table registrations
  add column if not exists family_count smallint not null default 0;
do $$ begin
  alter table registrations
    add constraint registrations_family_count_range check (family_count between 0 and 10);
exception when duplicate_object then null; end $$;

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
  v_position text;
  v_family integer := 0;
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

  -- Standard fields the admin switched off for this form are ignored, even
  -- if an old copy of the form page still sends them. With Roll No off the
  -- duplicate check below therefore uses email only.
  payload := payload - coalesce(f.hidden_fields, '{}'::text[]);
  v_roll := upper(nullif(btrim(payload ->> 'roll_no'), ''));
  v_position := nullif(btrim(payload ->> 'position'), '');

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

  -- Category (stored in the position column) is required whenever the form
  -- asks it.
  if not ('position' = any(coalesce(f.hidden_fields, '{}'::text[]))) and v_position is null then
    raise exception 'Please choose your category.' using errcode = 'P0001';
  end if;

  -- Family members coming along: a whole number from 0 to 10, and always 0
  -- for students (and when no category was given).
  if v_position is not null and lower(v_position) <> 'student'
     and nullif(btrim(payload ->> 'family_count'), '') is not null then
    if btrim(payload ->> 'family_count') !~ '^\d{1,2}$'
       or btrim(payload ->> 'family_count')::integer > 10 then
      raise exception 'Number of family members must be a whole number from 0 to 10.' using errcode = 'P0001';
    end if;
    v_family := btrim(payload ->> 'family_count')::integer;
  end if;

  -- Only seva types actually offered for this event are kept.
  select coalesce(array_agg(es.seva_type_id), '{}') into v_seva
  from event_seva es
  join seva_types st on st.id = es.seva_type_id and st.active
  where es.event_id = f.event_id
    and es.seva_type_id::text in (
      select jsonb_array_elements_text(coalesce(payload -> 'seva_type_ids', '[]'::jsonb))
    );
  -- Seva sign-up switched off for this form: keep none.
  if not f.ask_seva then
    v_seva := '{}';
  end if;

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
      category, prasad, seva_type_ids, answers, status, duplicate_of, family_count
    ) values (
      short_code(10), f.id, f.event_id, v_name, v_email,
      nullif(btrim(payload ->> 'phone'), ''), v_roll,
      nullif(payload ->> 'hall', ''), nullif(payload ->> 'year', ''),
      v_position, nullif(payload ->> 'category', ''),
      case when f.ask_prasad then nullif(payload ->> 'prasad', '') end,
      v_seva, coalesce(payload -> 'answers', '[]'::jsonb), 'duplicate', v_existing.id, v_family
    );
    return jsonb_build_object('result', 'duplicate', 'code', v_existing.code, 'name', v_existing.name);
  end if;

  -- New registration. Retry on the (astronomically unlikely) code collision.
  for attempt in 1..5 loop
    begin
      v_code := short_code(10);
      insert into registrations (
        code, form_id, event_id, name, email, phone, roll_no, hall, year, position,
        category, prasad, seva_type_ids, answers, family_count
      ) values (
        v_code, f.id, f.event_id, v_name, v_email,
        nullif(btrim(payload ->> 'phone'), ''), v_roll,
        nullif(payload ->> 'hall', ''), nullif(payload ->> 'year', ''),
        v_position, nullif(payload ->> 'category', ''),
        case when f.ask_prasad then nullif(payload ->> 'prasad', '') end,
        v_seva, coalesce(payload -> 'answers', '[]'::jsonb), v_family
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
    'hidden_fields', to_jsonb(f.hidden_fields),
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
    'positions', coalesce(to_jsonb(f.positions), (select value from app_settings where key = 'positions')),
    'categories', (select value from app_settings where key = 'categories')
  )
  from forms f
  left join events e on e.id = f.event_id
  where f.slug = lower(form_slug);
$$;
grant execute on function get_public_form(text) to anon, authenticated;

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
    'total_people', (select coalesce(sum(1 + family_count), 0) from registrations where event_id = for_event and status = 'valid'),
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

notify pgrst, 'reload schema';
