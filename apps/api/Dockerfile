# Build from the repository root:
#   docker build -f apps/api/Dockerfile -t open-epoch-api .
#
# The image serves GraphQL and /health. It does not migrate or seed;
# those stay explicit so a container never invents a database URL.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PORT=8080 \
    OPEN_EPOCH_ROOT=/srv/open-epoch

WORKDIR /srv/open-epoch

RUN useradd --create-home --uid 10001 appuser

COPY tokens.json /srv/open-epoch/tokens.json
COPY packages/spec/epochspec.v1.schema.json /srv/open-epoch/packages/spec/epochspec.v1.schema.json
COPY packages/spec/python /tmp/epochspec
COPY apps/api /tmp/api

RUN pip install --no-cache-dir /tmp/epochspec \
    && pip install --no-cache-dir /tmp/api \
    && cp /tmp/api/alembic.ini /srv/open-epoch/alembic.ini \
    && cp -a /tmp/api/alembic /srv/open-epoch/alembic \
    && rm -rf /tmp/epochspec /tmp/api \
    && chown -R appuser:appuser /srv/open-epoch

USER appuser

EXPOSE 8080

CMD ["sh", "-c", "exec uvicorn open_epoch_api.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
