from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user
from ..models import Project, Task, TaskStatus, User


router = APIRouter()


@router.get("", response_model=dict)
def dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    counts = {}
    for status in TaskStatus:
        counts[status] = db.query(Task).filter(Task.assigned_to_id == user.id, Task.status == status).count()

    now = datetime.now(timezone.utc)
    overdue_tasks = (
        db.query(Task, Project)
        .join(Project, Project.id == Task.project_id)
        .filter(Task.assigned_to_id == user.id, Task.due_date.isnot(None), Task.due_date < now, Task.status != TaskStatus.DONE)
        .order_by(Task.due_date.asc())
        .limit(20)
        .all()
    )

    overdue = [
        {"id": t.id, "title": t.title, "status": t.status, "due_date": t.due_date, "project": {"id": p.id, "name": p.name}}
        for (t, p) in overdue_tasks
    ]

    return {"myTasks": {"counts": counts}, "overdue": overdue}

