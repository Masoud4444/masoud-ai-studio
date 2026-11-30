# Frontend workspace

The studio frontend is a React + TypeScript + Vite application. Development mode uses the Vite server and proxies API requests to FastAPI. The local installation mode serves the compiled frontend from the same FastAPI process, so the normal user workflow needs only one local service.

## Implemented screens

- Overview and Projects: project listing, search, create project and API connection status.
- Production room: list workflows and runs, create a preproduction run, pause/resume/cancel controls and approval-gate visibility.
- AI agents: create draft agent profiles, list registry, enable/disable where provider configuration permits.
- Assets: project selection, upload, list and detach without deleting the underlying content-addressed blob.
- Research Vault: source metadata, project scoping, exact excerpts and locators, claims, evidence relationships, review gates, search and bounded local PDF/DOCX text extraction.
- Story Engine: story dossiers, ordered scene outlines and immutable revision history.
- Characters & Worlds: character and location dossiers, world rules, relationships, scene links, revision history and continuity fact/issue review. The workspace includes a stable prop registry with create/edit/status/holder controls, and continuity facts reference registered prop IDs. Dedicated Timeline workspace for in-world events, explicit before/after constraints and cycle analysis.
- Video & Audio, Compliance and Settings still contain staged areas; they are not represented as finished production tools.

## Standard Windows setup and launch

Requirements: Windows 10/11, Python 3.11 or newer, Node.js 20 or newer, and an internet connection for the initial dependency installation.

1. Clone the repository and switch to the active implementation branch.
2. Run scripts/setup-windows.bat once. It creates the Python virtual environment, installs backend dependencies, installs frontend dependencies, builds the frontend and applies all Alembic migrations.
3. Run scripts/start-studio-windows.bat.
4. The launcher starts the backend on loopback, waits for its health endpoint, and opens http://127.0.0.1:8000 in the default browser.

Keep the backend console window open while using the studio. Close that window or press Ctrl+C in it to stop the local service. The studio database and uploaded assets remain in the repository's local data/ and storage directories; these are ignored by Git.

## Packaged Windows desktop mode

The Windows installer packages the compiled frontend and Python backend into a self-contained application directory. On launch it runs pending Alembic migrations, starts the API on loopback only, opens the browser UI and leaves a system-tray icon. Use the tray menu to reopen the studio or exit the local service. Database, uploads, logs and the DPAPI-protected credential key are stored under `%LOCALAPPDATA%\\Masoud AI Studio`; uninstalling the app does not remove the database or uploaded assets.

The installer is currently unsigned. It is a self-contained Windows application package, but the UI is still rendered in the system browser rather than a Tauri native window.

## Development mode

For frontend development, run npm install and npm run dev from frontend/. Start the backend separately with scripts/start-backend-windows.bat. Vite binds to 127.0.0.1:5173 and proxies /api and /health to 127.0.0.1:8000.

Build the frontend with npm run build from frontend/.

## Safety notes

- API and frontend are bound to loopback by default. Do not expose the backend to a public network or untrusted LAN: authentication and multi-user authorization are not implemented.
- Creating an Agent from the UI creates a draft only. Agent generation requires explicit provider/model/pricing configuration and activation.
- Production run creation queues tasks. The Worker Supervisor is disabled by default; when explicitly enabled it registers the local story and storyboard handlers. Cloud dispatch is added only when explicitly configured.
- Human approval gates remain enforced by the backend.
- No paid provider credentials are included and the default installation makes no paid provider calls.
- Local PDF/DOCX extraction is bounded and runs in a subprocess, but that subprocess is not yet a complete OS-level sandbox.
- The current self-contained Windows x64 installer is unsigned and opens the UI in the system browser; a native Tauri window, code signing and a native updater remain future milestones. Windows DPAPI credential-key protection is already included in the packaged build. Backup/restore and offline data relocation utilities are included; verify them on the target PC before relying on them for important data.
