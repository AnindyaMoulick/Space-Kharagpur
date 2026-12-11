# Darshan photos on Google Drive — setup

Every darshan photo uploaded from the app is stored in the Google Drive of
**mrmoulick123@gmail.com**, inside a folder called **Darshan Photos**. The app
itself never holds a Google credential; three Supabase edge functions do the
Drive half.

```
admin picks photo
      ↓  compress + thumbnail (on device)
      ↓  multipart/form-data + the devotee's own Supabase session token
darshan-drive-upload  (edge function)
      ↓  refresh token → access token → Drive API
Google Drive / Darshan Photos / 2026 / August / …
      ↓  file id
darshans row  (metadata only — no image bytes)

viewing:  app → darshan-image (edge function, checks session) → Drive → bytes
```

## Why OAuth and not a service account

A service account has no Drive storage quota of its own. Uploading into a
folder that a **gmail.com** account shared with it fails with
`storageQuotaExceeded`, and the standard fix — domain-wide delegation, where
the service account impersonates the owner — requires Google Workspace, which
a personal Gmail address does not have.

A refresh token issued once by mrmoulick123@gmail.com avoids both: the files
are *owned by* that account and count against its own 15 GB, exactly as if it
had uploaded them by hand. The token lives in Supabase function secrets.

If this Drive ever moves to Google Workspace, a service account plus a Shared
Drive becomes the better option, and only `_shared/googleDrive.ts` changes.

**Scope: `drive.file`.** The integration can only see files and folders it
created itself — it cannot read anything else in that account's Drive. The
one consequence: the "Darshan Photos" folder must be created *by the setup
script*, not by hand in the Drive web UI, because a hand-made folder is
invisible under this scope.

---

## What you have to do by hand

Steps 1–4 are in Google's consoles, step 5 in a terminal. None of it is done
yet — nothing in this repo has ever contacted Google.

### 1. Google Cloud project

1. Go to <https://console.cloud.google.com/> signed in as **mrmoulick123@gmail.com**.
2. Project picker → **New Project** → name it e.g. `space-kharagpur-drive` → Create.
   (You may reuse the project that already holds the YouTube Data API key.)

### 2. Enable the Drive API

1. **APIs & Services → Library**.
2. Search **Google Drive API** → **Enable**.

### 3. OAuth client

1. **APIs & Services → OAuth consent screen**.
   - User type **External**, unless the account is in a Workspace org.
   - App name: `SPACE Kharagpur Darshan`, support email: the same address.
   - **Scopes**: add `.../auth/drive.file`.
   - **Test users**: add **mrmoulick123@gmail.com**.
   - Publishing status may stay **Testing**. A refresh token issued to a test
     user of an unverified app expires after 7 days — so before going live,
     press **Publish app**. (Verification is not required for the
     `drive.file` scope.)
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type: **Desktop app** (it redirects to localhost, which is
     what the setup script listens on).
   - Copy the **Client ID** and **Client secret**. The secret is a credential —
     it goes into Supabase, never into this repo.

### 4. Nothing to do in Drive

The folder is created for you in the next step. Do **not** create "Darshan
Photos" by hand — under `drive.file` the integration would not be able to see
it.

### 5. Run the setup script

```powershell
$env:GOOGLE_CLIENT_ID="....apps.googleusercontent.com"
$env:GOOGLE_CLIENT_SECRET="GOCSPX-..."
node scripts/google-drive-setup.mjs
```

It prints a URL — approve it as mrmoulick123@gmail.com — then creates the
folder and prints a ready-made `supabase secrets set` command containing the
refresh token and the folder id.

### 6. Set the secrets and deploy

```bash
supabase secrets set \
  GOOGLE_CLIENT_ID="..." \
  GOOGLE_CLIENT_SECRET="..." \
  GOOGLE_REFRESH_TOKEN="..." \
  DARSHAN_DRIVE_FOLDER_ID="..." \
  DARSHAN_DRIVE_FOLDER_LAYOUT="year-month"

supabase functions deploy darshan-drive-upload --no-verify-jwt
supabase functions deploy darshan-drive-delete --no-verify-jwt
supabase functions deploy darshan-image        --no-verify-jwt
```

`--no-verify-jwt` moves the caller check from Supabase's gateway into the
functions themselves (`_shared/auth.ts`), which is required because a browser
`<img>` cannot send an `Authorization` header — the image proxy accepts the
same token as a query parameter instead. **The check is not removed.** Every
one of these functions rejects a request without a valid session.

### 7. Run the database migration

Paste `supabase/migrations/2026-08-11-add-darshan-drive-storage.sql` into the
Supabase SQL editor. It adds the `drive_*` columns to `darshans` and the two
backend bookkeeping tables. Existing bucket-stored darshans keep working.

### Optional settings

| Secret | Default | Meaning |
| --- | --- | --- |
| `DARSHAN_DRIVE_FOLDER_LAYOUT` | `year-month` | `year-month` → `2026/August`, `year` → `2026`, `flat` → straight into the root |
| `DARSHAN_MAX_UPLOAD_BYTES` | `20971520` (20 MB) | Rejects anything larger before it reaches Google |
| `APP_ALLOWED_ORIGIN` | `*` | Set to your web origin in production to narrow CORS |

---

## Testing the whole flow

1. **Upload.** Open the app → Darshan → Upload, pick a photo, Add Darshan
   Photo. The button walks through `Preparing photo… → Uploading… n% →
   Saving to Drive…`.
2. **Check Drive.** In mrmoulick123@gmail.com's Drive, `Darshan Photos/2026/August/`
   now holds two files: `2026-08-11-shringar-<stamp>.jpg` and `…-thumb.jpg`.
3. **Check the row.** In the Supabase table editor, the new `darshans` row has
   `drive_file_id` set, `image_path` null.
4. **Display.** Publish it (the switch on the upload screen) and open the
   Darshan tab. The photo renders — with no Google sign-in anywhere.
5. **Another account.** Sign in as a different devotee; the published photo is
   visible, and an *unpublished* one 404s from the proxy.
6. **Signed out.** Open the proxy URL with no `token` parameter:
   `https://<project>.supabase.co/functions/v1/darshan-image?id=<id>` → `401`.
   That is the Drive folder staying private.
7. **Delete.** Delete the darshan in the app; the row goes, and both files
   disappear from Drive.
8. **Failure path.** Temporarily set `DARSHAN_DRIVE_FOLDER_ID` to garbage and
   upload: the app shows `Upload failed` with Google's message, and **no**
   `darshans` row is created.

## Production checklist

- [ ] OAuth consent screen **Published** (a Testing-mode refresh token dies after 7 days).
- [ ] `APP_ALLOWED_ORIGIN` set to the real web origin instead of `*`.
- [ ] Secrets only in `supabase secrets` — `supabase secrets list` shows names, never values.
- [ ] Nothing Google-related in `apps/mobile/.env` (that file is bundled into the app; anything `EXPO_PUBLIC_*` is readable by anyone who downloads it).
- [ ] Drive storage watched — 15 GB on a free Gmail account is roughly 20–30k compressed darshans, but originals eat it far faster.
- [ ] `drive_orphans` checked occasionally; rows there are Drive files whose delete failed.
- [ ] If the refresh token is ever leaked, revoke it at <https://myaccount.google.com/permissions> and re-run step 5.
