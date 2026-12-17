FROM node:24-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=optional
COPY frontend/ ./
ARG EB_PCBKIT_PRODUCTION=0

RUN if [ "$EB_PCBKIT_PRODUCTION" = "1" ]; then \
    apt-get update && \
    apt-get install -y --no-install-recommends curl ca-certificates && \
    mkdir -p /opt/pcbkit && \
    cd /opt/pcbkit && \
    for name in cc1plus.js cc1plus.wasm avr-as.js avr-ld.js objcopy.js sdk.bin NOTICE.json licenses.tar.gz manifest.json; do \
      curl --fail --location --retry 3 --connect-timeout 30 \
        "https://github.com/pcbkit-io/toolchain/releases/download/avr-gcc-15.2.0-pcbkit-4/$name" \
        --output "$name" || exit 1; \
    done && \
    echo "48fa583b3b925d04ba1a091498d28fbb8768dae84bddc985fd441a0c93010b6f  NOTICE.json" | sha256sum -c - && \
    echo "8afae9cb76c5b4ac7063bcec2d235fb27cd034e42f8d62c7f3d1a09ba1f559bc  licenses.tar.gz" | sha256sum -c - && \
    echo "e368c39dc4a10978fb2fe450460b9707bdfeaeeba39909a7ddfceafb0ef26647  manifest.json" | sha256sum -c -; \
    fi

RUN EB_PCBKIT_PRODUCTION="$EB_PCBKIT_PRODUCTION" \
    EB_PCBKIT_RUNTIME_DIR=/opt/pcbkit npm run build

FROM python:3.14-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 ngspice && rm -rf /var/lib/apt/lists/*     && groupadd --system eb && useradd --system --gid eb --home-dir /app eb
RUN ngspice --version
ENV ELECTROBRIDGE_ARDUINO_COMPILE=0
ENV ELECTROBRIDGE_GUEST_ENABLED=1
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
