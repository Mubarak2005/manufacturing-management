# FlowForge MRP — Phase 2: Work Orders & Actual Production

A manufacturing ERP/MRP web app. **Problem Statement: "Manufacturing – From Order to Output, All in One Flow."**

This release delivers **Phase 2** on top of the working Phase 1 foundation: Work Orders generated from BOM
operations, Work Centers, operator execution with live timers (start/pause/resume/complete), MO production
progress, production records, and automatic inventory integration on completion. Phase 1 pages, auth, and
stock functionality are untouched.

Roadmap: Phase 1 Foundation & Planning (done) → **Phase 2 Work Orders & Production (this build)** → Phase 3 Automation, Analytics & Reports.

---

## Tech Stack

| Layer      | Tech |
|------------|------|
| Frontend   | React + Vite, Tailwind CSS, React Router, Lucide React, Recharts |
| Backend    | FastAPI + Python + Pydantic |
| Database   | MongoDB + PyMongo (via Motor, the async driver) |
| Auth       | JWT + bcrypt, 4 roles |

---

## Project Structure

```
manufacturing-erp/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, router registration
│   │   ├── database.py             # Mongo connection + collections (Phase 2 collections added)
│   │   ├── models.py               # Pydantic schemas (Phase 2 models added)
│   │   ├── auth.py                 # JWT + bcrypt + role-based guards, GET /api/auth/users (Admin)
│   │   ├── utils.py                # Shared helpers (ObjectId <-> str, etc.)
│   │   └── routers/
│   │       ├── auth.py             # signup / login / forgot-password / user list
│   │       ├── products.py         # Product CRUD
│   │       ├── boms.py             # BOM CRUD
│   │       ├── manufacturing_orders.py  # MO CRUD + material calculation
│   │       ├── stock.py            # Current stock + manual stock movements (Phase 1, untouched)
│   │       ├── dashboard.py        # KPI aggregation + Phase 2 KPIs (/dashboard/phase2)
│   │       ├── work_orders.py      # PHASE 2: generation, assignment, lifecycle, inventory hook
│   │       ├── work_centers.py     # PHASE 2: work center CRUD + guards
│   │       ├── production_records.py   # PHASE 2: production record history
│   │       └── mo_progress.py      # PHASE 2: per-operation MO progress
│   ├── seed.py                     # Realistic demo data
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/client.js           # Axios instance w/ JWT interceptor
    │   ├── context/AuthContext.jsx # Auth state (login/signup/logout)
    │   ├── components/
    │   │   ├── layout/             # Sidebar (role-aware nav), Header, AppLayout, AuthLayout, ProtectedRoute
    │   │   └── ui/                 # Badge, Modal, ConfirmDialog, States, StatCard
    │   └── pages/
    │       ├── Login.jsx, Signup.jsx, ForgotPassword.jsx
    │       ├── Dashboard.jsx       # Phase 1 KPIs + Phase 2 charts (Recharts)
    │       ├── Products.jsx
    │       ├── Bom.jsx
    │       ├── ManufacturingOrders.jsx, MoDetails.jsx  # + Production Progress card
    │       ├── StockLedger.jsx
    │       ├── WorkOrders.jsx      # PHASE 2: list, generate, assign, inline actions
    │       ├── WorkOrderDetails.jsx# PHASE 2: timer, start/pause/resume/complete, completion form
    │       ├── WorkCenters.jsx     # PHASE 2: work center CRUD
    │       ├── Operators.jsx       # PHASE 2: operator cards + workload stats
    │       └── Profile.jsx
    ├── package.json
    ├── vite.config.js              # Dev proxy: /api -> localhost:8000
    └── tailwind.config.js
```

---

## MongoDB Collections

- `users` — name, email, password_hash, role, created_at
- `products` — name, sku, type, unit, category, sales_price, cost_price, current_stock, minimum_stock, status
- `boms` — product_id, name, version, components[], operations[], status, notes
- `manufacturing_orders` — mo_number, product_id, quantity, bom_id, dates, assignee, status, required_materials[], operations[]
- `stock_movements` — product_id, movement_type, quantity, reference, date, balance (Phase 1 manual + Phase 2 auto)
- `work_orders` — **PHASE 2** wo_number, mo_id, product, operation, operator, work center, planned/actual duration, start/end times, status, paused_windows[], qty produced/rejected, notes
- `work_centers` — **PHASE 2** name, code, type, status (Available/Busy/Maintenance), description
- `production_records` — **PHASE 2** MO, WO, operator, work center, start/end, actual duration, qty produced/rejected, notes

