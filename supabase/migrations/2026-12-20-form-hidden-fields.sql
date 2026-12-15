-- Forms: admins choose which standard fields a form asks.
--
-- Name and Email are always asked (submit_form needs them for the pass and
-- the duplicate check). Phone, Roll No, Hall, Year, Position and Category
-- can each be left out of a form; hidden_fields lists the ones left out,
-- by their registration column name. get_public_form() now returns it so
-- the form page skips those fields.

alter table forms add column if not exists hidden_fields text[] not null default '{}';

alter table forms drop constraint if exists forms_hidden_fields_check;
alter table forms add constraint forms_hidden_fields_check
  check (hidden_fields <@ array['phone', 'roll_no', 'hall', 'year', 'position', 'category']::text[]);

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
    'positions', (select value from app_settings where key = 'positions'),
    'categories', (select value from app_settings where key = 'categories')
  )
  from forms f
  left join events e on e.id = f.event_id
  where f.slug = lower(form_slug);
$$;
grant execute on function get_public_form(text) to anon, authenticated;

notify pgrst, 'reload schema';
