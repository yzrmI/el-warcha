# El Warcha

Collaborative project and task management web application with role-based access control (RBAC), nested mini-projects, task submission workflows, leader validation queues, invitations, notifications, GDPR account deletion, and bilingual (French / English) support.

- **Live Demo:** https://el-warcha.vercel.app

## Features

* **Authentication & RBAC:** JWT-based authentication paired with project and role-based permission middleware (`auth.js`, `rbac.js`), rate limiting on auth routes, and centralized error handling.
* **Projects & Mini-Projects:** Create and manage projects and nested mini-projects with dynamic progress tracking and role-aware dashboards.
* **Task & Submission Workflow:** Assign and filter tasks, submit work (comments, external links, or file uploads via Multer), and review submissions (`ACCEPTED` / `REJECTED`) through a dedicated leader validation queue with submission history.
* **Invitations & Notifications:** Invite collaborators by email or shareable token link, and keep members informed via in-app notifications (`NotificationDropdown` and `/notifications`).
* **Profile & GDPR Erasure:** Manage user profile details, language preference, and GDPR account deletion.
* **Bilingual Interface (FR / EN):** Localized UI strings via `i18next` (`en.json` and `fr.json`) with `LanguageContext` and toast feedback.
* **Documentation & Architecture:** Includes database schema (`docs/schema.sql`), OpenAPI specification (`docs/openapi.yaml`), Swagger UI (`/api-docs`), UML diagrams (`docs/uml/`), and project report (`docs/Rapport_El_Warcha.pdf`).

## Tech Stack

* **Frontend:** React, Vite, Tailwind CSS, Axios, `react-router-dom`, `i18next`
* **Backend:** Node.js, Express, Zod, JWT (`jsonwebtoken`), `bcryptjs`, Multer, Helmet, `swagger-ui-express`
* **Database:** MySQL (`mysql2`, `docs/schema.sql`)
* **Deployment:** Vercel (client with SPA routing via `client/vercel.json`), Node/Express API + MySQL (with optional cloud SSL support)

## Project Structure

```text
el-warcha/
├── client/                 # React + Vite frontend
│   ├── vercel.json         # Vercel SPA routing rewrites
│   └── src/
│       ├── api/            # Axios client with JWT interceptor
│       ├── components/     # Modals, tabs, forms, layout, progress & notification UI
│       ├── context/        # Auth, Language, and Toast providers
│       ├── i18n/           # English and French translation dictionaries
│       ├── pages/          # Login, Register, Dashboard, Projects, Workspace, Profile, Invites, Notifications
│       └── utils/          # File download and formatting helpers
├── server/                 # Node.js + Express backend
│   ├── uploads/            # Local uploaded deliverables (gitignored)
│   └── src/
│       ├── config/         # MySQL pool, environment config, and Multer upload setup
│       ├── controllers/    # HTTP request/response handlers
│       ├── middleware/     # JWT auth, project RBAC, and error handling
│       ├── routes/         # Express route definitions
│       ├── services/       # Business logic, SQL queries, progress & audit logging
│       └── utils/          # Date, notification, and token utilities
├── docs/                   # SQL schema, OpenAPI spec, UML diagrams, and project report
└── CONTEXT.md              # Project context and engineering blueprint
```

## Local Setup

### 1. Database
Import the schema into MySQL (it creates `el_warcha_db` automatically):

```bash
mysql -u root -p < docs/schema.sql
```

Or from inside the MySQL shell:

```sql
SOURCE docs/schema.sql;
```

### 2. Backend (`server/`)
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Configure `PORT`, MySQL credentials (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`), `JWT_SECRET`, and `CLIENT_URL` in `server/.env`.

### 3. Frontend (`client/`)
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Set `VITE_API_URL` in `client/.env` (defaults to `http://localhost:5000/api` for local development).

## API & Architecture

* **Interactive API Docs:** When the backend is running, Swagger UI is served at `http://localhost:5000/api-docs` (backed by [docs/openapi.yaml](docs/openapi.yaml)).
* **Health Check:** `GET /api/health` verifies Express and MySQL pool connectivity.
* **Database & UML:** See [docs/schema.sql](docs/schema.sql), [docs/uml/](docs/uml/), and [CONTEXT.md](CONTEXT.md) for the data model and system design.
