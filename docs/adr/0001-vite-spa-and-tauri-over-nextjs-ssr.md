# Use a React + Vite SPA with Tauri v2 instead of Next.js SSR

VeraFolio must ship across Web, Windows desktop (`.exe`), and Android (`.apk`) from one solo-maintained frontend codebase backed by FastAPI and SSE. We chose a client-rendered `React 19 + Vite` SPA wrapped by `Tauri v2` for Windows and Android, rather than `Next.js` App Router / SSR. The client talks directly to FastAPI and caches `DraftSubmission` state in IndexedDB.

## Considered Options

- **Next.js App Router with Server Components / BFF**: Adds a redundant Node pass-through layer in front of FastAPI. Forcing `output: 'export'` for Tauri desktop and mobile packaging disables dynamic server routes and Server Actions, leaving framework constraints without SSR value on a private workbench that needs no public SEO.
- **Separate native Windows and Android clients**: Triples UI implementation and state-sync maintenance for one developer.

## Consequences

- Every client platform runs the same static assets and shares one typed OpenAPI + SSE contract against FastAPI.
- Offline draft resilience (`T06`, `T07`) and configurable backend URLs (localhost on Windows, LAN or cloud on Android) live in the client SPA via IndexedDB rather than server sessions.
