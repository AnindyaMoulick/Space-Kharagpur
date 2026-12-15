-- Check-in: results also carry family_count (family members coming with
-- the person), so the gate sees how many people one pass admits.
-- Otherwise the same function as 2026-12-22-check-in-shows-position.sql.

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
  if scan_type not in ('event', 'prasad') then
    raise exception 'Unknown scan type %', scan_type;
  end if;
  if not has_permission(case scan_type when 'prasad' then 'manage_prasadam' else 'manage_attendance' end) then
    return jsonb_build_object('result', 'not_allowed');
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
    return jsonb_build_object('result', 'invalid');
  end if;

  select name into v_event_name from events where id = r.event_id;

  if for_event is not null and r.event_id is distinct from for_event then
    return jsonb_build_object('result', 'wrong_event', 'name', r.name, 'event', v_event_name,
      'position', r.position, 'prasad', r.prasad, 'family_count', r.family_count);
  end if;

  insert into check_ins (registration_id, event_id, type, scanned_by)
  values (r.id, r.event_id, scan_type, auth.uid())
  on conflict (registration_id, type) do nothing;

  if not found then
    select * into v_existing from check_ins where registration_id = r.id and type = scan_type;
    return jsonb_build_object(
      'result', 'already', 'name', r.name, 'event', v_event_name,
      'position', r.position, 'prasad', r.prasad, 'family_count', r.family_count,
      'scanned_at', v_existing.scanned_at
    );
  end if;

  return jsonb_build_object('result', 'checked_in', 'name', r.name, 'event', v_event_name,
    'position', r.position, 'prasad', r.prasad, 'family_count', r.family_count);
end;
$$;
grant execute on function check_in(text, text, uuid) to authenticated;
