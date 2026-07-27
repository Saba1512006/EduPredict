import re


MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128
VALID_ROLES = {"super_admin", "faculty_teacher", "student", "analyst", "analyst_agent"}
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(email):
    return str(email or "").strip().lower()


def validate_email(email):
    normalized = normalize_email(email)
    return bool(EMAIL_PATTERN.fullmatch(normalized))


def validate_password(password):
    """Return (is_valid, message) for newly created/changed passwords."""

    if not isinstance(password, str):
        return False, "Password is required"
    if len(password) < MIN_PASSWORD_LENGTH:
        return False, f"Password must be at least {MIN_PASSWORD_LENGTH} characters long"
    if len(password) > MAX_PASSWORD_LENGTH:
        return False, f"Password must be no more than {MAX_PASSWORD_LENGTH} characters long"
    if not re.search(r"[a-z]", password):
        return False, "Password must include a lowercase letter"
    if not re.search(r"[A-Z]", password):
        return False, "Password must include an uppercase letter"
    if not re.search(r"\d", password):
        return False, "Password must include a number"
    if not re.search(r"[^A-Za-z0-9]", password):
        return False, "Password must include a special character"
    return True, "Password meets the security policy"


def validate_role(role):
    if role not in VALID_ROLES:
        return False, "Unsupported account role"
    return True, "Role is valid"
