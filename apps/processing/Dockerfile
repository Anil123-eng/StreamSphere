# StreamSphere processing service (FastAPI).
FROM python:3.11-slim AS base
WORKDIR /app
ENV PYTHONUNBUFFERED=1
COPY apps/processing/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/processing/app ./app
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]