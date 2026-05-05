from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user, require_project_admin, require_project_membership
from ..models import Project, ProjectMember, ProjectRole, Task, TaskStatus, User
from ..schemas import MemberAddIn, ProjectCreateIn, ProjectOut, ProjectUpdateIn, TaskCreateIn, TaskUpdateIn, UserPublic
from ..security import new_id


router = APIRouter()


@router.get("", response_model=dict)
def list_projects(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    memberships = db.query(ProjectMember).filter(ProjectMember.user_id == user.id).all()
    project_ids = [m.project_id for m in memberships]
    projects = []
    if project_ids:
        projects = db.query(Project).filter(Project.id.in_(project_ids)).order_by(Project.updated_at.desc()).all()
    role_by_project = {m.project_id: m.role for m in memberships}
    out = []
    for p in projects:
        out.append(
            ProjectOut(
                id=p.id,
                name=p.name,
                description=p.description,
                created_at=p.created_at,
                updated_at=p.updated_at,
                my_role=role_by_project.get(p.id, ProjectRole.MEMBER),
            )
        )
    return {"projects": out}


@router.post("", response_model=dict, status_code=201)
def create_project(payload: ProjectCreateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    project = Project(id=new_id(), name=payload.name, description=payload.description, created_by_id=user.id)
    db.add(project)
    db.add(ProjectMember(id=new_id(), project_id=project.id, user_id=user.id, role=ProjectRole.ADMIN))
    db.commit()
    db.refresh(project)
    return {"project": {"id": project.id, "name": project.name, "description": project.description}}


@router.get("/{project_id}", response_model=dict)
def get_project(project_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return {
        "project": {"id": project.id, "name": project.name, "description": project.description},
        "my_role": membership.role,
    }


@router.patch("/{project_id}", response_model=dict)
def update_project(payload: ProjectUpdateIn, project_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)
    require_project_admin(membership)
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if payload.name is not None:
        project.name = payload.name
    if payload.description is not None:
        project.description = payload.description
    db.commit()
    db.refresh(project)
    return {"project": {"id": project.id, "name": project.name, "description": project.description}}


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)
    require_project_admin(membership)
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(project)
    db.commit()
    return None


@router.get("/{project_id}/members", response_model=dict)
def list_members(project_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _ = require_project_membership(project_id, user, db)
    members = db.query(ProjectMember).filter(ProjectMember.project_id == project_id).all()
    users = db.query(User).filter(User.id.in_([m.user_id for m in members])).all() if members else []
    user_by_id = {u.id: u for u in users}
    out = []
    for m in members:
        u = user_by_id.get(m.user_id)
        if u:
            out.append({"role": m.role, "user": UserPublic(id=u.id, name=u.name, email=u.email)})
    return {"members": out}


@router.post("/{project_id}/members", response_model=dict, status_code=201)
def add_member(payload: MemberAddIn, project_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)
    require_project_admin(membership)
    target_user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found. Ask them to sign up first.")
    existing = db.query(ProjectMember).filter(ProjectMember.project_id == project_id, ProjectMember.user_id == target_user.id).first()
    if existing:
        raise HTTPException(status_code=409, detail="User is already a member")

    member = ProjectMember(id=new_id(), project_id=project_id, user_id=target_user.id, role=payload.role)
    db.add(member)
    db.commit()
    return {"member": {"role": member.role, "user": UserPublic(id=target_user.id, name=target_user.name, email=target_user.email)}}


@router.delete("/{project_id}/members/{user_id}", status_code=204)
def remove_member(project_id: str, user_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)
    require_project_admin(membership)
    target = db.query(ProjectMember).filter(ProjectMember.project_id == project_id, ProjectMember.user_id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Member not found")
    if target.role == ProjectRole.ADMIN:
        admins = db.query(ProjectMember).filter(ProjectMember.project_id == project_id, ProjectMember.role == ProjectRole.ADMIN).count()
        if admins <= 1:
            raise HTTPException(status_code=400, detail="Project must have at least one admin")
    db.delete(target)
    db.commit()
    return None


@router.get("/{project_id}/tasks", response_model=dict)
def list_tasks(
    project_id: str,
    status: TaskStatus | None = Query(default=None),
    assigned_to_id: str | None = Query(default=None),
    overdue: bool | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _ = require_project_membership(project_id, user, db)
    q = db.query(Task).filter(Task.project_id == project_id)
    if status:
        q = q.filter(Task.status == status)
    if assigned_to_id:
        q = q.filter(Task.assigned_to_id == assigned_to_id)
    if overdue is True:
        now = datetime.now(timezone.utc)
        q = q.filter(Task.due_date.isnot(None), Task.due_date < now, Task.status != TaskStatus.DONE)
    tasks = q.order_by(Task.status.asc(), Task.due_date.asc().nulls_last(), Task.created_at.desc()).all()

    user_ids = {t.created_by_id for t in tasks} | {t.assigned_to_id for t in tasks if t.assigned_to_id}
    users = db.query(User).filter(User.id.in_(list(user_ids))).all() if user_ids else []
    user_by_id = {u.id: u for u in users}

    out: list[dict] = []
    for t in tasks:
        created_by = user_by_id.get(t.created_by_id)
        assigned_to = user_by_id.get(t.assigned_to_id) if t.assigned_to_id else None
        if not created_by:
            raise HTTPException(status_code=500, detail="Task creator missing")
        out.append(
            {
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "status": t.status,
                "due_date": t.due_date,
                "created_at": t.created_at,
                "updated_at": t.updated_at,
                "created_by": UserPublic(id=created_by.id, name=created_by.name, email=created_by.email),
                "assigned_to": UserPublic(id=assigned_to.id, name=assigned_to.name, email=assigned_to.email)
                if assigned_to
                else None,
            }
        )
    return {"tasks": out}


@router.post("/{project_id}/tasks", response_model=dict, status_code=201)
def create_task(payload: TaskCreateIn, project_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)

    if payload.assigned_to_id and membership.role != ProjectRole.ADMIN and payload.assigned_to_id != user.id:
        raise HTTPException(status_code=403, detail="Only admins can assign tasks to other users")

    if payload.assigned_to_id:
        assignee_membership = db.query(ProjectMember).filter(ProjectMember.project_id == project_id, ProjectMember.user_id == payload.assigned_to_id).first()
        if not assignee_membership:
            raise HTTPException(status_code=400, detail="Assignee must be a project member")

    task = Task(
        id=new_id(),
        project_id=project_id,
        title=payload.title,
        description=payload.description,
        due_date=payload.due_date,
        created_by_id=user.id,
        assigned_to_id=payload.assigned_to_id,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return {"task": {"id": task.id, "title": task.title, "status": task.status, "due_date": task.due_date}}


@router.patch("/{project_id}/tasks/{task_id}", response_model=dict)
def update_task(payload: TaskUpdateIn, project_id: str, task_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)
    task = db.get(Task, task_id)
    if not task or task.project_id != project_id:
        raise HTTPException(status_code=404, detail="Task not found")

    is_owner = task.created_by_id == user.id
    is_assignee = task.assigned_to_id == user.id

    if membership.role != ProjectRole.ADMIN and not (is_owner or is_assignee):
        raise HTTPException(status_code=403, detail="Forbidden")

    if payload.assigned_to_id is not None:
        if membership.role != ProjectRole.ADMIN and payload.assigned_to_id != user.id:
            raise HTTPException(status_code=403, detail="Only admins can reassign tasks to others")
        if payload.assigned_to_id:
            assignee_membership = db.query(ProjectMember).filter(ProjectMember.project_id == project_id, ProjectMember.user_id == payload.assigned_to_id).first()
            if not assignee_membership:
                raise HTTPException(status_code=400, detail="Assignee must be a project member")
        task.assigned_to_id = payload.assigned_to_id

    if payload.title is not None:
        task.title = payload.title
    if payload.description is not None:
        task.description = payload.description
    if payload.status is not None:
        task.status = payload.status
    if payload.due_date is not None:
        task.due_date = payload.due_date

    db.commit()
    db.refresh(task)
    return {"task": {"id": task.id, "title": task.title, "status": task.status, "due_date": task.due_date}}


@router.delete("/{project_id}/tasks/{task_id}", status_code=204)
def delete_task(project_id: str, task_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    membership = require_project_membership(project_id, user, db)
    task = db.get(Task, task_id)
    if not task or task.project_id != project_id:
        raise HTTPException(status_code=404, detail="Task not found")
    if membership.role != ProjectRole.ADMIN and task.created_by_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden")
    db.delete(task)
    db.commit()
    return None
