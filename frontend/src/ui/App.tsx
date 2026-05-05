import React, { useEffect, useMemo, useState } from "react";
import { api, setToken, getToken, type ProjectRole, type TaskStatus } from "./api";

type View = { kind: "dashboard" } | { kind: "projects" } | { kind: "project"; projectId: string };

function statusPill(status: TaskStatus) {
  if (status === "DONE") return <span className="pill ok">DONE</span>;
  if (status === "IN_PROGRESS") return <span className="pill warn">IN_PROGRESS</span>;
  return <span className="pill">TODO</span>;
}

export function App() {
  const [token, setTokenState] = useState<string | null>(getToken());
  const [user, setUser] = useState<any>(null);
  const [view, setView] = useState<View>({ kind: "projects" });
  const [err, setErr] = useState<string | null>(null);

  const authed = !!token;

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    api
      .me()
      .then((r) => setUser(r.user))
      .catch((e) => {
        setErr(e.message);
        setToken(null);
        setTokenState(null);
      });
  }, [token]);

  function logout() {
    setToken(null);
    setTokenState(null);
    setUser(null);
    setView({ kind: "projects" });
  }

  return (
    <div className="container">
      <div className="topbar">
        <div className="brand">
          <h1>Team Task Manager</h1>
          <span>FastAPI + Postgres</span>
        </div>
        <div className="hstack">
          {authed ? (
            <>
              <span className="pill">{user?.email ?? "..."}</span>
              <button className="btn" onClick={() => setView({ kind: "dashboard" })}>
                Dashboard
              </button>
              <button className="btn" onClick={() => setView({ kind: "projects" })}>
                Projects
              </button>
              <button className="btn danger" onClick={logout}>
                Logout
              </button>
            </>
          ) : (
            <span className="muted">Login to continue</span>
          )}
        </div>
      </div>

      {err ? <div className="card" style={{ marginTop: 16 }}><div className="error">{err}</div></div> : null}

      {!authed ? (
        <AuthPanel
          onAuthed={(t, u) => {
            setToken(t);
            setTokenState(t);
            setUser(u);
            setView({ kind: "projects" });
          }}
          onError={setErr}
        />
      ) : view.kind === "dashboard" ? (
        <Dashboard onError={setErr} statusPill={statusPill} />
      ) : view.kind === "projects" ? (
        <Projects
          onOpenProject={(projectId) => setView({ kind: "project", projectId })}
          onError={setErr}
        />
      ) : (
        <ProjectDetail
          projectId={view.projectId}
          onBack={() => setView({ kind: "projects" })}
          onError={setErr}
          statusPill={statusPill}
        />
      )}
    </div>
  );
}

