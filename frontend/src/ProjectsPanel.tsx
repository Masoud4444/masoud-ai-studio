import { useEffect, useRef, useState } from "react";
import { Archive, ArrowLeft, Check, ChevronLeft, ChevronRight, FolderKanban, RefreshCw, RotateCcw, Save, ShieldCheck } from "lucide-react";

type ProjectContext = {
  objective: string;
  target_audience: string;
  format: string;
  genre: string;
  language: string;
  tone: string;
  visual_direction: string;
  constraints: string[];
  success_criteria: string[];
  reference_notes: string;
};

const EMPTY_PROJECT_CONTEXT: ProjectContext = {
  objective: "",
  target_audience: "",
  format: "",
  genre: "",
  language: "",
  tone: "",
  visual_direction: "",
  constraints: [],
  success_criteria: [],
  reference_notes: "",
};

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
  context: ProjectContext;
};
type ProjectPage = { items: Project[]; total: number; limit: number; offset: number };

const PAGE_SIZE = 12;

function parseLines(value: string): string[] {
  return value.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body?.detail;
    const validation = Array.isArray(detail)
      ? detail.map(item => `${Array.isArray(item.loc) ? item.loc.slice(-1).join(".") : "Field"}: ${item.msg}`).join("; ")
      : null;
    throw new Error(validation || (typeof detail === "string" ? detail : detail?.message ?? detail?.code ?? `Request failed (${response.status})`));
  }
  return body as T;
}

