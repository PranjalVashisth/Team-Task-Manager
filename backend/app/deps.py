from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from .db import get_db
from .models import ProjectMember, ProjectRole, User
from .security import decode_access_token
from .security import new_id


def get_current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not authorization:
        raise HTTPException(status_code=401, detail="Unauthorized")
    kind, _, token = authorization.partition(" ")
    if kind != "Bearer" or not token:
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        user_id = decode_access_token(token)
    except ValueError:
        raise HTTPException(status_code=401, detail="Unauthorized")

    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=401, detail="Unauthorized")
    return user


def require_project_membership(project_id: str, user: User, db: Session) -> ProjectMember:
    membership = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == project_id, ProjectMember.user_id == user.id)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=403, detail="Forbidden")
    return membership


def require_project_admin(membership: ProjectMember) -> None:
    if membership.role != ProjectRole.ADMIN:
        raise HTTPException(status_code=403, detail="Forbidden")

