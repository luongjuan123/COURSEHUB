# AGENTS.md — Mandatory Rules for All AI Coding Agents

> **Read this file and `docs/api-contract.md` before making any edits in this repository.**
> This repository is shared by **5 students (TV1–TV5)** all working in parallel with AI coding agents. Violating scope ownership causes Git merge conflicts and breaks teammate work.

---

## 1. Strict Folder Ownership (NEVER Cross Boundaries)

Before editing ANY file, confirm which member role (`TV1`–`TV5`) the user holds. **ONLY edit files inside that member's owned paths:**

| Member | Role | Allowed Write Scope | Forbidden Paths |
| :--- | :--- | :--- | :--- |
| **TV1** | Team Lead & Cloud/DevOps | `terraform/**`, `docs/architecture.png` | `backend/**`, `frontend/**`, `tests/**`, `.github/**`, `README.md` |
| **TV2** | Backend & Security | `backend/src/**`, `backend/tests/**`, `backend/package.json`, `backend/package-lock.json` | `backend/db/**`, `frontend/**`, `terraform/**`, `Dockerfile`, `docker-compose.yml` |
| **TV3** | Frontend & UX | `frontend/**` | `backend/**`, `terraform/**`, `Dockerfile`, `docker-compose.yml`, `.github/**` |
| **TV4** | Database, Docker & CI/CD | `backend/db/**`, `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `.github/workflows/**` | `backend/src/**`, `frontend/**`, `terraform/**` |
| **TV5** | QA, Load Test & Docs | `tests/**`, `docs/test-results.md`, `docs/checklist.md`, `docs/team-roles.md`, `README.md` | `backend/src/**`, `frontend/**`, `terraform/**`, `Dockerfile` |

**Rules on boundaries:**
1. If the user does not specify their role (`TV1`–`TV5`), **ask which role they are before editing files**.
2. If fixing a bug or building a feature requires changing a file outside the user's scope (e.g., TV3 needs a new Backend endpoint, or TV2 needs a new DB column), **DO NOT edit the other member's files**. Explain what change is needed so the user can coordinate with that teammate.
3. Shared files (`docs/api-contract.md`, `.gitignore`, `.editorconfig`, `.gitattributes`, `NOTE.md`, `AGENTS.md`, `.github/CODEOWNERS`) must NOT be modified casually inside feature work — only when explicitly requested as a standalone shared update.

---

## 2. Single Source of Truth (`docs/api-contract.md`)

- All REST routes, HTTP methods, status codes, query params (`?status=pending`, `?status=completed`), JWT claims, upload constraints (PDF/ZIP, max 10 MB), and PostgreSQL table/column names MUST match `docs/api-contract.md` exactly.
- Never invent or rename API fields/endpoints without explicit user confirmation.
- `GET /health` is mounted at root `/health` (returns HTTP `200` with DB status, or `503` if DB is unreachable). All other API endpoints use prefix `/api/v1`.

---

## 3. Git Safety Rules

- **NEVER** run destructive Git commands (`git push --force`, `git reset --hard`, `git clean -fd`).
- **DO NOT** run `git commit` or `git push` automatically; only run them when the user explicitly requests it in that turn (and during normal team feature work, push to your role branch `tv<1-5>/...` rather than `main` unless the user explicitly requests a `main` push for repo setup/admin).
- Always check `git status` before staging, and never modify or stage `.env` or secret files.

---

## 4. Formatting & Dependency Hygiene (Prevent Diff Noise)

- Follow `.editorconfig` strictly: UTF-8, `LF` line endings, 2-space indentation, final newline.
- **Do NOT reformat unrelated code or untouched lines/files.** Keep diffs minimal and surgical to the requested task.
- **Do NOT install new npm packages or upgrade versions** (`npm install <pkg>`) unless explicitly approved by the user, to avoid `package-lock.json` conflicts.
- Do NOT create scratch files, temporary notes, or IDE/agent config files inside the repository.

---

## 5. Security Rules (Zero-Tolerance Course Requirement)

- **NEVER** hardcode real passwords, database connection strings with real credentials, JWT secrets, cloud access keys, or private keys in code, tests, Dockerfiles, Terraform files, or docs.
- **NEVER** read, print, or commit `.env`, `*.pem`, `*.key`, `*.tfvars`, or service-account JSON files.
- Always use `process.env.*` (or Secret Manager references in cloud deployment) and provide non-secret placeholders only in `.env.example` and `terraform/terraform.tfvars.example`.
