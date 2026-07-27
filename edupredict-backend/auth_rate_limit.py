"""Persistent, privacy-preserving login abuse protection.

The limiter stores keyed hashes rather than raw email/IP identifiers.  Both the
account and the account/source pair are limited so distributed and focused
password attacks are throttled without blocking unrelated users behind one NAT.
"""

import datetime
import hashlib
import hmac
import math

from sqlalchemy import text

from config import Config
from orm import session_scope


def _utcnow():
    return datetime.datetime.now(datetime.timezone.utc)


def _as_utc(value):
    if value is None:
        return None
    if isinstance(value, datetime.datetime):
        parsed = value
    else:
        parsed = datetime.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=datetime.timezone.utc)
    return parsed.astimezone(datetime.timezone.utc)


def _subject_hash(kind, value):
    payload = f"{kind}:{value}".encode("utf-8")
    return hmac.new(
        str(Config.SECRET_KEY).encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()


def _subjects(email, remote_address):
    normalized_email = str(email or "").strip().lower()
    source = str(remote_address or "unknown").strip() or "unknown"
    return (
        _subject_hash("email", normalized_email),
        _subject_hash("email_source", f"{normalized_email}|{source}"),
    )


def retry_after_seconds(email, remote_address, now=None):
    """Return remaining lock seconds, or zero when a login may be attempted."""

    current = now or _utcnow()
    hashes = _subjects(email, remote_address)
    with session_scope() as session:
        rows = session.execute(
            text(
                """
                SELECT locked_until
                  FROM auth_login_limits
                 WHERE subject_hash IN (:email_hash, :source_hash)
                """
            ),
            {"email_hash": hashes[0], "source_hash": hashes[1]},
        ).mappings().all()

    remaining = [
        max(0, math.ceil((_as_utc(row["locked_until"]) - current).total_seconds()))
        for row in rows
        if row["locked_until"] is not None
    ]
    return max(remaining, default=0)


def record_failure(email, remote_address, now=None):
    """Record a failed attempt and return any resulting lock duration."""

    current = now or _utcnow()
    window = datetime.timedelta(seconds=Config.LOGIN_RATE_LIMIT_WINDOW_SECONDS)
    lock_until = current + datetime.timedelta(seconds=Config.LOGIN_LOCKOUT_SECONDS)

    with session_scope() as session:
        for subject_hash in _subjects(email, remote_address):
            row = session.execute(
                text(
                    """
                    SELECT failure_count, window_started_at, locked_until
                      FROM auth_login_limits
                     WHERE subject_hash = :subject_hash
                    """
                ),
                {"subject_hash": subject_hash},
            ).mappings().first()

            if row is None:
                failure_count = 1
                window_started_at = current
                existing_lock = None
                session.execute(
                    text(
                        """
                        INSERT INTO auth_login_limits (
                            subject_hash, failure_count, window_started_at,
                            last_failed_at, locked_until
                        ) VALUES (
                            :subject_hash, :failure_count, :window_started_at,
                            :last_failed_at, :locked_until
                        )
                        """
                    ),
                    {
                        "subject_hash": subject_hash,
                        "failure_count": failure_count,
                        "window_started_at": current,
                        "last_failed_at": current,
                        "locked_until": None,
                    },
                )
            else:
                started_at = _as_utc(row["window_started_at"])
                existing_lock = _as_utc(row["locked_until"])
                if current - started_at >= window:
                    failure_count = 1
                    window_started_at = current
                    existing_lock = None
                else:
                    failure_count = int(row["failure_count"] or 0) + 1
                    window_started_at = started_at

            new_lock = existing_lock
            if failure_count >= Config.LOGIN_RATE_LIMIT_MAX_FAILURES:
                new_lock = lock_until

            session.execute(
                text(
                    """
                    UPDATE auth_login_limits
                       SET failure_count = :failure_count,
                           window_started_at = :window_started_at,
                           last_failed_at = :last_failed_at,
                           locked_until = :locked_until
                     WHERE subject_hash = :subject_hash
                    """
                ),
                {
                    "subject_hash": subject_hash,
                    "failure_count": failure_count,
                    "window_started_at": window_started_at,
                    "last_failed_at": current,
                    "locked_until": new_lock,
                },
            )

    return retry_after_seconds(email, remote_address, now=current)


def clear_failures(email, remote_address):
    """Clear only the subjects associated with a successful login."""

    hashes = _subjects(email, remote_address)
    with session_scope() as session:
        session.execute(
            text(
                """
                DELETE FROM auth_login_limits
                 WHERE subject_hash IN (:email_hash, :source_hash)
                """
            ),
            {"email_hash": hashes[0], "source_hash": hashes[1]},
        )

