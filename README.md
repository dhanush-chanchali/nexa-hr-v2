# Nexa HR

HR software for a company in India: attendance, leave, payslips, expenses, hiring and more. Employees get their own space. HR, payroll, managers and other roles see only what their job needs.

React and Vite in the browser, Express and SQLite on the server. All data is in one database file, and every page reads from it.

## Run it

You need Node.js 24 or newer.

```bash
npm install
npm run dev:full
```

Open http://127.0.0.1:5173. The first start creates the database and fills it with a sample company of 61 employees and one contractor.

| Command | What it does |
| --- | --- |
| `npm run dev:full` | Starts the API (port 5001) and the website (port 5173) |
| `npm test` | Runs the tests on a temporary database |
| `npm run build` | Builds the website into `dist` |
| `npm start` | Starts the API, which also serves `dist` if it's built |
| `npm run migrate` | Updates the database to the latest structure |

## Sample accounts

The sign-in page has a button for each of these. The password for all of them is `NexaDemo2026`. They exist only in demo mode.

| Role | Email | Can do |
| --- | --- | --- |
| Super admin | melinda.laiphangbam@company.com | Everything |
| HR admin | sneha.reddy@company.com | Employees, leave, hiring, tickets |
| Payroll admin | nikhil.pandey@company.com | Payroll and salaries |
| Manager | arjun.mehta@company.com | Their own team's requests |
| Employee | ashish@company.com | Their own records |
| Recruiter | akash.tripathi@company.com | Candidates |
| Finance admin | rohan.gupta@company.com | Expenses and travel |
| IT admin | aditya.kumar@company.com | Exit clearance |
| Auditor | asha.mehta@company.com | Read-only checks |
| Contractor | farhan.ali@company.com | A smaller set of their own pages |

## Use it for a real company

Start with an empty database, and set these before `npm start`:

| Variable | Needed | Meaning |
| --- | --- | --- |
| `NODE_ENV=production` | Yes | Turns off sample data and one-click sign-in |
| `JWT_SECRET` | Yes | A random secret of at least 32 characters |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | No | The first admin. Without them, a one-time password is printed when the server starts |
| `HOST`, `PORT` | No | Default is `127.0.0.1` and `5001` |
| `DB_PATH`, `UPLOAD_DIR`, `BACKUP_DIR` | No | Where data, uploads and backups are kept |
| `CORS_ORIGINS` | No | Other websites allowed to call the API, separated by commas |
| `OLLAMA_HOST` | No | Address of a local Ollama model for the optional AI drafts |

Put it behind HTTPS. A static host such as GitHub Pages can't run it, because it needs the API.

## How it's built

```
server/
  db/          connection, migrations and sample data
  middleware/  sign-in, permissions, validation, uploads, errors
  engines/     payroll calculation
  modules/     one folder per area of the API
  tests/
src/
  app/         routes, sign-in state, theme, menu
  components/  layout and shared interface parts
  pages/       one file per page, grouped by area
  styles/      colours, type, layout, print
```

**Security**

- Passwords are hashed with scrypt. Sessions are in a cookie that scripts can't read, and can be ended at any time.
- Every API route checks a permission and how far it reaches: yourself, your team or the whole company.
- PAN, Aadhaar, UAN, ESIC and bank numbers are masked. Revealing one is recorded in the activity log.
- The activity log can't be edited or deleted.

## Know before you rely on it

- **Payroll** covers provident fund, professional tax and income tax under the new regime. ESI, the old tax regime, arrears and final settlements aren't built yet. Have an accountant check the rates before you pay anyone.
- **No money moves.** Finishing a payroll publishes payslips. You still pay people from your bank.
- **No email is sent.** Password reset links are printed in the server's terminal.
- **Holiday dates** that follow the moon, such as Eid, can shift. Check them each year.

[PROGRESS.md](PROGRESS.md) lists what's built and what comes next.




Deployed URL: https://nexa-hr-v2.onrender.com
