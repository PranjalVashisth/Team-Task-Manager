import os

from sqlalchemy.orm import Session

from .db import SessionLocal
from .models import Project, ProjectMember, ProjectRole, User
from .security import hash_password, new_id


def seed():
    email = os.getenv("SEED_EMAIL", "admin@example.com").lower()
    password = os.getenv("SEED_PASSWORD", "Password123!")

    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if not user:
            user = User(id=new_id(), name="Admin", email=email, password_hash=hash_password(password))
            db.add(user)
            db.commit()
            db.refresh(user)

        project = db.query(Project).filter(Project.created_by_id == user.id).first()
        if not project:
            project = Project(id=new_id(), name="Demo Project", description="Seeded demo", created_by_id=user.id)
            db.add(project)
            db.add(ProjectMember(id=new_id(), project_id=project.id, user_id=user.id, role=ProjectRole.ADMIN))
            db.commit()

        print("Seeded:", {"email": email, "password": password, "project": project.name})
    finally:
        db.close()


if __name__ == "__main__":
    seed()