React never talks to MongoDB directly — all access goes through the FastAPI REST layer.

---

## API Structure (all under `/api`)

| Resource | Endpoints |
|---|---|
| Auth | `POST /auth/signup`, `POST /auth/verify-signup-otp`, `POST /auth/resend-signup-otp`, `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/verify-otp`, `POST /auth/reset-password`, `GET /auth/me`, `GET /auth/users` (Admin) |
| Products | `GET/POST /products`, `GET/PUT/DELETE /products/{id}` |
| BOM | `GET/POST /boms`, `GET/PUT/DELETE /boms/{id}` |
| Manufacturing Orders | `GET/POST /manufacturing-orders`, `GET/PUT/DELETE /manufacturing-orders/{id}` |
| Stock | `GET /stock/current`, `GET/POST /stock/movements` (Phase 1, untouched) |
| Dashboard | `GET /dashboard/kpis`, `GET /dashboard/phase2` |
| Work Orders | `GET /work-orders`, `GET/PUT/DELETE /work-orders/{id}`, `POST /work-orders/generate/{mo_id}`, `POST /work-orders/{id}/assign`, `POST /work-orders/{id}/{start,pause,resume,complete}` |
| Work Centers | `GET/POST /work-centers`, `GET/PUT/DELETE /work-centers/{id}` |
| Production Records | `GET /production-records`, `GET/DELETE /production-records/{id}` |
| MO Progress | `GET /mo-progress/{mo_id}`, `GET /mo-progress/all/summary` |

Interactive API docs are auto-generated by FastAPI at `http://localhost:8000/docs`.

---

## Phase 2 Key Logic

### BOM → Material Calculation (Phase 1, unchanged)

Each BOM component stores a **per-unit quantity**. Required quantity = `component.quantity × mo.quantity`,
recalculated on MO create/update and shown on MO Details.

### Work Order Generation & Execution (Phase 2)

From an MO in *Planned* or *In Progress* status, **Generate Work Orders** creates one WO per BOM operation
(in order), each inheriting the MO number, product, and planned duration. WOs follow the state machine:

**Pending → In Progress → Paused ↔ In Progress → Completed**

- **Start / Pause / Resume / Complete** actions are role-guarded: only Admin, Manufacturing Manager, or the
  assigned Operator (own WOs only) may act. An operator sees only their assigned work orders.
- **Pause-window duration tracking**: paused time is recorded in `paused_windows`; actual duration =
  `(ended_at − started_at) − Σ paused windows`. Shown as Planned vs Actual on the WO table and details page.
- **Completion form**: the operator/manager enters quantity produced, quantity rejected, and notes. A
  **production record** is automatically stored, and the MO's progress is recomputed.
- **Assignment**: an WO can be assigned to an Operator and a Work Center. A work center cannot be deleted
  while it has assigned work orders; an operator can be removed only from pending WOs.

### Inventory Integration on Completion

When **all** work orders of an MO are completed, the backend automatically:

1. Consumes the required materials (BOM per-unit qty × MO quantity) via **Stock Out** movements — e.g.
   10 Wooden Tables × 4 legs = **40 legs consumed**.
2. Receipts the total quantity produced as **Stock In** finished goods.
3. Updates current stock in real time.

Movements are clearly annotated (`Auto-consumed on MO completion: …`, `Auto-receipt on MO completion: …`)
and appear in the Stock Ledger's Movements tab, so Phase 1 manual stock functionality remains intact and
fully auditable.

### Real Email-Verified Authentication

Signup is a two-step, server-verified flow — no account is ever created from an unreachable or made-up
email address:

1. **`POST /auth/signup`** — validates the submitted details and emails a 6-digit OTP to the address
   entered. Nothing is written to the `users` collection yet; the details (with the password already
   bcrypt-hashed) sit in a short-lived `pending_signups` record alongside a hashed OTP that expires in
   10 minutes.
2. **`POST /auth/verify-signup-otp`** — the user enters the code from their inbox. Only once it matches
   does the real `users` document get created, and the response logs them straight in. Wrong codes are
   rate-limited (5 attempts) and the pending record is deleted if it expires.
