# syntax=docker/dockerfile:1.7
# APOS production API image. One worker is intentional: JobStore is in-memory
# and download tokens are valid only in the process that created them.
FROM python:3.12.10-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HOME=/tmp \
    TMPDIR=/tmp \
    APOS_ENV=production \
    APOS_CONVERSION_TEMP=/var/lib/apos/tmp

RUN groupadd --system --gid 10001 apos \
    && useradd --system --uid 10001 --gid apos --home /tmp --shell /usr/sbin/nologin apos

WORKDIR /app
COPY apps/apos-api/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY apps/apos-api/app ./app
RUN mkdir -p /var/lib/apos/tmp \
    && chown -R apos:apos /var/lib/apos

USER apos
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=8s --start-period=25s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health/ready', timeout=5)"]

# Access logs are disabled because download tokens appear in URL paths.
# The API port is internal-only; --forwarded-allow-ips=* is safe only because
# the container port is never published and nginx is the sole private peer.
CMD ["uvicorn", "app.main:app", \
     "--host", "0.0.0.0", \
     "--port", "8000", \
     "--workers", "1", \
     "--no-access-log", \
     "--no-server-header", \
     "--proxy-headers", \
     "--forwarded-allow-ips=*", \
     "--timeout-keep-alive", "65"]
