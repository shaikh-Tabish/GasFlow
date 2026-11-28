# GasFlow REST API — Commercial LPG Cylinder Supply Management

Backend REST API for GasFlow built with **Node.js, Express, TypeScript, Prisma ORM, and PostgreSQL**.

## Features & Modules

- **Authentication & RBAC**: JWT auth with role hierarchy (`ADMIN`, `STAFF`, `DELIVERY`) and granular action permissions.
- **Customers**: Commercial customer management with address, contact, and category tagging.
- **Products**: Commercial LPG cylinder SKUs (19kg, 47.5kg LOT, 35kg Industrial, 5kg FTL).
- **Suppliers & Purchases**: Primary supply intake (Go Gas, Western LPG) with idempotent PO confirmation.
- **Dual-State Inventory**: On-hand vs. reserved tracking for full cylinders, empty cylinder returns, low-stock alerts, and append-only audit trail.
- **Orders**: Price snapshotting, live stock checks, confirmation and reservation workflows.
- **Deliveries**: Driver dispatch queue, multi-point outcome reconciliation (`DELIVERED`, `PARTIAL`, `FAILED`), empty return tally.
- **Invoices**: Unique active invoice per delivered order, automated due date calculation.
- **Payments**: Idempotent payment recording, duplicate prevention, overpayment guardrails, and admin-only voiding.
- **Reports**: Sales, purchases, inventory status, delivery success metrics, and aging receivables.

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and configure your PostgreSQL connection string:
   ```env
   DATABASE_URL="postgresql://postgres:password@localhost:5432/gasflow_db"
   JWT_SECRET="gasflow_super_secret_jwt_key_2026_dev_mode"
   PORT=4000
   ```

3. **Prisma Setup & Migrations**:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name init
   ```

4. **Seed Database with Demo Data**:
   ```bash
   npm run db:seed
   ```

5. **Start Development Server**:
   ```bash
   npm run dev
   ```

API health endpoint: `http://localhost:4000/health`
