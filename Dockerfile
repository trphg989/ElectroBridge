FROM node:24-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=optional
COPY frontend/ ./
RUN npm run build

FROM python:3.14-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 ngspice && rm -rf /var/lib/apt/lists/*     && groupadd --system eb && useradd --system --gid eb --home-dir /app eb
RUN ngspice --version
ENV ELECTROBRIDGE_ARDUINO_COMPILE=0
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN python -m pip install -r backend/requirements.txt
COPY backend/*.py backend/
COPY --from=frontend-build /build/frontend/dist frontend/dist
RUN mkdir -p /app/backend/data && chown -R eb:eb /app/backend/data
USER eb
WORKDIR /app/backend
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn production_app:create_app --factory --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
