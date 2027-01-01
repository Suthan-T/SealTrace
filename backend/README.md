# SealTrace Backend Setup Guide

## 1. Prerequisites
- Python 3.10+
- PostgreSQL 14+ running locally on Windows

## 2. Create Virtual Environment & Install Dependencies
```powershell
cd d:\SealTrace\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## 3. Configure Environment Variables
```powershell
Copy-Item .env.example .env
```
Edit `.env` and set your local PostgreSQL `DATABASE_URL` and a strong `JWT_SECRET_KEY`.

## 4. Create Database (PostgreSQL)
In `psql` or pgAdmin:
```sql
CREATE DATABASE sealtrace;
```

## 5. Run Migrations
```powershell
alembic upgrade head
```

## 6. Start the API Server
```powershell
uvicorn app.main:app --reload --port 8000
```
- Swagger UI: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/health`

## 7. Run Tests
```powershell
pytest -v
```
