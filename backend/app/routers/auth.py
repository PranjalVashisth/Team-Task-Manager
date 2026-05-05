from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..schemas import AuthLoginIn, AuthOut, AuthSignupIn, UserPublic
from ..security import create_access_token, hash_password, new_id, verify_password
from ..deps import get_current_user


router = APIRouter()


@router.post("/signup", response_model=AuthOut, status_code=201)
def signup(payload: AuthSignupIn, db: Session = Depends(get_db)):
    email = payload.email.lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="Email already in use")

    user = User(id=new_id(), name=payload.name, email=email, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return {"token": token, "user": UserPublic(id=user.id, name=user.name, email=user.email)}


@router.post("/login", response_model=AuthOut)
def login(payload: AuthLoginIn, db: Session = Depends(get_db)):
    email = payload.email.lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token(user.id)
    return {"token": token, "user": UserPublic(id=user.id, name=user.name, email=user.email)}


@router.get("/me", response_model=dict)
def me(user: User = Depends(get_current_user)):
    return {"user": UserPublic(id=user.id, name=user.name, email=user.email)}

