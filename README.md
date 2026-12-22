# School Portal

Administrators register students, parents and teachers. Teachers enter grades (Continuous Assessment 30 + Exam 70). Parents and students log in to see results. Administrators print result sheets.

## Run it

1. Install Node.js 22.5 or newer (https://nodejs.org). Nothing else to install.
2. In this folder run: `node server.js`
3. Open http://localhost:3000

The first time it runs it creates the administrator login and prints it in the terminal
(also saved in `data/FIRST_ADMIN_LOGIN.txt`; delete that file after you log in).
To choose the password yourself: `ADMIN_PASSWORD=MySecret123 node server.js`

All data lives in one file: `data/school.db` (set `DB_FILE=/path/to/school.db` to keep it elsewhere, for example on a host's persistent disk).

## Backup and restore (administrator)

Log in as admin and open **Backup & Restore** in the menu.

- **Download backup** saves the whole school (students, parents, teachers, grades, classes, settings, logins) as one `.db` file. In Chrome and Edge on a computer you choose where to save it; other browsers save it to the normal downloads location. The dashboard reminds you if there has been no backup for a week.
- **Restore** replaces everything with the contents of a backup file. Type `RESTORE` to confirm. The file is checked first (it must be an undamaged portal backup with an active administrator), and nothing changes if the check fails. Before replacing, the current data is copied to `data/backups/before-restore-<date>.db` (the newest 5 are kept). Everyone is signed out afterwards; sign in with the administrator password that was valid when the backup was made.
- Backups are limited to 100 MB when restoring (`MAX_RESTORE_MB=200` to change).
- A backup contains student records and password hashes. Keep the files private.

## Using it for a different school

Log in as admin, open **School Settings**, change the school name, tagline, logo, colours, address, phone and email (the default is EduPortal in green).
These appear in the header, the login page and every printed result sheet.
To run several schools, use one copy of this folder per school (each has its own `data` folder and its own port: `PORT=3001 node server.js`).

## How it works

- **Logins**: every student, parent and teacher gets a username and password when the admin registers them (or later from the Edit screen).
  Only the admin can reset a password (Accounts & Passwords page). Users cannot change their own.
- **Editing**: every record has an Edit button. Fix a mistake in place, no need to delete and re-enter.
- **Terms**: Classes & Sessions holds the current session (for example 2026/2027) and term. Teachers can enter and correct grades for terms up to the current term.
- **Grades**: CA is 0 to 30, Exam is 0 to 70, total 100. A 70-100, B 60-69, C 50-59, D 45-49, E 40-44, F 0-39.
- **Results**: First and Second term sheets show that term only. The Third term sheet also shows each subject's 1st, 2nd and 3rd term totals, the cumulative, the average, and the overall position for the session.
- **Promotion**: Promotion moves chosen students to the next class (or graduates the last class). Untick anyone who repeats. Earlier results stay on their record under the class they were in.
- **Printing**: Results & Printing: choose session, class and term, then print one student or the whole class (one page each).
- **New session**: after Third Term, promote the students, then set the new session and Term 1 in Classes & Sessions.
- Grades of a past session can be corrected by temporarily setting that session and term back in Classes & Sessions.

## Putting it online

Parents need to reach it from their phones, so host it on a server that runs Node 22.5+ and keeps its disk (for example a small VPS, or a host with a persistent volume). Put it behind HTTPS (Caddy, nginx or the host's built-in HTTPS). Set the `PORT` environment variable if the host asks for it. Download a backup from the portal regularly (see above).

`node test.js` runs the automatic checks.

## Install as a phone app

Once it's online with HTTPS, open it on a phone:
- Android (Chrome): menu ⋮ → "Install app" / "Add to Home screen".
- iPhone (Safari): Share → "Add to Home Screen".
It opens full-screen with the school icon. Replace public/icon-192.png, icon-512.png and apple-touch-icon.png with your own logo if you like.
# Secondary School Management Portal (Interactive Demo)

A zero-dependency web application built with **Node.js (`node:http`)** and **SQLite (`node:sqlite`)** for managing school administration, academic records, and examination results.

**Live Demo:** https://schoolportaldemo-jke9.onrender.com  
*(Use the 1-click **Demo Admin**, **Demo Teacher**, or **Demo Parent** buttons on the login page. All records are 100% synthetic sample data.)*

## Features
- **Role-Based Access Control:** Separate workflows and permissions for Administrators, Teachers, Parents, and Students using `HttpOnly` session cookies.
- **Academic & Result Management:** Manage classes, subjects, teacher subject assignments, continuous assessment (`CA`) and exam scores, and report cards.
- **1-Click Demo Sandbox:** Controlled by `DEMO_MODE=true`, automatically seeding sample classes, subjects, students, assignments, and grades on startup.
- **Zero External Dependencies:** Built using only Node.js built-in modules (`node:http`, `node:sqlite`, `node:crypto`, `node:fs`).

## Tech Stack
- **Backend:** Node.js 22.5+ (`node:http`, `node:sqlite`, `node:crypto`)
- **Frontend:** HTML, CSS, Vanilla JavaScript

## Run Locally
```bash
DEMO_MODE=true npm start
```
Open `http://localhost:3000` in your browser.