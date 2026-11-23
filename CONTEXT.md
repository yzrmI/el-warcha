# El warcha — Project Master Context & AI Handoff Blueprint

> **Purpose of this file:** Single source of truth for developers and AI assistants.
> Any AI session reading this repository MUST follow this file alongside `docs/schema.sql` and `docs/openapi.yaml` before writing or modifying code.

---

## 1. Project Overview

- **Project Name:** El warcha
- **Type:** Academic collaborative project management web application (0 TND budget)
- **Timeline:** 10-day AI-accelerated sprint
- **Platform Scope:** **Responsive Web ONLY** (Desktop, Tablet, Mobile — Chrome, Firefox, Safari, Edge). *Note: Although an early draft spec mentioned React Native, native mobile apps (iOS/Android) and PWAs are strictly OUT OF SCOPE.*
- **Core Goal:** Allow users to create projects, invite collaborators by email or shareable link, break projects into mini-projects and tasks with deadlines, submit work (comment, link, or file), validate/reject submissions, and track real-time progress automatically.

### Team & Roles
- **Ghalgaoui Fakhreddine:** Product Owner (Maître d'ouvrage), Design, Technical Team
- **Zribi Nidhal:** Project Manager (Chef de projet), Design, User Validation, Technical Team
- **Zrafi Yassine:** Technical Team
- **Louati Bilel:** Technical Team
- **Eldafef Anas:** Technical Team

---

## 2. Repository Structure & Source-of-Truth Files

Before generating code, always inspect these locked contract files:
- **Database Schema:** `docs/schema.sql` (9 MySQL tables — canonical table and column names)
- **REST API Contract:** `docs/openapi.yaml` (OpenAPI 3.0.3 — canonical routes, payloads, status codes)
- **UML Diagrams:** `docs/uml/use-case.md`, `docs/uml/class-diagram.md`, `docs/uml/sequence-diagrams.md`
- **Env Templates:** `server/.env.example`, `client/.env.example`

### Target Monorepo Architecture
```text
el-warcha/
├── .github/
│   └── copilot-instructions.md
├── docs/
│   ├── schema.sql
│   ├── openapi.yaml
│   └── uml/
├── server/                     # Node.js + Express REST API
│   ├── .env.example
│   ├── uploads/                # Local file storage (gitignored)
│   └── src/
│       ├── index.js            # Express app bootstrap + Swagger mount (/api-docs)
│       ├── config/             # db.js (mysql2 pool), env.js, upload.js (multer)
│       ├── middleware/         # auth.js (JWT), rbac.js (project role checks), errorHandler.js
│       ├── routes/             # Express routers matching docs/openapi.yaml
│       ├── controllers/        # HTTP request/response handling & validation
│       ├── services/           # Business logic, SQL queries, progress calculation, audit logging
│       └── utils/              # Token generator, notification helper
├── client/                     # React + Vite Responsive Web App
│   ├── .env.example
│   └── src/
│       ├── main.jsx
│       ├── App.jsx             # Routes & protected route guards
│       ├── api/                # Axios/fetch client with JWT interceptor
│       ├── context/            # AuthContext, LanguageContext
│       ├── i18n/               # i18next config + locales/fr.json & locales/en.json
│       ├── components/         # Reusable UI components (Navbar, Sidebar, Modals, ProgressBar)
│       ├── pages/              # Auth, Dashboard, ProjectWorkspace, InviteAccept, Profile
│       └── utils/              # Date formatting, status badge helpers
├── CONTEXT.md
└── README.md