export type UserPublic = { id: string; name: string; email: string };
export type ProjectRole = "ADMIN" | "MEMBER";
export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";

const TOKEN_KEY = "ttm_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (!token) localStorage.removeItem(TOKEN_KEY);
  else localStorage.setItem(TOKEN_KEY, token);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  const token = getToken();
  if (token) headers.set("authorization", `Bearer ${token}`);

  const res = await fetch(path, { ...init, headers });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message = data?.detail || data?.error || `HTTP ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  signup: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: UserPublic }>("/api/auth/signup", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: UserPublic }>("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  me: () => request<{ user: UserPublic }>("/api/auth/me"),

  listProjects: () => request<{ projects: Array<{ id: string; name: string; description: string | null; my_role: ProjectRole }> }>("/api/projects"),
  createProject: (payload: { name: string; description?: string }) =>
    request<{ project: { id: string; name: string; description: string | null } }>("/api/projects", { method: "POST", body: JSON.stringify(payload) }),
  getProject: (projectId: string) => request<{ project: any; my_role: ProjectRole }>(`/api/projects/${projectId}`),
  updateProject: (projectId: string, payload: { name?: string; description?: string | null }) =>
    request<{ project: any }>(`/api/projects/${projectId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteProject: (projectId: string) => request<void>(`/api/projects/${projectId}`, { method: "DELETE" }),

  listMembers: (projectId: string) => request<{ members: Array<{ role: ProjectRole; user: UserPublic }> }>(`/api/projects/${projectId}/members`),
  addMember: (projectId: string, payload: { email: string; role: ProjectRole }) =>
    request<{ member: any }>(`/api/projects/${projectId}/members`, { method: "POST", body: JSON.stringify(payload) }),
  removeMember: (projectId: string, userId: string) =>
    request<void>(`/api/projects/${projectId}/members/${userId}`, { method: "DELETE" }),

  listTasks: (projectId: string) => request<{ tasks: any[] }>(`/api/projects/${projectId}/tasks`),
  createTask: (projectId: string, payload: any) =>
    request<{ task: any }>(`/api/projects/${projectId}/tasks`, { method: "POST", body: JSON.stringify(payload) }),
  updateTask: (projectId: string, taskId: string, payload: any) =>
    request<{ task: any }>(`/api/projects/${projectId}/tasks/${taskId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteTask: (projectId: string, taskId: string) =>
    request<void>(`/api/projects/${projectId}/tasks/${taskId}`, { method: "DELETE" }),

  dashboard: () => request<any>("/api/dashboard")
};

