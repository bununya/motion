# Motion · Bununya notebook

An independent desktop notebook for school. Built with Electron, React, BlockNote and Supabase. The preview is unsigned.

## First run

- On Windows x64, [download the installer](https://github.com/bununya/motion/releases/download/v0.1.1/Motion-0.1.1-Windows-x64-Setup.exe) or [get the portable ZIP](https://github.com/bununya/motion/releases/download/v0.1.1/Motion-Windows-x64.zip). Both downloads are public. Run Setup, then open Motion from the Start menu. Alternatively, extract the entire portable ZIP and open Motion.exe. Use Setup for in-app updates. The portable version still saves data in your Windows profile.
- Select **Sign in** in the sidebar and return to Motion after Google opens. Fill in your first and last name and pick a unique username. Choose **New workspace** to start a synced notebook. To sync an existing local notebook, open **Workspace settings → General → Sync this workspace**. This copies active pages and tasks to a private synced workspace and switches to it. Trash stays local. The original on-device copy remains separate. The empty starter workspace stays on the device and is visible to anyone using that OS profile.
- Click the workspace name at the bottom left and choose **Rename workspace**. In **Workspace settings → General**, owners can change the workspace icon or select **Delete workspace** and type the workspace name to confirm. Deleting a shared workspace removes it for all members.
- Open your profile from the sidebar to add a picture and bio. They remain private unless you enable sharing with workspace members.
- **Share** in a synced workspace invites a registered @username. Every accepted member can edit **all** pages in that space. For a link, turn on link access and paste the invite in Inbox on the receiving account. Disable link access to stop further joins. Remove existing members separately.
- Type / in a page to insert blocks or run commands like `/newpage`, `/task`, `/calendar` and `/today`. Press Tab to complete the top match and Enter to run it. Use `/banner` to browse school subjects, black-and-white covers and emoji patterns. Page and workspace icons and banner emoji support custom colors. See [cover credits](public/covers/credits.txt).
- Use the **Nature**, **Birds**, **Lab** and **Physics** gallery filters to browse the new banners. Right-click the large icon or its cover and choose **Toggle banner icon**. You can also set a default and per-page exceptions under **Workspace settings → Pages**. This affects your view only. Sidebar icons stay visible.
- Drag a page onto another to nest it. Drop it on the workspace name to move it to the top level. Search also opens copied page links. Use the page menu for typography, covers, reminders and exports.
- Right-click a page in the sidebar and choose **Page calendar**, click the calendar beside **Share**, or type `/pagecalendar`. Choose a day to add a test, quiz, assignment, project or other event. Click an event to edit or delete it, or drag it to another day. All accepted members of a synced workspace can edit the dates, including when the page text is locked. Local page calendars stay on your device until you sync the workspace.
- The main Calendar also shows shared dates. Opening a shared event lets you edit it on the original page. Personal Google Calendar events stay separate.
- Tasks collects page checkboxes. A date puts a task on Calendar. The calendar-plus button opens a draft on Google Calendar for you to save. The optional Google connection shows events from your primary calendar while authorized. Reconnect after expiry. Google events stay out of shared notes.
- Workspace settings controls appearance, navigation, page defaults, shortcuts and more. On Windows Setup installations, use Workspace settings → Updates for published GitHub releases.

## Preview limits

The app caches work in IndexedDB. A signed-in shared space compares its revision with Postgres about every 3.5 seconds. Edits to different pages merge. Simultaneous changes to the same page can produce a conflict copy. Let changes sync before closing or signing out. This is snapshot sync, without live cursors. Local data is not encrypted by the app. Use a separate OS account on shared machines. Large attachments increase the size of the entire workspace. Keep backups of important notes.

A Google OAuth client and enabled Calendar API are required for Google connections. Google testing mode can restrict calendar consent to listed test users. Email confirmation and recovery depend on the project's mail configuration. On desktop, keep the app running during sign-in and use the same computer for confirmation links. The callback temporarily listens on localhost port 3000.

## Development

Use Node 22.18+ and run npm ci. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local for cloud features. Only use publishable credentials. Apply supabase/schema.sql in the intended project. Set the Supabase site URL to http://localhost:3000/ and register its auth callback with the Google web client. The desktop authorization endpoint is restricted to the Motion project in desktop/main.cjs. Adjust that allowlist if hosting a separate project. Never package a Google secret or a Supabase service key.

Run npm start for the desktop build. For UI tests, run npm run dev -- --port 5175 in one terminal and npm run test:ui in another with Chrome installed. Run `node tests/features.mjs` with that same dev server for the gallery, commands and workspace controls. Run `node --experimental-strip-types tests/page-calendar.mjs` to exercise calendar sharing with two isolated browsers and an in-memory database. After `npm run build`, run `node tests/desktop.mjs` for isolated desktop checks with a mock backend. npm test exercises the schema and merge logic. npm run dist:mac builds an Apple Silicon .app and npm run dist:win generates the Windows installer and update manifest. Release artifacts are staged as drafts until reviewed.

The optional GitHub Actions recipe is in packaging/windows-draft.yml. If enabled in .github/workflows it requires the two public VITE variables as repository variables. It smoke-tests the packaged executable on Windows and creates a draft only.
