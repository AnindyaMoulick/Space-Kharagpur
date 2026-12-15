-- Darshan schedule: the day's aarti and darshan timings behind the home
-- screen's "Darshan is open now" card.
--
-- Stored as one app_settings row, key 'darshan_schedule', value a JSON array
-- of {time: "HH:MM" (24 h), label, open} entries. Each entry says what
-- happens from that time on: open = true means darshan is open from then,
-- false means the altar is closed. The app works out "open now" and the
-- next change from the clock.
--
-- app_settings is otherwise admin-only; this lets every signed-in devotee
-- read this one key, and lets anyone with manage_darshan edit it.

drop policy if exists app_settings_darshan_schedule_read on app_settings;
create policy app_settings_darshan_schedule_read on app_settings
  for select to authenticated
  using (key = 'darshan_schedule');

drop policy if exists app_settings_darshan_schedule_write on app_settings;
create policy app_settings_darshan_schedule_write on app_settings
  for all to authenticated
  using (key = 'darshan_schedule' and has_permission('manage_darshan'))
  with check (key = 'darshan_schedule' and has_permission('manage_darshan'));

insert into app_settings (key, value) values (
  'darshan_schedule',
  '[
    {"time": "04:30", "label": "Mangala Aarti", "open": true},
    {"time": "05:00", "label": "Altar Closed", "open": false},
    {"time": "07:45", "label": "Shringar Aarti", "open": true},
    {"time": "12:30", "label": "Raj Bhog Aarti", "open": true},
    {"time": "13:00", "label": "Altar Closed", "open": false},
    {"time": "16:15", "label": "Dhupa Aarti", "open": true},
    {"time": "19:00", "label": "Sandhya Aarti", "open": true},
    {"time": "20:30", "label": "Shayana Aarti", "open": true},
    {"time": "21:00", "label": "Altar Closed", "open": false}
  ]'::jsonb
) on conflict (key) do nothing;

notify pgrst, 'reload schema';
