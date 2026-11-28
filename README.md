# GasFlow — Commercial LPG Cylinder Supply Management System

[![Next.js](https://img.shields.io/badge/Next.js-15.5-black?style=flat&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?style=flat&logo=tailwindcss)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.21-lightgrey?style=flat&logo=express)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-5.22-2D3748?style=flat&logo=prisma)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?style=flat&logo=postgresql)](https://www.postgresql.org/)
[![License](https://img.shields.io/badge/License-Proprietary-red)](#)

A full-stack enterprise operations system purpose-built for commercial LPG cylinder distributors supplying hotels, restaurants, industrial facilities, and catering kitchens.

Based on **Software Requirements Specification (GASFLOW-SRS-001)** and **Business Requirements Document (v1.0)**.

---

## 🌟 Key Problems Solved

1. **Dual-State Inventory Leakage**: Tracks full and empty cylinders independently across depot on-hand, vehicle in-transit, and customer retention states.
2. **Stock Reservation Guardrails**: Atomic full-cylinder reservations prevent double-booking across concurrent customer orders.
3. **Delivery & Empty Reconciliation**: Enforces multi-state delivery outcomes (`DELIVERED`, `PARTIAL`, `FAILED`), automatically crediting returned empty cylinders and rolling undelivered full stock back to availability.
4. **Credit Control & Receivables**: Unique invoice per order constraint with overpayment blocking and idempotency keys to eliminate duplicate payments.
5. **Immutable Audit Trail**: Append-only transaction ledger records every single cylinder movement with balance verification.

---

## 🏗️ Architecture & Monorepo Structure

```
gasflow/
├── gasflow-ui/                   # Frontend Next.js 15 Web Application
│   ├── src/
│   │   ├── app/                  # App Router: 12 responsive pages
│   │   │   ├── page.tsx          # Real-time KPI Dashboard
│   │   │   ├── login/            # Enterprise authentication
│   │   │   ├── customers/        # 360° commercial buyer directory
│   │   │   ├── products/         # Cylinder SKU catalog
│   │   │   ├── inventory/        # Dual-state cards & audit ledger
│   │   │   ├── purchases/        # Go Gas supply replenishment
│   │   │   ├── orders/           # Reservation & dispatch workflow
│   │   │   ├── deliveries/       # Driver queue & empty reconciliation
│   │   │   ├── invoices/         # Invoicing, receipts & receivables
│   │   │   ├── reports/          # 5 analytical reports with CSV export
│   │   │   └── users/            # RBAC user management
│   │   ├── components/           # Modular UI & Layout components
│   │   ├── context/              # Central business logic & state engine
│   │   ├── data/                 # Seed & clean initial state models
│   │   ├── lib/                  # RBAC permissions & formatters
│   │   └── types/                # Strict TypeScript domain interfaces
│   ├── package.json
│   └── tsconfig.json
│
├── gasflow-api/                  # Backend Node.js / Express REST API
│   ├── prisma/
│   │   └── schema.prisma         # 15 Relational Models & 11 Enums
│   ├── src/
│   │   ├── index.ts              # Express Server, Helmet, CORS, Rate Limit
│   │   ├── db/seed.ts            # Production DB seeder
│   │   ├── middleware/           # JWT auth, RBAC guard, Error handlers
│   │   ├── lib/                  # Prisma client & sequence helpers
│   │   └── routes/               # 12 Modular REST Route Handlers
│   ├── package.json
│   └── tsconfig.json
│
├── .gitignore
└── README.md
```

---

## 📦 Commercial Cylinder SKUs

| SKU | Cylinder Specification | Tare / Gas Capacity | Typical Application |
|---|---|---|---|
| `CYL-19KG` | **19 kg Commercial LPG** | 19.0 kg Net | Restaurants, banquet halls, cloud kitchens |
| `CYL-47KG` | **47.5 kg Heavy Commercial (LOT)** | 47.5 kg Net | Liquid Off-Take industrial burners & boiler banks |
| `CYL-35KG` | **35 kg Industrial Cylinder** | 35.0 kg Net | Industrial manifold batteries & furnace setups |
| `CYL-05KG` | **5 kg FTL Commercial** | 5.0 kg Net | Food trucks, catering pop-ups, rapid swap stations |

---

## 🔒 Role-Based Access Control (RBAC)

The application implements a 3-tier permission hierarchy:

| Permission / Capability | Administrator (`ADMIN`) | Operations Staff (`STAFF`) | Delivery Driver (`DELIVERY`) |
|---|:---:|:---:|:---:|
| View Dashboard & Inventory | ✅ | ✅ | ✅ (Cylinders only) |
| Manage Commercial Customers | ✅ | ✅ (View/Edit) | ❌ |
| Create & Confirm Orders | ✅ | ✅ | ❌ |
| Dispatch Vehicles & Drivers | ✅ | ✅ | ❌ |
| Driver Portal & Delivery Tally | ✅ | ✅ | ✅ |
| Generate Invoices & Receipts | ✅ | ✅ | ❌ |
| Manual Stock Adjustments | ✅ | ❌ | ❌ |
| Void Payments / Invoices | ✅ | ❌ | ❌ |
| User & Role Administration | ✅ | ❌ | ❌ |

---

## 🛡️ Business Rules (BR-01 through BR-10)

* **BR-01 (Dual-State Non-Negative Guardrail)**: Stock on hand cannot drop below reserved quantities; adjustments cannot create negative inventory.
* **BR-02 (Price Snapshotting)**: Order items capture product unit selling price at order placement time; future price updates do not retroactively alter confirmed orders.
* **BR-03 (Safe Deletion)**: Customer records cannot be deleted if historical orders or invoices exist.
* **BR-04 (Idempotent Purchase Intake)**: Confirmed purchase orders cannot be confirmed a second time; duplicate requests return HTTP 409 Conflict.
* **BR-05 (Stock Reservation & Release)**: Order confirmation reserves full stock (`fullReserved += qty`). Cancellation returns reserved stock back to availability.
* **BR-06 (Delivery Stock Reconciliation)**: Vehicle dispatch deducts full cylinders from on-hand stock (`fullOnHand -= qty`). Delivery completion returns undelivered full cylinders to available stock and credits returned empties into `emptyOnHand`.
* **BR-07 (Unique Invoicing)**: Exactly one active non-void invoice is permitted per order.
* **BR-08 (Overpayment Prevention)**: Payments exceeding invoice outstanding balance are strictly rejected.
* **BR-09 (Payment Idempotency)**: Enforces unique idempotency keys and blocks duplicate reference numbers per invoice.
* **BR-10 (Admin-Only Reversals)**: Voiding invoices or payments requires `ADMIN` privileges and automatically recalibrates invoice balances.

---

## 🚀 Getting Started

### Prerequisites
* **Node.js**: v18.0.0 or higher (v20+ recommended)
* **npm**: v9.0.0 or higher
* **PostgreSQL** *(optional for frontend demo mode; required for REST API backend)*: v14+

---

### 1. Frontend Setup (Next.js)

```bash
cd gasflow-ui
npm install
npm run dev
```

* Web Application: **`http://localhost:3000`**
* Pre-configured Admin credentials:
  * **Email**: `admin@gasflow.in`
  * **Password**: `gasflow123`

---

### 2. Backend Setup (Node.js + Express + Prisma)

```bash
cd gasflow-api
npm install

# Configure environment
cp .env.example .env

# Generate Prisma client and run migrations
npx prisma generate
npx prisma migrate dev --name init

# Seed database with clean production baseline
npm run db:seed

# Start development server
npm run dev
```

* API Base URL: **`http://localhost:4000`**
* Health Endpoint: **`http://localhost:4000/health`**
* Prisma Studio Database Explorer:
  ```bash
  npx prisma studio
  ```
  *(Opens GUI at `http://localhost:5555`)*

---

## 📡 API Reference Overview

| Method | Endpoint | Description | Role Required |
|---|---|---|---|
| `POST` | `/api/auth/login` | Authenticate user & return JWT | Public |
| `GET` | `/api/auth/me` | Fetch active profile | All |
| `GET, POST` | `/api/customers` | List or create commercial customers | STAFF / ADMIN |
| `GET, PUT` | `/api/customers/:id` | View or edit customer details | STAFF / ADMIN |
| `DELETE` | `/api/customers/:id` | Safe customer deletion | ADMIN |
| `GET` | `/api/inventory` | Real-time dual-state cylinder balances | All |
| `POST` | `/api/inventory/adjust` | Manual stock adjustment | ADMIN |
| `GET, POST` | `/api/purchases` | Go Gas replenishment intake | STAFF / ADMIN |
| `PUT` | `/api/purchases/:id/confirm` | Idempotent purchase confirmation | STAFF / ADMIN |
| `GET, POST` | `/api/orders` | List or create customer orders | STAFF / ADMIN |
| `PUT` | `/api/orders/:id/confirm` | Confirm & reserve stock | STAFF / ADMIN |
| `PUT` | `/api/orders/:id/cancel` | Cancel order & release stock | STAFF / ADMIN |
| `GET, POST` | `/api/deliveries` | Delivery list or driver assignment | STAFF / ADMIN |
| `PUT` | `/api/deliveries/:id/dispatch` | Truck dispatch (deduct full stock) | STAFF / ADMIN |
| `PUT` | `/api/deliveries/:id/complete` | Complete delivery & reconcile empties | DELIVERY / ADMIN |
| `GET, POST` | `/api/invoices` | List or generate invoice for order | STAFF / ADMIN |
| `POST` | `/api/invoices/:id/void` | Void invoice | ADMIN |
| `GET, POST` | `/api/payments` | List or record payment receipt | STAFF / ADMIN |
| `POST` | `/api/payments/:id/void` | Void payment & restore balance | ADMIN |
| `GET` | `/api/reports/*` | Sales, Spend, Stock, Delivery & Aging | STAFF / ADMIN |

---

## 📄 License & Attribution

Developed for commercial LPG cylinder distributors. All rights reserved.
Built to enforce strict compliance with cylinder tracking and commercial gas distribution standards.
