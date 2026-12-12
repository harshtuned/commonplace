# Commonplace

A reflection journal styled as an archive. You write an entry, and Commonplace returns a reflection brief built around it: a short summary, questions to think about, a real figure from world history who faced something similar and how they handled it, and practical guidance on what to do and what to avoid.

You can also share entries with a community, anonymously or under a pen name, and see other people's entries that deal with similar things.

## Features

- **Write.** A journaling workspace with an optional mood tag (Crossroads, Contemplative, Challenged, Grateful, Determined, Uncertain).
- **Reflection brief.** Gemini reads the entry and returns:
  - a reflection summary and a suggested title
  - four self-reflection questions tied to what you wrote
  - a historical parallel: the figure, era, discipline, their situation, how they dealt with it, the key lesson, and a correctly attributed quote
  - 3–4 *What To Do* steps and 3–4 *What Not To Do* pitfalls

  You can ask for another parallel, and it will pick a figure you haven't seen yet.
- **Archive.** Your past entries and their briefs.
- **Precedents.** Every historical figure from your briefs, grouped, with links back to the entries that brought them up.
- **Community.** You can choose to publish an entry under one of three identities: anonymous, a pen name, or your display name. Private reflection answers and your email are never published. Readers can mark an entry as one that *resonates* with them, leave short encouraging notes, and show appreciation for notes.
- **Kindred matches.** Gemini finds community entries that share a theme with yours.
- **Live notifications.** In-app toasts and a notification bell when someone resonates with your entry, leaves a note, or appreciates one of your notes.
- **Ambient effects.** A Three.js overlay of drifting parchment pages and a pen cursor. You can turn them off, and the pen cursor follows `prefers-reduced-motion`.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Motion, lucide-react, Three.js |
| Server | Express (`server.ts`), which serves the API and the app (Vite middleware in dev, `dist/` in production) |
| AI | Google Gemini via `@google/genai`, using structured JSON output |
| Auth & data | Firebase Authentication (Google sign-in) and Cloud Firestore |

## Project structure

```
server.ts                  Express server: /api/reflect, /api/match, /api/health
index.html                 HTML entry point (fonts, meta tags)
src/
  App.tsx                  App shell and view routing
  main.tsx                 React entry point
  context/AuthContext.tsx  Firebase auth provider (Google sign-in)
  components/              Views (Write, Archive, Precedents, Community, Account) and UI pieces
  lib/
    firebase.ts            Firebase init and Firestore error handling
    journalService.ts      Private journal entries (CRUD)
    communityService.ts    Community entries, resonances, notes, appreciations
    notificationService.ts Community notifications
    reflectApi.ts          Client for the server's AI endpoints
    threeUtils.ts          WebGL helpers for the floating-pages overlay
  types/journal.ts         Shared data types
  assets/images/           Bundled imagery
firestore.rules            Firestore security rules
firestore.rules.test.ts    Adversarial test cases for the rules
firebase-blueprint.json    Data model and field limits
firebase-applet-config.json Firebase web app config
security_spec.md           Security invariants and the attack matrix
```

## Getting started

### Prerequisites

- Node.js 22 or later. `npm start` runs `server.ts` directly, which relies on Node's built-in TypeScript support.
- A Gemini API key.
- A Firebase project with Google sign-in and Firestore enabled. The repo includes the config for the existing project in `firebase-applet-config.json`. To use your own project, replace the values in that file.

### Install

```bash
npm install
```

A `bun.lock` is also checked in, so `bun install` works too.

### Configure

Copy the example env file and fill it in:

```bash
cp .env.example .env
```

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Used on the server for all Gemini calls. It is never sent to the browser. |
| `APP_URL` | No | The public URL of the deployed app. |
| `PORT` | No | The server port. Defaults to `3000`. |
| `DISABLE_HMR` | No | Set to `true` to turn off Vite hot reload and file watching. |

### Run in development

```bash
npm run dev
```

This starts the Express server with Vite middleware at http://localhost:3000.

### Build and run in production

```bash
npm run build
```

```bash
NODE_ENV=production npm start
```

In production the server serves the built app from `dist/` and falls back to `index.html` for client-side routes.

### Other scripts

| Script | What it does |
|---|---|
| `npm run lint` | Type-checks with `tsc --noEmit` |
| `npm run preview` | Previews the Vite build without the API server |
| `npm run clean` | Deletes `dist/` |

## API

All endpoints take and return JSON. Request bodies are capped at 100 KB.

### `GET /api/health`
Returns `{ "ok": true }`.

### `POST /api/reflect`
Generates a reflection brief.

```json
{
  "title": "Optional title",
  "content": "The journal entry (10–12,000 characters)",
  "mood": "Crossroads",
  "mode": "full",
  "excludeFigures": ["Marcus Aurelius"]
}
```

- `mode: "full"` returns the whole brief.
- `mode: "parallel"` returns only a new historical parallel and new guidance.
- `excludeFigures` lists up to 12 figures to skip.

### `POST /api/match`
Ranks community entries by how closely they relate to a given entry.

```json
{
  "entry": { "title": "…", "content": "…", "mood": "…" },
  "candidates": [
    { "id": "…", "title": "…", "excerpt": "…", "mood": "…", "historicalFigureName": "…" }
  ]
}
```

Up to 30 candidates are considered. The response is `{ "matches": [...] }`, where each match has a shared theme and a short description of the connection.

## Data model and security

Firestore layout:

```
users/{uid}                                   Private profile (owner only)
users/{uid}/entries/{entryId}                 Private journal entries
users/{uid}/notifications/{id}                Notification inbox
communityEntries/{entryId}                    Public shared entries (no PII)
communityEntries/{entryId}/resonances/{uid}
communityEntries/{entryId}/notes/{noteId}
communityEntries/{entryId}/notes/{noteId}/appreciations/{uid}
```

The rules in `firestore.rules` enforce the following:

- Every read and write needs a signed-in user with a verified email.
- Only the owner can read or write their profile, entries, and notifications. Nobody can list `/users`.
- Fields are checked against a strict schema, so extra fields are rejected. Size limits match `firebase-blueprint.json`.
- `createdAt` and `updatedAt` must be server time. Ownership fields cannot change after creation.
- Resonance, note, and appreciation counters can only change by ±1, and only in the same atomic batch that creates or deletes the matching marker document.
- Users can only send notifications to the real owner of the entry or note involved, and they can't send notifications to themselves.

`security_spec.md` lists all the invariants along with 22 attack cases. `firestore.rules.test.ts` defines those cases as data (`ADVERSARIAL_CASES`) to run against the Firestore emulator with `@firebase/rules-unit-testing`. There is no test runner yet, and that package is not in `package.json`.

Deploy the rules with the Firebase CLI:

```bash
firebase deploy --only firestore:rules
```

## Origins

Commonplace was first built with Google AI Studio. `metadata.json` and a few comments in `vite.config.ts` are left over from that, and the app does not need AI Studio to run.
