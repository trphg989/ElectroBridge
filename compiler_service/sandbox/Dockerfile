FROM python:3.14-slim-bookworm
ARG CLI_VERSION=1.6.0
ARG AVR_VERSION=1.8.8
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN set -eux; cd /tmp; asset="arduino-cli_${CLI_VERSION}_Linux_64bit.tar.gz"; base="https://github.com/arduino/arduino-cli/releases/download/v${CLI_VERSION}"; curl -fsSL --retry 3 "$base/$asset" -o "$asset"; curl -fsSL --retry 3 "$base/${CLI_VERSION}-checksums.txt" -o checksums.txt; grep -E "[[:space:]]\*?${asset}$" checksums.txt > selected.sha256; sha256sum -c selected.sha256; tar -xzf "$asset" -C /usr/local/bin arduino-cli; rm "$asset" checksums.txt selected.sha256
COPY arduino-cli.yaml /opt/arduino/config.yaml
RUN mkdir -p /work /opt/arduino/data && arduino-cli --config-file /opt/arduino/config.yaml core update-index && arduino-cli --config-file /opt/arduino/config.yaml core install "arduino:avr@${AVR_VERSION}" && arduino-cli --config-file /opt/arduino/config.yaml core list && rm -rf /work/* && chmod -R a+rX /opt/arduino
RUN groupadd -g 10001 compiler && useradd -u 10001 -g 10001 -M -d /work compiler
COPY worker.py /opt/worker.py
ENV HOME=/work TMPDIR=/tmp XDG_CACHE_HOME=/work/cache PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001:10001
WORKDIR /work
ENTRYPOINT ["python", "/opt/worker.py"]
