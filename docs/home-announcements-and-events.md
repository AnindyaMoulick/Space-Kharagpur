# Home Announcements and Events

Admins post announcements (with or without a poster) and temple events from the home screen.
Everyone sees the new items without an app update, because they live in
Supabase (tables and storage), not in the app bundle.

These are separate from the **Events** tile, which opens the Vaishnava calendar
(`/calendar`), and from **Forms** (`/events`).

## Setup (once)

Run `supabase/migrations/2026-12-14-home-announcements-and-events.sql` in the
Supabase SQL editor. It creates:

| Object | Purpose |
| --- | --- |
| `announcements` table | id, image_url and image_path (optional), title, text, card_color (`#RRGGBB`, optional), show_until, created_by, created_at, updated_at |
| `home_events` table | id, title, event_date, event_time (HH:MM), short_description (up to 200), full_description, image_url, image_path, created_by, created_at, updated_at. It is called `home_events` because `events` is already used by Forms. |
| `home-media` storage bucket | Public read, 1 MB per file, WebP/JPEG/PNG only |

## Access rules (enforced in the database, not only in the app)

- **Read:** any signed-in user can read both tables. Images in the bucket are publicly readable.
- **Insert, update, delete:** only `is_admin()`, on both tables and on `storage.objects` in the `home-media` bucket.
- **Removed devotees:** `is_removed()` blocks everything, through restrictive policies.
- **Hidden "+", ⋮, Edit and Delete buttons for non-admins:** a convenience only. Requests made outside the app are still refused by RLS.

## Images

- **Picking:** from the gallery or the camera (`utils/imageUpload.ts`).
- **Compression:** the long side is resized to 1600 px and the image is saved as WebP. Quality steps down from 0.82 until the file is 500 KB or smaller.
- **Storage path:** `announcements/…` or `events/…`, with a one-year cache-control header.
- **Replacing or removing:** deletes the old file.
- **Display:** shown with expo-image (`memory-disk` cache) and a spinner placeholder while loading.

## Behaviour

- **Announcements:**
  - Newest first.
  - Home cards are 16:9. An image fills the card (cover) and opens uncropped full screen on tap; an admin-entered title shows at the bottom on a dark gradient.
  - Without an image, the card uses the admin's chosen colour (or the theme accent) with a bold white title, 2 lines, shrinking to about 22sp before "…". Light colours are darkened automatically so white text meets WCAG AA for large text (3:1).
  - An announcement needs at least an image, a title or some text.
  - Once the IST date is past `show_until`, an announcement leaves the home carousel and moves to See All → Past.
  - Users don't see the section when nothing is current.
  - Admins see "No announcements yet – tap + to add".
- **Events:**
  - Upcoming means `event_date` is today or later (IST), sorted soonest first.
  - Older events appear only under See All → Past.
- **Full description:** line breaks are kept. A blank line starts a new paragraph on the detail screen.

## Test checklist

**Roles**
- [ ] Admin: "+" shows next to both headings (44 px tap area); ⋮ on See All rows; Edit/Delete on event detail.
- [ ] Normal user: no "+", ⋮, Edit or Delete. Opening `/announcements/edit` directly shows "Only admins…".
- [ ] RLS: inserting as a non-admin with the anon key from the SQL editor or a REST client is refused, and so is uploading to `home-media`.

**Announcements**
- [ ] Post with image only, with title + text and no image, with show-until.
- [ ] Post is disabled when image, title and text are all empty; a loading state shows while compressing and uploading; a success alert appears.
- [ ] Card colour: swatches, a custom hex code and Theme; the preview matches the home card; light colours (cream, gold) get a darker shade.
- [ ] Short and long titles: large and centred; long ones shrink, stay on 2 lines and end in "…".
- [ ] Cancel with changes asks "Discard changes?"; Cancel with no changes just closes.
- [ ] Very tall posters are cropped on the 16:9 card but shown whole (pinch-zoom) on tap.
- [ ] Swiping moves the dots; tapping opens full screen; pinch, double-tap zoom and swipe down close it.
- [ ] Set show-until to yesterday: the poster leaves home and appears in Past.
- [ ] Edit (change the image, clear the date) and delete (with confirmation).
- [ ] No current posters: section hidden for users; admin card shown.

**Events**
- [ ] Without an image: an accent card with the title. With an image: the image card.
- [ ] Long short description: two lines ending in "…" at a word boundary. The counter shows /150 and turns red past 150.
- [ ] Required fields (title, date, short and full description) show errors; time is optional.
- [ ] Detail: large image opens the zoom viewer; date, time and paragraphs keep their line breaks.
- [ ] Event dated yesterday: gone from home, listed under See All → Past.
- [ ] Remove the image on edit: the card falls back to the title card.

**Network and devices**
- [ ] Airplane mode after one load: items still show from the persisted cache, and images already seen show from the disk cache.
- [ ] Slow 3G: spinner placeholders, no layout jump; Post shows loading until done.
- [ ] Upload failure: "Couldn't save" alert, form kept.
- [ ] 360 px wide phone and a large phone or tablet: 16 px margins, nothing clipped, both themes readable.
