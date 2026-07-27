from contextlib import contextmanager
from threading import Lock

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from config import Config


_engines = {}
_engine_lock = Lock()


def _build_engine(database_url):
    options = {
        "echo": Config.DATABASE_ECHO,
        "future": True,
        "pool_pre_ping": True,
    }
    if database_url.startswith("sqlite"):
        options["connect_args"] = {"check_same_thread": False, "timeout": 30}

    engine = create_engine(database_url, **options)

    if database_url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragmas(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys = ON")
            cursor.execute("PRAGMA busy_timeout = 30000")
            cursor.close()

    return engine


def get_engine():
    database_url = Config.get_database_url()
    with _engine_lock:
        if database_url not in _engines:
            _engines[database_url] = _build_engine(database_url)
        return _engines[database_url]


def get_session_factory():
    return sessionmaker(bind=get_engine(), expire_on_commit=False, future=True)


@contextmanager
def session_scope():
    """Provide a transaction boundary with automatic rollback on errors."""

    session = get_session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def dispose_engines():
    """Test/helper hook for configurations that switch database paths."""

    with _engine_lock:
        for engine in _engines.values():
            engine.dispose()
        _engines.clear()