function AuthPanel(props: { onAuthed: (token: string, user: any) => void; onError: (e: string | null) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    props.onError(null);
    setBusy(true);
    try {
      const r = mode === "login" ? await api.login({ email, password }) : await api.signup({ name, email, password });
      props.onAuthed(r.token, r.user);
    } catch (e: any) {
      props.onError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row split">
      <div className="card">
        <h2>Welcome</h2>
        <div className="muted">Create projects, add team members, assign tasks, and track overdue work.</div>
        <div style={{ height: 12 }} />
        <div className="hstack">
          <button className={`btn ${mode === "login" ? "primary" : ""}`} onClick={() => setMode("login")}>
            Login
          </button>
          <button className={`btn ${mode === "signup" ? "primary" : ""}`} onClick={() => setMode("signup")}>
            Signup
          </button>
        </div>
      </div>
      <div className="card">
        <h2>{mode === "login" ? "Login" : "Signup"}</h2>
        <div className="stack">
          {mode === "signup" ? (
            <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          ) : null}
          <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input
            className="input"
            placeholder="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn primary" disabled={busy} onClick={submit}>
            {busy ? "Please wait..." : mode === "login" ? "Login" : "Create account"}
          </button>
          <div className="muted">Tip: signup 2 users, then add member by email inside a project.</div>
        </div>
      </div>
    </div>
  );
}

function Projects(props: { onOpenProject: (id: string) => void; onError: (e: string | null) => void }) {
  const [projects, setProjects] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    props.onError(null);
    const r = await api.listProjects();
    setProjects(r.projects);
  }

  useEffect(() => {
    refresh().catch((e) => props.onError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create() {
    props.onError(null);
    setBusy(true);
    try {
      await api.createProject({ name, description });
      setName("");
      setDescription("");
      await refresh();
    } catch (e: any) {
      props.onError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row split">
      <div className="card">
        <h2>Create project</h2>
        <div className="stack">
          <input className="input" placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} />
          <input
            className="input"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <button className="btn primary" disabled={busy || !name.trim()} onClick={create}>
            Create
          </button>
        </div>
      </div>
      <div className="card">
        <h2>Your projects</h2>
        {projects.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div>{p.name}</div>
                    <div className="muted">{p.description ?? ""}</div>
                  </td>
                  <td>
                    <span className="pill">{p.my_role}</span>
                  </td>
                  <td>
                    <button className="btn" onClick={() => props.onOpenProject(p.id)}>
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="muted">No projects yet.</div>
        )}
      </div>
    </div>
  );
}

function ProjectDetail(props: {
  projectId: string;
  onBack: () => void;
  onError: (e: string | null) => void;
  statusPill: (s: TaskStatus) => React.ReactNode;
}) {
  const [project, setProject] = useState<any>(null);
  const [myRole, setMyRole] = useState<ProjectRole>("MEMBER");
  const [members, setMembers] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<ProjectRole>("MEMBER");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskAssignee, setTaskAssignee] = useState<string>("");
  const [taskDue, setTaskDue] = useState<string>("");

  const memberOptions = useMemo(() => members.map((m) => m.user), [members]);

  async function refresh() {
    props.onError(null);
    const [p, m, t] = await Promise.all([
      api.getProject(props.projectId),
      api.listMembers(props.projectId),
      api.listTasks(props.projectId)
    ]);
    setProject(p.project);
    setMyRole(p.my_role);
    setMembers(m.members);
    setTasks(t.tasks);
  }

  useEffect(() => {
    refresh().catch((e) => props.onError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.projectId]);

  async function addMember() {
    props.onError(null);
    setBusy(true);
    try {
      await api.addMember(props.projectId, { email: memberEmail, role: memberRole });
      setMemberEmail("");
      await refresh();
    } catch (e: any) {
      props.onError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(userId: string) {
    props.onError(null);
    setBusy(true);
    try {
      await api.removeMember(props.projectId, userId);
      await refresh();
    } catch (e: any) {
      props.onError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function createTask() {
    props.onError(null);
    setBusy(true);
    try {
      await api.createTask(props.projectId, {
        title: taskTitle,
        assigned_to_id: taskAssignee || undefined,
        due_date: taskDue ? new Date(taskDue).toISOString() : undefined
      });
      setTaskTitle("");
      setTaskAssignee("");
      setTaskDue("");
      await refresh();
    } catch (e: any) {
      props.onError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(taskId: string, status: TaskStatus) {
    props.onError(null);
    setBusy(true);
    try {
      await api.updateTask(props.projectId, taskId, { status });
      await refresh();
    } catch (e: any) {
      props.onError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteTask(taskId: string) {
    props.onError(null);
    setBusy(true);
    try {
      await api.deleteTask(props.projectId, taskId);
      await refresh();
    } catch (e: any) {
      props.onError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row">
      <div className="card">
        <div className="hstack" style={{ justifyContent: "space-between" }}>
          <div className="hstack">
            <button className="btn" onClick={props.onBack}>
              ← Back
            </button>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{project?.name ?? "..."}</div>
              <div className="muted">{project?.description ?? ""}</div>
            </div>
          </div>
          <span className="pill">My role: {myRole}</span>
        </div>
      </div>

      <div className="row split">
        <div className="card">
          <h2>Team</h2>
          {myRole === "ADMIN" ? (
            <div className="stack">
              <input
                className="input"
                placeholder="Member email"
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
              />
              <select className="select" value={memberRole} onChange={(e) => setMemberRole(e.target.value as ProjectRole)}>
                <option value="MEMBER">MEMBER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <button className="btn primary" disabled={busy || !memberEmail.trim()} onClick={addMember}>
                Add member
              </button>
            </div>
          ) : (
            <div className="muted">Only admins can add/remove members.</div>
          )}
          <div style={{ height: 14 }} />
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.user.id}>
                  <td>
                    <div>{m.user.name}</div>
                    <div className="muted">{m.user.email}</div>
                  </td>
                  <td>
                    <span className="pill">{m.role}</span>
                  </td>
                  <td>
                    {myRole === "ADMIN" ? (
                      <button className="btn danger" disabled={busy} onClick={() => removeMember(m.user.id)}>
                        Remove
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>Tasks</h2>
          <div className="grid2">
            <input className="input" placeholder="Task title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
            <select className="select" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)}>
              <option value="">Unassigned</option>
              {memberOptions.map((u: any) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
            <input className="input" type="datetime-local" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
            <button className="btn primary" disabled={busy || !taskTitle.trim()} onClick={createTask}>
              Create task
            </button>
          </div>
          <div style={{ height: 14 }} />
          {tasks.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Status</th>
                  <th>Assignee</th>
                  <th>Due</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => {
                  const overdue = t.due_date && t.status !== "DONE" && new Date(t.due_date).getTime() < Date.now();
                  return (
                    <tr key={t.id}>
                      <td>
                        <div>{t.title}</div>
                        <div className="muted">{t.description ?? ""}</div>
                        {overdue ? <div className="pill danger" style={{ display: "inline-block", marginTop: 6 }}>OVERDUE</div> : null}
                      </td>
                      <td>{props.statusPill(t.status)}</td>
                      <td className="muted">{t.assigned_to?.email ?? "—"}</td>
                      <td className="muted">{t.due_date ? new Date(t.due_date).toLocaleString() : "—"}</td>
                      <td>
                        <div className="hstack">
                          <button className="btn" disabled={busy} onClick={() => updateStatus(t.id, "TODO")}>
                            TODO
                          </button>
                          <button className="btn" disabled={busy} onClick={() => updateStatus(t.id, "IN_PROGRESS")}>
                            IN_PROGRESS
                          </button>
                          <button className="btn" disabled={busy} onClick={() => updateStatus(t.id, "DONE")}>
                            DONE
                          </button>
                          <button className="btn danger" disabled={busy} onClick={() => deleteTask(t.id)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="muted">No tasks yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function Dashboard(props: { onError: (e: string | null) => void; statusPill: (s: TaskStatus) => React.ReactNode }) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api
      .dashboard()
      .then(setData)
      .catch((e) => props.onError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = data?.myTasks?.counts ?? {};

  return (
    <div className="row split">
      <div className="card">
        <h2>My tasks</h2>
        <div className="stack">
          {(["TODO", "IN_PROGRESS", "DONE"] as TaskStatus[]).map((s) => (
            <div key={s} className="hstack" style={{ justifyContent: "space-between" }}>
              <div>{props.statusPill(s)}</div>
              <div className="pill">{counts[s] ?? 0}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <h2>Overdue</h2>
        {data?.overdue?.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Project</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {data.overdue.map((t: any) => (
                <tr key={t.id}>
                  <td>
                    <div>{t.title}</div>
                    <div className="muted">{String(t.status)}</div>
                  </td>
                  <td className="muted">{t.project?.name ?? "—"}</td>
                  <td className="muted">{t.due_date ? new Date(t.due_date).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="muted">No overdue tasks.</div>
        )}
      </div>
    </div>
  );
}

