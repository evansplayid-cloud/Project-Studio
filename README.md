# Project Studio

Personal, local-first project management workspace. No Supabase, no server database, and no account required.

## Run locally

You can open `index.html` directly in a modern browser. For the most reliable file-storage behavior, serve this folder with a local static server, for example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Storage model

- LocalStorage: projects, roadmap stages, tasks, journal entries, activity history, and preferences.
- IndexedDB: uploaded document blobs.
- Backup: Settings → Export workspace downloads a JSON backup of structured workspace data. Uploaded document files are stored separately in IndexedDB and are not embedded in the JSON backup; download important files individually before moving browsers/devices.

## Important limitations

Data belongs to the browser profile and device where it was created. Clearing site data, browser storage eviction, or changing devices can make it unavailable. Export backups regularly. This app has no cloud sync, multi-user collaboration, or server-side recovery.

## Included features

- Overview dashboard and project portfolio
- Project creation and progress calculated from completed roadmap stages
- Task board with status and priority
- Editable roadmap stage statuses and custom stages
- Development journal
- Local document uploads/downloads using IndexedDB
- Analytics and JSON export/import
- Responsive desktop and mobile layout
