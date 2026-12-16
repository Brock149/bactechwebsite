# DTT Admin (web)

Therapist / clinic admin for Discrete Trial Training, hosted on Brock’s BacTech site at **`/dtt`**.

This is a Vite + React port of the Expo app in `Brock149/Dtt` → `dtt-admin/`. It talks to the **same Supabase project** as the mobile admin. It is **not** the kid-facing game.

## Open it

| Where | URL |
| --- | --- |
| Live site (after deploy) | `https://bactech.online/dtt` |
| Capital-letter alias | `https://bactech.online/DTT` (rewrites to `/dtt`) |
| Local dev | from `dtt-web/`: `npm install` → `npm run dev` → open `http://localhost:5173/dtt/` |

There is **no link** from the main BacTech marketing nav on purpose (buried URL).

## Secrets (do not invent keys)

Use the **same** values as the Expo DTT Admin `.env`:

| Expo (mobile) | Web (`dtt-web/.env`) | Vercel env |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | `VITE_SUPABASE_URL` | same name |
| `EXPO_PUBLIC_SUPABASE_KEY` (or `…_ANON_KEY`) | `VITE_SUPABASE_ANON_KEY` | same name |

1. Copy `dtt-web/.env.example` → `dtt-web/.env` and paste Brock’s real values.
2. On Vercel: Project → Settings → Environment Variables → add those two `VITE_*` names for Production (and Preview if you use it).
3. Rebuild / redeploy so Vite can bake them into the client bundle (anon key is public by design; never put the service role key here).

## Build / deploy

The BacTech site is static on Vercel. After changing the admin app, rebuild and commit the output under `/dtt`:

```bash
cd dtt-web
npm install
npm run build   # writes static files to ../dtt
```

Root `vercel.json` only rewrites `/dtt` and `/DTT` to the SPA (no remote build step — keeps the marketing site deploy simple).

## What’s in Phase 1

- Login / register / admin profile setup
- Clients list + add client
- Client presets & session settings (pairs, infinite goal, messy, shuffle, dataset, cards-left)
- Reports: summary stats + session log + card accuracy
- Datasets list + card labels (read)
- Organization: account, create/join/leave clinic, sign out

## Still TODO (later)

- PDF export (mobile has `reportPdf`)
- Fancy report charts (mobile SVG charts)
- Dataset image upload / card editor
- “Active today” / “sessions this week” summary chips
- Dedicated session-length control if/when the mobile admin adds one
