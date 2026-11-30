import { useEffect, useState } from "react";
import { Archive, ArrowLeft, Check, FolderKanban, RefreshCw, RotateCcw, Save, ShieldCheck } from "lucide-react";

type Project = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  project_type: string;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  settings: Record<string, unknown>;
  metadata: Record<string, unknown>;
};
type ProjectPage = { items: Project[]; total: number };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body?.detail;
    throw new Error(typeof detail === "string" ? detail : detail?.message ?? detail?.code ?? `Request failed (${response.status})`);
  }
  return body as T;
}

export function ProjectsPanel({ onOpen, onChanged }: { onOpen: (id: string) => void; onChanged: () => void }) {
  const [items, setItems] = useState<Project[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api<ProjectPage>(`/api/v1/projects?limit=200&include_archived=${includeArchived}`);
      setItems(data.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load projects");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, [includeArchived]);

  const filtered = items.filter(project => {
    const needle = query.trim().toLowerCase();
    return !needle || project.name.toLowerCase().includes(needle) || project.slug.toLowerCase().includes(needle);
  });

  async function setArchived(project: Project, archived: boolean) {
    setBusyId(project.id);
    setError("");
    setNotice("");
    try {
      await api<Project>(`/api/v1/projects/${project.id}/${archived ? "archive" : "restore"}`, { method: "POST" });
      setNotice(archived ? `“${project.name}” archived. Its data was kept.` : `“${project.name}” restored.`);
      onChanged();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project status could not be changed");
    } finally {
      setBusyId("");
    }
  }

  return <section className="workspace-panel">
    <div className="panel-header">
      <div><span className="eyebrow">PROJECT LIBRARY</span><h2>Projects</h2><p>Manage active workspaces and safely archive projects without deleting their data.</p></div>
      <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    <div className="projects-toolbar">
      <label className="search-box"><FolderKanban size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by project name or slug"/></label>
      <label className="projects-archived-toggle"><input type="checkbox" checked={includeArchived} onChange={e => setIncludeArchived(e.target.checked)}/> Include archived</label>
      <span>{filtered.length} shown</span>
    </div>
    {error && <div className="connection-banner">{error}<button onClick={() => void load()}>Retry</button></div>}
    {notice && <div className="notice"><Check size={14}/>{notice}<button onClick={() => setNotice("")}>Dismiss</button></div>}
    {loading ? <div className="empty-state">Loading project library…</div> :
      filtered.length === 0 ? <div className="empty-state"><div className="empty-icon"><FolderKanban size={22}/></div><b>{query ? "No matching projects" : "No projects yet"}</b><span>{query ? "Try a different search." : "Create a project from the New project button above."}</span></div> :
      <div className="managed-project-grid">{filtered.map(project => <article className="managed-project-card" key={project.id}>
        <div className="managed-project-heading"><div className="managed-project-icon"><FolderKanban size={18}/></div><span className={project.status === "archived" ? "project-status archived" : "project-status"}>{project.status}</span></div>
        <h3>{project.name}</h3>
        <p>{project.description || "No creative brief has been added yet."}</p>
        <div className="managed-project-meta"><span>{project.project_type}</span><span>v{project.version}</span><span>{new Date(project.updated_at).toLocaleDateString()}</span></div>
        <div className="managed-project-actions">
          <button className="primary-button" onClick={() => onOpen(project.id)}>Open project</button>
          {project.status === "archived"
            ? <button className="secondary-button" disabled={busyId === project.id} onClick={() => void setArchived(project, false)}><RotateCcw size={14}/> Restore</button>
            : <button className="secondary-button" disabled={busyId === project.id} onClick={() => void setArchived(project, true)}><Archive size={14}/> Archive</button>}
        </div>
      </article>)}</div>}
  </section>;
}

export function ProjectDetailsPanel({ projectId, onBack, onArchived }: { projectId: string; onBack: () => void; onArchived: () => void }) {
  const [project, setProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api<Project>(`/api/v1/projects/${projectId}`);
      setProject(data);
      setName(data.name);
      setDescription(data.description ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load project");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, [projectId]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !name.trim()) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await api<Project>(`/api/v1/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected_version: project.version, name: name.trim(), description: description.trim() || null })
      });
      setProject(updated);
      setName(updated.name);
      setDescription(updated.description ?? "");
      setNotice("Project details saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save project");
      if (e instanceof Error && e.message.includes("version_conflict")) void load();
    } finally {
      setSaving(false);
    }
  }

  async function archive() {
    if (!project || !window.confirm(`Archive “${project.name}”? Its projects, stories and assets will be kept.`)) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/archive`, { method: "POST" });
      onArchived();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not archive project");
    } finally {
      setSaving(false);
    }
  }

  return <section className="workspace-panel">
    <div className="panel-header">
      <div><span className="eyebrow">PROJECT WORKSPACE</span><h2>{project?.name ?? "Project details"}</h2><p>Review and update this project's identity and creative brief.</p></div>
      <button className="secondary-button" onClick={onBack}><ArrowLeft size={14}/> All projects</button>
    </div>
    {error && <div className="connection-banner">{error}<button onClick={() => void load()}>Reload</button></div>}
    {notice && <div className="notice"><Check size={14}/>{notice}</div>}
    {loading ? <div className="empty-state">Loading project details…</div> : project ? <>
      <div className="project-detail-summary">
        <div className="project-detail-icon"><FolderKanban size={24}/></div>
        <div><b>{project.slug}</b><span>{project.status} · version {project.version}</span><small>Created {new Date(project.created_at).toLocaleString()} · Updated {new Date(project.updated_at).toLocaleString()}</small></div>
      </div>
      <form className="project-detail-form" onSubmit={save}>
        <label className="field-label">Project name<input value={name} onChange={e => setName(e.target.value)} maxLength={160} required/></label>
        <label className="field-label">Creative brief<textarea rows={7} value={description} onChange={e => setDescription(e.target.value)} maxLength={10000} placeholder="Purpose, audience, human value, tone, boundaries and intended outcome…"/></label>
        <div className="project-detail-guidance"><ShieldCheck size={16}/><span>Saving uses optimistic version checks. If another operation updates this project first, reload before trying again.</span></div>
        <div className="project-detail-actions"><button className="primary-button" disabled={saving || project.status !== "active" || !name.trim()}><Save size={15}/>{saving ? "Saving…" : "Save changes"}</button>{project.status === "active" && <button type="button" className="danger-button" disabled={saving} onClick={() => void archive()}><Archive size={14}/> Archive project</button>}</div>
      </form>
    </> : <div className="empty-state">Project not found.</div>}
  </section>;
}
