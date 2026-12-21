# Use a React + Vite SPA with Tauri v2 instead of Next.js SSR

OpenMind must ship across Web, Windows desktop (`.exe`), and Android (`.apk`) from one solo-maintained frontend codebase while communicating with a FastAPI + SSE backend. We chose a pure client-rendered `React 19 + Vite` SPA wrapped by `Tauri v2` for Windows and Android, talking directly to FastAPI with IndexedDB caching `DraftSubmission` state locally, rather than `Next.js` App Router / SSR.

## Considered Options

- **Next.js App Router with Server Components / BFF**: Adds a redundant Node middle-man layer in front of FastAPI; forcing `output: 'export'` for Tauri desktop/mobile packaging disables dynamic server routes and Server Actions, leaving Next.js framework constraints without its SSR benefits (and OpenMind is a private workbench requiring no public SEO).
- **Separate native Windows and Android clients**: Triples UI implementation and state-sync surface for a single developer.

## Consequences

- Every client platform runs identical static assets and shares one typed OpenAPI + SSE contract against FastAPI.
- Offline draft resilience (`T06`, `T07`) and configurable backend URLs (localhost on Windows, LAN/cloud on Android) must live first-class in the client SPA via IndexedDB rather than relying on server sessions.
