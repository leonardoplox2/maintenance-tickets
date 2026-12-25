# Build from the root of the repository, because the image also needs the SQL files in database/:
# docker build -f backend/Dockerfile .
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv/backend

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app app
COPY database /srv/database

RUN useradd --system app
USER app

# Prepares the database first, so a new version never runs against old procedures.
CMD ["sh", "-c", "python -m app.install_db && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