export function ProjectsPanel({ onOpen, onChanged }: { onOpen: (id: string) => void; onChanged: () => void }) {
  const [items, setItems] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestId = useRef(0);

  async function load(pageOffset = offset, searchTerm = query) {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(pageOffset),
      include_archived: String(includeArchived),
    });
    if (searchTerm.trim()) params.set("search", searchTerm.trim());
    try {
      const data = await api<ProjectPage>(`/api/v1/projects?${params.toString()}`);
      if (currentRequest !== requestId.current) return;
      const lastPageOffset = data.total === 0 ? 0 : Math.floor((data.total - 1) / PAGE_SIZE) * PAGE_SIZE;
      if (pageOffset > lastPageOffset) { setOffset(lastPageOffset); return; }
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (e) {
      if (currentRequest === requestId.current) setError(e instanceof Error ? e.message : "Could not load projects");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }
  useEffect(() => { void load(offset, query); }, [includeArchived, offset, query]);

  async function setArchived(project: Project, archived: boolean) {
    setBusyId(project.id);
    setError("");
    setNotice("");
    try {
      await api<Project>(`/api/v1/projects/${project.id}/${archived ? "archive" : "restore"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected_version: project.version }),
      });
      setNotice(archived ? `“${project.name}” archived. Its data was kept.` : `“${project.name}” restored.`);
      onChanged();
      if (archived && !includeArchived && items.length === 1 && offset > 0) setOffset(Math.max(0, offset - PAGE_SIZE));
      else await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project status could not be changed");
    } finally {
      setBusyId("");
    }
  }

  const firstVisible = total === 0 ? 0 : offset + 1;
  const lastVisible = Math.min(offset + items.length, total);

  return <section className="workspace-panel">
    <div className="panel-header">
      <div><span className="eyebrow">PROJECT LIBRARY</span><h2>Projects</h2><p>Manage active workspaces and safely archive projects without deleting their data.</p></div>
      <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    <div className="projects-toolbar">
      <label className="search-box"><FolderKanban size={15}/><input value={query} onChange={e => { setQuery(e.target.value); setOffset(0); }} placeholder="Search by name, slug or brief" maxLength={120}/></label>
      <label className="projects-archived-toggle"><input type="checkbox" checked={includeArchived} onChange={e => { setIncludeArchived(e.target.checked); setOffset(0); }}/> Include archived</label>
      <span>{total} project{total === 1 ? "" : "s"}</span>
    </div>
    {error && <div className="connection-banner">{error}<button onClick={() => void load()}>Retry</button></div>}
    {notice && <div className="notice"><Check size={14}/>{notice}<button onClick={() => setNotice("")}>Dismiss</button></div>}
    {loading ? <div className="empty-state">Loading project library…</div> :
      items.length === 0 ? <div className="empty-state"><div className="empty-icon"><FolderKanban size={22}/></div><b>{query ? "No matching projects" : "No projects yet"}</b><span>{query ? "Try a different search." : "Create a project from the New project button above."}</span></div> :
      <div className="managed-project-grid">{items.map(project => <article className="managed-project-card" key={project.id}>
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
    {total > PAGE_SIZE && <div className="project-pagination">
      <span>Showing {firstVisible}–{lastVisible} of {total}</span>
      <div>
        <button className="secondary-button" disabled={loading || offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}><ChevronLeft size={14}/> Previous</button>
        <button className="secondary-button" disabled={loading || offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>Next <ChevronRight size={14}/></button>
      </div>
    </div>}
  </section>;
}

export function ProjectDetailsPanel({ projectId, onBack, onChanged, onArchived }: { projectId: string; onBack: () => void; onChanged: () => void; onArchived: () => void }) {
  const [project, setProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [context, setContext] = useState<ProjectContext>({ ...EMPTY_PROJECT_CONTEXT });
  const [constraintsText, setConstraintsText] = useState("");
  const [successCriteriaText, setSuccessCriteriaText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api<Project>(`/api/v1/projects/${projectId}`);
      const loadedContext = { ...EMPTY_PROJECT_CONTEXT, ...(data.context ?? {}) };
      setProject(data);
      setName(data.name);
      setDescription(data.description ?? "");
      setContext(loadedContext);
      setConstraintsText((loadedContext.constraints ?? []).join("\n"));
      setSuccessCriteriaText((loadedContext.success_criteria ?? []).join("\n"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load project");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, [projectId]);

  const parsedConstraints = parseLines(constraintsText);
  const parsedSuccessCriteria = parseLines(successCriteriaText);
  const contextListsValid = [constraintsText, successCriteriaText].every(value => {
    const lines = parseLines(value);
    return lines.length <= 20 && lines.every(line => line.length <= 500);
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !name.trim() || !contextListsValid) return;
    setSaving(true);
    setError("");
    setNotice("");
    const contextPayload: ProjectContext = {
      ...context,
      constraints: parsedConstraints,
      success_criteria: parsedSuccessCriteria,
    };
    try {
      const updated = await api<Project>(`/api/v1/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_version: project.version,
          name: name.trim(),
          description: description.trim() || null,
          context: contextPayload,
        })
      });
      const savedContext = { ...EMPTY_PROJECT_CONTEXT, ...(updated.context ?? {}) };
      setProject(updated);
      setName(updated.name);
      setDescription(updated.description ?? "");
      setContext(savedContext);
      setConstraintsText(savedContext.constraints.join("\n"));
      setSuccessCriteriaText(savedContext.success_criteria.join("\n"));
      setNotice("Project identity and shared context saved.");
      onChanged();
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
      await api(`/api/v1/projects/${project.id}/archive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected_version: project.version }),
      });
      onArchived();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not archive project");
    } finally {
      setSaving(false);
    }
  }

  const updateContext = (field: keyof Omit<ProjectContext, "constraints" | "success_criteria">, value: string) => {
    setContext(current => ({ ...current, [field]: value }));
  };

  return <section className="workspace-panel">
    <div className="panel-header">
      <div><span className="eyebrow">PROJECT WORKSPACE</span><h2>{project?.name ?? "Project details"}</h2><p>Define the project's identity and the shared context that guides its workspaces.</p></div>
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
        <label className="field-label">Creative brief<textarea rows={5} value={description} onChange={e => setDescription(e.target.value)} maxLength={10000} placeholder="Purpose, audience, human value, tone, boundaries and intended outcome…"/></label>

        <div className="project-context-section">
          <div className="project-context-heading"><h3>Project context</h3><span>SHARED REFERENCE</span></div>
          <p className="project-context-intro">A structured brief for research, story, character, timeline and production decisions. It stays in this local project record and is not sent to an AI provider automatically.</p>
          <div className="project-context-grid">
            <label className="field-label">Primary objective<textarea rows={3} value={context.objective} onChange={e => updateContext("objective", e.target.value)} maxLength={2000} placeholder="What should this project achieve?"/></label>
            <label className="field-label">Target audience<textarea rows={3} value={context.target_audience} onChange={e => updateContext("target_audience", e.target.value)} maxLength={1000} placeholder="Who is this for?"/></label>
            <label className="field-label">Format<input value={context.format} onChange={e => updateContext("format", e.target.value)} maxLength={80} placeholder="Short film, series, documentary…"/></label>
            <label className="field-label">Genre<input value={context.genre} onChange={e => updateContext("genre", e.target.value)} maxLength={120} placeholder="Drama, comedy, educational…"/></label>
            <label className="field-label">Primary language<input value={context.language} onChange={e => updateContext("language", e.target.value)} maxLength={80} placeholder="Persian, English, Azerbaijani…"/></label>
            <label className="field-label">Tone<input value={context.tone} onChange={e => updateContext("tone", e.target.value)} maxLength={500} placeholder="Warm, grounded, analytical…"/></label>
            <label className="field-label">Visual direction<textarea rows={3} value={context.visual_direction} onChange={e => updateContext("visual_direction", e.target.value)} maxLength={1000} placeholder="Visual language, references and production feel…"/></label>
            <label className="field-label">Constraints — one per line<textarea rows={3} value={constraintsText} onChange={e => setConstraintsText(e.target.value)} maxLength={10000} placeholder="Rights-cleared references only&#10;Human approval before publishing"/></label>
            <label className="field-label">Success criteria — one per line<textarea rows={3} value={successCriteriaText} onChange={e => setSuccessCriteriaText(e.target.value)} maxLength={10000} placeholder="Clear audience value&#10;Consistent characters and world"/></label>
            <label className="field-label">Reference notes<textarea rows={3} value={context.reference_notes} onChange={e => updateContext("reference_notes", e.target.value)} maxLength={2000} placeholder="Links, source notes or creative references (metadata only)"/></label>
          </div>
          {!contextListsValid && <div className="connection-banner">Each list supports at most 20 lines, with no line longer than 500 characters.</div>}
        </div>

        <div className="project-detail-guidance"><ShieldCheck size={16}/><span>Saving uses optimistic version checks. Context remains local until you explicitly request AI outline or scene generation; those requests include a versioned project-context snapshot.</span></div>
        <div className="project-detail-actions"><button className="primary-button" disabled={saving || project.status !== "active" || !name.trim() || !contextListsValid}><Save size={15}/>{saving ? "Saving…" : "Save project & context"}</button>{project.status === "active" && <button type="button" className="danger-button" disabled={saving} onClick={() => void archive()}><Archive size={14}/> Archive project</button>}</div>
      </form>
    </> : <div className="empty-state">Project not found.</div>}
  </section>;
}
