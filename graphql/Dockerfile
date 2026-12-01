# base setup
FROM rust:1.91.1-bookworm AS base
WORKDIR /workspace


# development setup
FROM base AS dev

ARG CARGO_WATCH_VERSION=8.5.3
ARG SQLX_CLI_VERSION=0.7.4


WORKDIR /workspace

RUN cargo install cargo-watch --version "$CARGO_WATCH_VERSION" --locked \
    && cargo install sqlx-cli --version "$SQLX_CLI_VERSION" --locked \
    --no-default-features --features rustls,postgres
    # In the dev stage, immediately before cargo watch:
    #
ENTRYPOINT ["/bin/sh", "-ec", "if [ -n \"${DAILP_COGNITO_SERVER_ENDPOINT:-}\" ]; then set -a; . /run/cognito/pool.env; set +a; fi; exec \"$@\"", "--"]
CMD ["cargo", "watch", \
     "-w", "graphql", \
     "-w", "types", \
     "-i", "**/schema.graphql", \
     "-s", "sqlx migrate run --source /workspace/types/migrations && \
     cargo run --locked -p dailp-graphql --bin dailp-graphql-schema && \
     cargo run --locked -p dailp-graphql --bin dailp-graphql-local"]

# build standalone http server
FROM base AS builder

COPY Cargo.toml Cargo.lock rust-toolchain.toml ./
COPY graphql ./graphql
COPY types ./types
COPY migration ./migration

RUN SQLX_OFFLINE=true cargo build --locked --release \
  -p dailp-graphql \
  --bin dailp-graphql-local \
  --bin dailp-graphql-schema

RUN ./target/release/dailp-graphql-schema

# export schema
FROM scratch AS schema

COPY --from=builder \
    /workspace/graphql/schema.graphql \
    /schema.graphql

# RDS CA certificate for validation
FROM scratch AS rds-ca
ADD --chmod=0644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /rds-ca.pem

# sqlx tools
FROM base AS sqlx-tools
RUN cargo install sqlx-cli --version 0.7.4 --locked \
    --no-default-features --features rustls,postgres

# bootstrap the db
FROM python:3.14-slim-bookworm AS db-bootstrap
RUN pip install --no-cache-dir "boto3==1.40.0" "psycopg[binary]==3.2.13"
COPY --from=rds-ca /rds-ca.pem /etc/ssl/certs/rds-ca.pem
COPY infra/release/db-bootstrap.py /db-bootstrap.py
ENTRYPOINT ["python", "-u", "/db-bootstrap.py"]

# migrations
FROM postgres:18-bookworm AS migrate
COPY --from=sqlx-tools /usr/local/cargo/bin/sqlx /usr/local/bin/sqlx
COPY --from=rds-ca /rds-ca.pem /etc/ssl/certs/rds-ca.pem
COPY types/migrations /migrations
COPY infra/release/grant-app-access.sql /grant-app-access.sql
COPY infra/release/db-migrate.sh /db-migrate.sh
ENTRYPOINT ["/bin/sh", "/db-migrate.sh"]

# smoke test
FROM debian:bookworm-slim AS graphql-smoke

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl jq \
    && rm -rf /var/lib/apt/lists/*

COPY infra/release/graphql-smoke.sh /graphql-smoke.sh
ENTRYPOINT ["/bin/sh", "/graphql-smoke.sh"]

# release image
FROM debian:bookworm-slim AS release

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=rds-ca /rds-ca.pem /etc/ssl/certs/rds-ca.pem
COPY --from=builder \
    /workspace/target/release/dailp-graphql-local \
    /usr/local/bin/dailp-graphql-server

ENV GRAPHQL_SERVER_ADDRESS=0.0.0.0:8080
EXPOSE 8080
CMD ["/usr/local/bin/dailp-graphql-server"]
