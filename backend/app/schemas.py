from datetime import datetime
from pydantic import BaseModel, EmailStr, Field

from .models import ProjectRole, TaskStatus


class UserPublic(BaseModel):
    id: str
    name: str
    email: EmailStr


class AuthSignupIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)


class AuthLoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class AuthOut(BaseModel):
    token: str
    user: UserPublic


class ProjectCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)


class ProjectUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)


class ProjectOut(BaseModel):
    id: str
    name: str
    description: str | None
    created_at: datetime
    updated_at: datetime
    my_role: ProjectRole


class MemberAddIn(BaseModel):
    email: EmailStr
    role: ProjectRole = ProjectRole.MEMBER


class TaskCreateIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    due_date: datetime | None = None
    assigned_to_id: str | None = None


class TaskUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    status: TaskStatus | None = None
    due_date: datetime | None = None
    assigned_to_id: str | None = None


class TaskOut(BaseModel):
    id: str
    title: str
    description: str | None
    status: TaskStatus
    due_date: datetime | None
    created_at: datetime
    updated_at: datetime
    created_by: UserPublic
    assigned_to: UserPublic | None


class DashboardOut(BaseModel):
    counts: dict[TaskStatus, int]
    overdue: list[dict]