3. **`POST /auth/resend-signup-otp`** — issues a fresh code (45s cooldown to prevent spam).

The **same email + password** created here is what's used for `POST /auth/login` going forward, and
`forgot-password` follows the identical pattern: a 6-digit code is emailed (never returned in the JSON
response), verified, and only then can the password be reset. Public signup cannot create `Admin`
accounts — those are seeded directly (see `seed.py`) or created by an existing admin.

**This requires real SMTP credentials** in `backend/.env` (`SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`,
etc. — see `.env.example` for a Gmail App-Password example). Without them, signup and forgot-password
return a `503` explaining that email isn't configured, rather than silently faking success.

### Dashboard Enhancements (Phase 2)

The dashboard now adds a Production section: Active / Paused / Completed Work Orders, Today's Output,
Work Center availability (e.g. `0 / 2 free`), plus two Recharts visualizations — **Daily Production (last 7
days)** area chart and **Operator Workload** bar chart (completed vs in-progress WOs per operator).
MO Details also has a **Production Progress** card with per-operation status (Pending / In Progress /
Completed / Not Generated), operator names, quantities produced, and overall %.

### Navigation (matches the spec)

Dashboard → Manufacturing (Manufacturing Orders, Work Orders) → Master Data (Products, BOM, Stock Ledger,
Operators, Work Centers) → Reports (coming Phase 3). The sidebar is **role-aware**: Inventory Managers see
only stock/master data, Operators see only Dashboard and Work Orders (their own).

---

## Running the App Locally

### Prerequisites
- Python 3.10+
- Node.js 18+
- A running MongoDB instance (local install or a free MongoDB Atlas cluster)

### 1. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env if your Mongo URI, DB name, or JWT secret differ from the defaults

# Seed realistic demo data (users, products, BOMs, MOs, stock movements, work centers)
python seed.py

# Start the API
uvicorn app.main:app --reload --port 8000
```

The API is now live at `http://localhost:8000` (docs at `/docs`).

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

The app is now live at `http://localhost:5173`. In dev mode, Vite proxies `/api/*` requests to
`http://localhost:8000`, so no CORS configuration is needed locally beyond what's already set up.

### 3. Log in

Use the seeded demo accounts (also shown as quick-login buttons on the Login page):

| Role | Email | Password |
|---|---|---|
| Admin | admin@erp.com | Admin@123 |
| Manufacturing Manager | manager@erp.com | Manager@123 |
| Inventory Manager | inventory@erp.com | Inventory@123 |
| Operator | operator@erp.com | Operator@123 |

Or sign up a new account from `/signup` (defaults to the Operator role).

---

## Main Workflow (all functional end-to-end)

**Login → Dashboard → Products → BOM → Manufacturing Order → Generate Work Orders → Assign Operator & Work Center → Start → Pause/Resume → Complete (qty produced/rejected + notes) → Production Record → Material Consumption → Finished Stock In → Dashboard**

1. Log in as Manufacturing Manager (or Admin).
2. Open **Manufacturing Orders**, view or create an MO (e.g. MO-0002, 20 Wooden Chairs).
3. Go to **Work Orders** → *Generate Work Orders* → pick the MO → one WO per operation is created.
4. *Assign* a WO to an operator (e.g. Amit Kumar) and a work center (e.g. Assembly Line 1).
5. Open the WO **Details** page (or switch to the operator account): press **Start** and watch the live timer.
6. Use **Pause** / **Resume** to simulate breaks; actual duration automatically excludes paused time.
7. Press **Complete**, enter quantity produced (20), quantity rejected (1), and notes.
8. When the last WO of the MO completes, materials are automatically consumed and the finished goods are
   received into stock — verify in **Stock Ledger → Movements**.
9. Check **MO Details → Production Progress** for per-operation status, and the **Dashboard** for the updated
   production KPIs and charts.
10. The **Operators** page shows every operator's workload: assigned, active, and completed work orders.

---

## What's Coming in Phase 3

- Production analytics and utilization dashboards
- Scheduling automation and capacity planning
- Exportable reports (Excel/PDF)

These are intentionally out of scope for this build, per the roadmap — Phase 2 focuses purely on work order
execution and the link between production and inventory.
