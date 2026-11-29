import json
import os
import runpy
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import psycopg


class FakeSecretsManager:
    class ResourceNotFoundException(Exception):
        pass

    exceptions = SimpleNamespace(ResourceNotFoundException=ResourceNotFoundException)

    def __init__(self, values: dict[str, str | None]) -> None:
        self.values = values.copy()
        self.writes: list[str] = []

    def get_secret_value(self, *, SecretId: str) -> dict[str, str]:
        value = self.values.get(SecretId)
        if value is None:
            raise self.ResourceNotFoundException(SecretId)
        return {"SecretString": value}

    def put_secret_value(self, *, SecretId: str, SecretString: str) -> None:
        if SecretId not in self.values:
            raise self.ResourceNotFoundException(SecretId)
        self.values[SecretId] = SecretString
        self.writes.append(SecretId)


@unittest.skipUnless(
    "DB_BOOTSTRAP_TEST_PORT" in os.environ,
    "Set DB_BOOTSTRAP_TEST_PORT to the port of a disposable PostgreSQL instance",
)
class DatabaseBootstrapTest(unittest.TestCase):
    def test_first_run_and_retry(self) -> None:
        port = int(os.environ["DB_BOOTSTRAP_TEST_PORT"])
        sm = FakeSecretsManager(
            {
                "admin": json.dumps(
                    {
                        "username": "postgres",
                        "password": os.environ["DB_BOOTSTRAP_TEST_PASSWORD"],
                    }
                ),
                "migrator": None,
                "app": None,
            }
        )
        bootstrap = runpy.run_path(str(Path(__file__).with_name("db-bootstrap.py")))
        connect = psycopg.connect

        def connect_locally(url: str, **kwargs) -> psycopg.Connection:
            return connect(
                url, hostaddr="127.0.0.1", port=port, sslmode="disable", **kwargs
            )

        with (
            patch.dict(
                os.environ,
                {
                    "POSTGRES_HOST": "127.0.0.1",
                    "RDS_ADMIN_SECRET_ARN": "admin",
                    "MIGRATION_SECRET_ARN": "migrator",
                    "APP_SECRET_ARN": "app",
                },
            ),
            patch.object(bootstrap["boto3"], "client", return_value=sm),
            patch.object(psycopg, "connect", side_effect=connect_locally),
        ):
            for phase in ("first run", "retry"):
                bootstrap["main"]()
                with self.subTest(phase=phase):
                    self.assertCountEqual(sm.writes, ["migrator", "app"])
                    for secret_id, username, can_create in (
                        ("migrator", "dailp_migrator", True),
                        ("app", "dailp_app", False),
                    ):
                        payload = json.loads(
                            sm.get_secret_value(SecretId=secret_id)["SecretString"]
                        )
                        self.assertEqual(set(payload), {"password"})
                        url = f"postgresql://{username}@127.0.0.1:5432/dailp"
                        with (
                            patch.dict(os.environ, {"PGPASSWORD": payload["password"]}),
                            connect_locally(url, connect_timeout=15) as db,
                        ):
                            privileges = db.execute(
                                "SELECT current_user, "
                                "has_schema_privilege('public', 'USAGE'), "
                                "has_schema_privilege('public', 'CREATE')"
                            ).fetchone()
                        self.assertEqual(privileges, (username, True, can_create))
