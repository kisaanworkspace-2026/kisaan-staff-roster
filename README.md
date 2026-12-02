# Kisaan Shift Roster v3

Plan daily shifts by line, add people and their tasks, save several rosters per day, reuse templates, and share a PDF on WhatsApp. The PDF is made on the phone and is not stored anywhere online.

## 1. Backend (Google Sheet + Apps Script)
1. Open your Google Sheet. Extensions > Apps Script. Replace the code with `backend/Code.gs`.
2. Project Settings > Script properties, add:
   - `APP_PIN` = the team PIN (rotate it when someone leaves)
   - `SPREADSHEET_ID` = the sheet ID (optional if the script is bound to the sheet)
3. Run `initializeSheetsManual` once from the editor and approve access. It adds the new tabs (Roster_Index, Roster_Shifts, Templates, Tasks, Log) and keeps the old Roster_Data as history.
4. In Staff_List, set column C (Role) to `Manager` for at least one person who will plan. Staff with `Staff` are shown on rosters and PDFs but cannot sign in.
5. Deploy > Manage deployments > edit the existing deployment > New version (or New deployment). Execute as: Me. Who has access: Anyone. Copy the Web app URL.
6. Run `checkSetup` from the editor to see what is still missing.

## 2. Frontend (GitHub Pages or any static host)
1. Put your Web app URL in `frontend/config.js` (`GAS_WEB_APP_URL`).
2. Upload the whole `frontend` folder, including `assets/`.
3. Open the site on the phone and "Add to Home screen".

## Releases
- Bump `KR_VERSION` and add the notes at the top of `KR_NOTES` in `frontend/version.js`. "What's new" then opens once per release.
- Changing `version.js` also changes the service worker cache name, so the new files reach users on the next visit. The app shows an Update bar when a new version is waiting.
