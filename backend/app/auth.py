
import os

import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User


load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")

JWKS_URL = f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"

jwks_client = jwt.PyJWKClient(JWKS_URL)

security = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    if not SUPABASE_URL:
        raise HTTPException(
            status_code=500,
            detail="Supabase URL configuration is missing."
        )

    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required."
        )

    token = credentials.credentials

    try:
        signing_key = jwks_client.get_signing_key_from_jwt(token)

        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256"],
            audience="authenticated",
            issuer=f"{SUPABASE_URL}/auth/v1"
        )

        auth_user_id = payload.get("sub")

        if not auth_user_id:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token."
            )

    except (jwt.InvalidTokenError, jwt.PyJWKClientError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token."
        )

    user = db.query(User).filter(
        User.auth_user_id == auth_user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=403,
            detail="BoardPoint account not found."
        )

    if user.account_status != "active":
        raise HTTPException(
            status_code=403,
            detail="Your account is not active."
        )

    return user


def require_admin(
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Administrator access required."
        )

    return current_user
