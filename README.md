# SustainIQ - Multi-Tenant ESG Data Ingestion & Audit Platform

SustainIQ is a production-grade enterprise platform designed to ingest activity data from multiple ERPs, utility portals, and travel engines, normalize it, run standard GHG calculations, flag anomalies, and log all changes in an immutable audit ledger.

---

## 1. Core Architecture

- **Backend**: Django 5.x + Django REST Framework (DRF) running within a thread-safe `contextvars` multi-tenant structure.
- **Frontend**: React 18 + TypeScript + Tailwind CSS (Vite SPA) featuring dense tables and sliding drawers.
- **Data Normalizer & Math Engine**: Pandas-based CSV parser, unit normalization helper, Haversine spatial calculations, and EPA/DEFRA compliance calculators.
- **Auditing**: Signal-triggered immutable `AuditLog` mapping pre/post differences to log edits.
- **State Management**: React Query (TanStack Query) caching and Axios HTTP client interceptors.

---

## 2. Getting Started (Local Development)

### Prerequisites
- Python 3.11+
- Node.js 20+

### Step 1: Run the Django Backend
1. Open a terminal and navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Activate the virtual environment:
   - On Windows:
     ```powershell
     .\venv\Scripts\activate
     ```
   - On macOS/Linux:
     ```bash
     source venv/bin/activate
     ```
3. Run the migrations:
   ```bash
   python manage.py migrate
   ```
4. Seed the database with sandbox accounts and pre-calculated compliance data:
   ```bash
   python manage.py seed_db
   ```
5. Spin up the local development server:
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```

The backend API is now running at [http://localhost:8000](http://localhost:8000). You can explore Swagger API documentation directly at [http://localhost:8000/api/schema/docs/](http://localhost:8000/api/schema/docs/).

---

### Step 2: Run the React Frontend
1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Start the hot-reloading Vite server:
   ```bash
   npm run dev
   ```

The dashboard will open at [http://localhost:3000](http://localhost:3000).

---

## 3. Login Sandbox Accounts

To log in, use the credentials below or click the quick-fill buttons on the login screen:
- **Analyst (ESG Analyst)**:
  - **Username**: `analyst_acme`
  - **Password**: `Password123`
- **Admin (Enterprise Admin)**:
  - **Username**: `admin_acme`
  - **Password**: `Password123`

---

## 4. Ingestion Sample Files

Use the files inside `/sample-data/` to test file uploading:
- `sap_fuel_procurement.csv`: Tests fuel volume normalizations (Gallons -> Liters) and flags negative volumes.
- `utility_electricity.csv`: Tests electricity consumption spikes (Dallas plant 180MWh spike) and date overlaps.
- `corporate_travel.json`: Tests airport coordinate distance estimations and invalid IATA airport codes.

---

## 5. Deployment Setup

### Option 1: Docker-Compose (Recommended)
Spin up the entire platform including PostgreSQL and Redis with a single command:
```bash
docker-compose up --build
```
This serves the frontend dashboard on [http://localhost:3000](http://localhost:3000).

### Option 2: Production Services Cloud (Vercel & Render)
1. **Frontend (Vercel)**:
   - Connect your GitHub repo, select `frontend/` as root directory.
   - Configure the Build Command as `npm run build` and Output Directory as `dist`.
   - Set environment variables to point to the backend domain.
2. **Backend (Render / Railway)**:
   - Provision a PostgreSQL database and a Redis cache instance.
   - Connect the repo, select `backend/` as root directory.
   - Configure environment variables:
     - `DATABASE_URL` (Postgres connection URI)
     - `REDIS_URL` (Redis connection URI)
     - `CELERY_ALWAYS_EAGER=False`
     - `DJANGO_DEBUG=False`
