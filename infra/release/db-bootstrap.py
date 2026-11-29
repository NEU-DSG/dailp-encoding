import json
import os
import secrets
from dataclasses import dataclass
from urllib.parse import quote, urlencode

import boto3
import psycopg
from psycopg import sql

CA = "/etc/ssl/certs/rds-ca.pem"


@dataclass(frozen=True)
class DatabaseLogin:
    username: str
    secret_arn_env: str
    grant_create_on_schema: bool = False


DATABASE_LOGINS = (
    DatabaseLogin(
        "dailp_migrator", "MIGRATION_SECRET_ARN", grant_create_on_schema=True
    ),
    DatabaseLogin("dailp_app", "APP_SECRET_ARN"),
)


def database_url(username: str, password: str) -> str:
    host = os.environ["POSTGRES_HOST"]
    tls = urlencode({"sslmode": "verify-full", "sslrootcert": CA})
    return (
        f"postgresql://{quote(username, safe='')}:{quote(password, safe='')}"
        f"@{host}:5432/dailp?{tls}"
    )


def read_secret(sm, arn: str) -> str:
    return sm.get_secret_value(SecretId=arn)["SecretString"]


def admin_database_url(sm) -> str:
    admin = json.loads(read_secret(sm, os.environ["RDS_ADMIN_SECRET_ARN"]))
    return database_url(admin["username"], admin["password"])


def get_or_create_login_password(sm, login: DatabaseLogin, role_exists: bool) -> str:
    arn = os.environ[login.secret_arn_env]

    try:
        value = read_secret(sm, arn)
    except sm.exceptions.ResourceNotFoundException as exc:
        if role_exists:
            raise RuntimeError("Role already exists without a current secret") from exc

        password = secrets.token_urlsafe(32)
        sm.put_secret_value(
            SecretId=arn, SecretString=json.dumps({"password": password})
        )
        return password

    payload = json.loads(value)
    password = payload.get("password") if isinstance(payload, dict) else None
    if not isinstance(password, str) or not password:
        raise ValueError("Database login secret must contain a nonempty password")
    return password


def initialize_database(db: psycopg.Connection) -> None:
    # Serialize bootstrap retries against the same database.
    db.execute("SELECT pg_advisory_lock(726381420)")

    # Existing SQLx migrations use IF NOT EXISTS for these extensions.
    db.execute('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"')
    db.execute("CREATE EXTENSION IF NOT EXISTS ltree")


def role_exists(db: psycopg.Connection, username: str) -> bool:
    row = db.execute(
        "SELECT 1 FROM pg_roles WHERE rolname = %s", (username,)
    ).fetchone()
    return row is not None


def ensure_role(
    db: psycopg.Connection, login: DatabaseLogin, password: str, exists: bool
) -> None:
    role = sql.Identifier(login.username)
    if not exists:
        verifier = db.pgconn.encrypt_password(
            password.encode(), login.username.encode(), b"scram-sha-256"
        ).decode()
        db.execute(
            sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                role, sql.Literal(verifier)
            )
        )

    db.execute(sql.SQL("GRANT CONNECT ON DATABASE dailp TO {}").format(role))
    db.execute(sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(role))
    if login.grant_create_on_schema:
        db.execute(sql.SQL("GRANT CREATE ON SCHEMA public TO {}").format(role))


def bootstrap_login(db: psycopg.Connection, sm, login: DatabaseLogin) -> None:
    exists = role_exists(db, login.username)
    password = get_or_create_login_password(sm, login, exists)
    ensure_role(db, login, password, exists)


def main() -> None:
    sm = boto3.client("secretsmanager")
    admin_url = admin_database_url(sm)

    with psycopg.connect(admin_url, autocommit=True, connect_timeout=15) as db:
        initialize_database(db)
        for login in DATABASE_LOGINS:
            print(f"Bootstrapping database login: {login.username}")
            bootstrap_login(db, sm, login)

    print("Database login bootstrap complete")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Don't send DSNs or credential-bearing SQL to CloudWatch.
        print(
            f"Database bootstrap failed: {type(exc).__name__}; "
            f"SQLSTATE={getattr(exc, 'sqlstate', None)}"
        )
        raise SystemExit(1) from None
