import argparse
import sqlite3
from pathlib import Path

import database
from config import Config
from migration_runner import migration_status, upgrade_database


def _legacy_schema_exists():
    path = Path(Config.get_sqlite_path())
    if not path.exists():
        return False
    connection = database.get_db_connection()
    try:
        row = connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'"
        ).fetchone()
        return bool(row)
    finally:
        connection.close()


def db_upgrade():
    if not _legacy_schema_exists():
        database.init_db(seed_demo=False)
        applied = []
    else:
        applied = upgrade_database()
    print("Database is up to date." if not applied else f"Applied: {', '.join(applied)}")


def db_status():
    for item in migration_status():
        suffix = f" ({item['applied_at']})" if item["applied_at"] else ""
        print(f"{item['version']} {item['name']}: {item['status']}{suffix}")


def seed_demo():
    database.init_db(seed_demo=False)
    database.seed_users()
    print("Development demo data is present. Existing records were preserved.")


def db_backup(destination):
    source = Path(Config.get_sqlite_path()).resolve()
    target = Path(destination).resolve()
    if source == target:
        raise ValueError("Backup destination must differ from the active database")
    target.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(source) as source_connection, sqlite3.connect(target) as target_connection:
        source_connection.backup(target_connection)
    print(f"Backup created: {target}")


def build_parser():
    parser = argparse.ArgumentParser(description="EduPredict database management")
    subcommands = parser.add_subparsers(dest="command", required=True)

    db_parser = subcommands.add_parser("db")
    db_commands = db_parser.add_subparsers(dest="db_command", required=True)
    db_commands.add_parser("upgrade")
    db_commands.add_parser("status")
    backup_parser = db_commands.add_parser("backup")
    backup_parser.add_argument("destination")

    subcommands.add_parser("seed-demo")
    return parser


def main():
    args = build_parser().parse_args()
    if args.command == "seed-demo":
        seed_demo()
    elif args.db_command == "upgrade":
        db_upgrade()
    elif args.db_command == "status":
        db_status()
    elif args.db_command == "backup":
        db_backup(args.destination)


if __name__ == "__main__":
    main()
