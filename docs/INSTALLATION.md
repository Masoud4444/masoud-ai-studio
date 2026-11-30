# Windows installation and data management

This guide covers the current Windows x64 preview and the included offline data-management utilities.

## 1. Install the current preview

1. Open the [successful Windows Installer run 98](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46528180115).
2. At the bottom of the run page, download the `Masoud-AI-Studio-Windows-x64` artifact.
3. Extract the downloaded ZIP to a local folder.
4. Run `Masoud-AI-Studio-Setup-0.3.0-x64.exe` from the extracted folder.
5. Complete setup and optionally keep the launch option enabled.

The artifact is retained until **30 December 2026**. The installer is not digitally signed. Download it only from the linked official repository run; do not disable Microsoft Defender or other security protections to install it.

The packaged app starts its local service on loopback, opens the interface in the default browser and adds a System Tray icon. The local address is `http://127.0.0.1:8000`. Use the tray menu to reopen the Studio or choose **Exit** to stop it completely.

The first launch applies pending database migrations. Keep the app running while using the Studio.

## 2. Data location and safety

The default application data root is:

`%LOCALAPPDATA%\\Masoud AI Studio`

The database, content-addressed assets, backups, logs and local settings are stored beneath the application data root (the configured data directory is normally its `data` subfolder). The Windows credential-encryption key is protected separately with DPAPI under the current Windows user profile.

- Uninstalling the application does not delete your projects or uploaded assets.
- Do not manually delete or rename the application data folder.
- Authentication and multi-user authorization are not implemented. Keep the service bound to `127.0.0.1`; never expose it to the public internet or an untrusted LAN.
- No AI provider API key is configured by default. Paid generation requires your own explicit provider/model/pricing configuration.

## 3. Create and verify a backup

The Studio includes a **Settings → Backup & Restore** area.

1. Open Settings and create a backup.
2. Wait for the operation to complete. The backend verifies the new archive before applying the configured retention policy.
3. Use the backup list to inspect existing archives and run **Verify** when needed.

Backups include a consistent SQLite snapshot and content-addressed asset files, with a manifest and SHA-256 integrity records. The Windows DPAPI credential key is intentionally excluded. Encrypted provider credentials therefore remain usable only with the original Windows user profile and its original DPAPI key; otherwise, provider credentials must be entered again.

Before relying on backups for irreplaceable data, perform a restore acceptance test using a disposable/test installation and a copy of a backup. Restore replaces the current database and storage contents, while timestamped rollback copies are retained.

## 4. Offline backup verification and restore

The installer directory includes `restore-backup-windows.bat` and `MasoudStudioRestore.exe`.

First, completely exit Masoud AI Studio from the System Tray. The restore utility refuses to run while the local service is listening on port 8000.

To verify an archive without changing the current data:

```bat
restore-backup-windows.bat "D:\\Backups\\masoud-studio-backup.zip" --verify
```

To restore it:

```bat
restore-backup-windows.bat "D:\\Backups\\masoud-studio-backup.zip"
```

The utility validates archive paths, file hashes and SQLite integrity before restoring. It preserves timestamped copies of the previous database/storage for rollback. Do not interrupt the restore process. Keep a separate copy of the backup archive.

## 5. Move the data directory to another drive

The installer directory includes `migrate-data-windows.bat` and `MasoudStudioMigrate.exe`.

1. Exit the Studio completely from the System Tray.
2. Open Command Prompt in the installed application directory.
3. Run the following command, choosing a destination path that does not already exist:

```bat
migrate-data-windows.bat --destination "D:\\Masoud AI Studio Data"
```

The utility checks SQLite integrity, verifies registered assets by size and SHA-256, copies the data, verifies the destination and atomically switches the configured data directory. The original source directory is deliberately preserved. Do not delete it until you have reopened the Studio, checked projects/assets and created a fresh backup.

The DPAPI credential key stays in the original Windows user profile and is not moved with the data directory. Moving data to another Windows account requires re-entering provider credentials.

## 6. Read-only data audit (source/developer utility)

The non-destructive audit script `scripts/audit-data-windows.bat` is available in a source checkout with Python 3.11+. It checks SQLite integrity and validates registered asset hashes/sizes. It reports missing, corrupt, unsafe-path and unreferenced files; it does not modify or delete data. This audit script is not included in the self-contained installer.

## 7. Troubleshooting

- If the browser does not open, enter `http://127.0.0.1:8000` manually.
- If the app does not start, use the System Tray to Exit and relaunch it.
- Preserve the error message and logs under `%LOCALAPPDATA%\\Masoud AI Studio\\logs` for diagnosis.
- Do not delete the database, backups or application data folder as a troubleshooting step.
