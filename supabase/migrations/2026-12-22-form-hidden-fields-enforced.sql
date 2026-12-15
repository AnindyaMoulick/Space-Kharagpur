-- Forms: submit_form() now respects the per-form standard-field switches.
--
-- Hidden standard fields (forms.hidden_fields: phone, roll_no, hall, year,
-- position, category) are dropped from what's submitted before anything is
-- stored or compared, so a switched-off Roll No is never saved and never
-- used for the duplicate check (email only). Seva sign-up switched off
-- (ask_seva = false) stores no seva choices. Prasad already followed
-- ask_prasad. Otherwise the same function as before.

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

  -- Standard fields the admin switched off for this form are ignored, even
  -- if an old copy of the form page still sends them. With Roll No off the
  -- duplicate check below therefore uses email only.
  payload := payload - coalesce(f.hidden_fields, '{}'::text[]);
  v_roll := upper(nullif(btrim(payload ->> 'roll_no'), ''));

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
