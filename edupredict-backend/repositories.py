from datetime import datetime, timezone

from sqlalchemy import func, select

from models import User
from orm import session_scope
from security import normalize_email


def _utc_now_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _user_dict(user, include_password=False):
    if user is None:
        return None
    data = {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "department": user.department,
        "created_at": user.created_at,
        "updated_at": user.updated_at,
        "is_active": bool(user.is_active),
        "token_version": int(user.token_version or 0),
        "last_login_at": user.last_login_at,
        "login_count": int(user.login_count or 0),
        "contact_number": user.contact_number,
        "start_date": user.start_date,
        "notification_preferences_json": user.notification_preferences_json,
        "profile_notes": user.profile_notes,
        "status_reason": user.status_reason,
        "created_by_user_id": user.created_by_user_id,
        "updated_by_user_id": user.updated_by_user_id,
    }
    if include_password:
        data["password_hash"] = user.password_hash
    return data


class UserRepository:
    @staticmethod
    def get_by_email(email, include_password=False):
        normalized = normalize_email(email)
        with session_scope() as session:
            user = session.scalar(
                select(User).where(func.lower(User.email) == normalized)
            )
            return _user_dict(user, include_password=include_password)

    @staticmethod
    def record_successful_login(email):
        normalized = normalize_email(email)
        with session_scope() as session:
            user = session.scalar(
                select(User).where(func.lower(User.email) == normalized)
            )
            if not user:
                return False
            user.last_login_at = _utc_now_naive()
            user.login_count = int(user.login_count or 0) + 1
            user.updated_at = _utc_now_naive()
            return True

    @staticmethod
    def update_password(email, password_hash):
        normalized = normalize_email(email)
        with session_scope() as session:
            user = session.scalar(
                select(User).where(func.lower(User.email) == normalized)
            )
            if not user:
                return False
            user.password_hash = password_hash
            user.token_version = int(user.token_version or 0) + 1
            user.updated_at = _utc_now_naive()
            return True

    @staticmethod
    def increment_token_version(email):
        normalized = normalize_email(email)
        with session_scope() as session:
            user = session.scalar(
                select(User).where(func.lower(User.email) == normalized)
            )
            if not user:
                return False
            user.token_version = int(user.token_version or 0) + 1
            user.updated_at = _utc_now_naive()
            return True
