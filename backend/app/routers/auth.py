from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from datetime import datetime, timedelta
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.database import get_db
from app.models.user import User
from app.schemas.user import UserCreate, UserResponse
from app.config import settings


router = APIRouter()

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/auth/login"
)


# ── Password hashing ──────────────────────────────────

def hash_password(password: str) -> str:
    truncated = password.encode("utf-8")[:72].decode(
        "utf-8",
        errors="ignore"
    )

    return pwd_context.hash(truncated)


# ── Password verification ─────────────────────────────

def verify_password(plain: str, hashed: str) -> bool:
    # Preserve compatibility with existing password hashes
    truncated = plain.encode("utf-8")[:72].decode(
        "utf-8",
        errors="ignore"
    )

    return pwd_context.verify(truncated, hashed)


# ── JWT access token generation ───────────────────────

def create_access_token(data: dict) -> str:
    to_encode = data.copy()

    expire = datetime.utcnow() + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )

    to_encode.update({"exp": expire})

    return jwt.encode(
        to_encode,
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM
    )


# ── Authenticate current user ──────────────────────────

def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            options={"require_exp": True}
        )

        email = payload.get("sub")

        if not isinstance(email, str) or not email.strip():
            raise credentials_exception

    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(
        User.email == email
    ).first()

    if user is None:
        raise credentials_exception

    return user


# ── Register new user ─────────────────────────────────

@router.post("/register", response_model=UserResponse)
def register(
    user: UserCreate,
    db: Session = Depends(get_db)
):
    # Validate full name
    if not user.full_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Full name cannot be empty"
        )

    # Validate minimum password length
    if len(user.password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least 8 characters"
        )

    # Prevent silent bcrypt password truncation
    if len(user.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="Password must not exceed 72 UTF-8 bytes"
        )

    # Check whether email is already registered
    existing = db.query(User).filter(
        User.email == user.email
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    # Create user
    new_user = User(
        full_name=user.full_name.strip(),
        email=user.email,
        hashed_password=hash_password(user.password)
    )

    db.add(new_user)

    # Handle concurrent duplicate registrations
    try:
        db.commit()

    except IntegrityError:
        db.rollback()

        existing = db.query(User).filter(
            User.email == user.email
        ).first()

        if existing:
            raise HTTPException(
                status_code=400,
                detail="Email already registered"
            )

        raise HTTPException(
            status_code=500,
            detail="Unable to create account"
        )

    db.refresh(new_user)

    return new_user


# ── Login existing user ───────────────────────────────

@router.post("/login")
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    db_user = db.query(User).filter(
        User.email == form_data.username
    ).first()

    if not db_user or not verify_password(
        form_data.password,
        db_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"}
        )

    token = create_access_token({
        "sub": db_user.email
    })

    return {
        "access_token": token,
        "token_type": "bearer"
    }