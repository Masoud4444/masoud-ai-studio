import { useEffect, useState } from "react";
import { AudioLines, Download, FileVideo, FolderOpen, RefreshCw, Trash2, Video, Volume2 } from "lucide-react";
import { ProjectContextSummary, type ProjectSummary } from "./ProjectContextSummary";

type Project = ProjectSummary & { slug: string };
type Asset = { id: string; asset_id: string; filename: string; mime_type: string; size_bytes: number; created_at: string };
type MediaFilter = "all" | "video" | "audio";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body?.detail;
    const message = typeof detail === "string" ? detail : detail?.message ?? detail?.code ?? `Request failed (${response.status})`;
    throw new Error(message);
  }
  return body as T;
}

function isMedia(asset: Asset): boolean {
  return asset.mime_type.startsWith("video/") || asset.mime_type.startsWith("audio/");
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

const previewableMedia = new Set([
  "video/mp4", "video/webm", "audio/mpeg", "audio/wav", "audio/ogg", "audio/flac"
]);

export function MediaPanel({
  projects,
  selectedProjectId,
  onProjectChange,
  onEditContext
}: {
  projects: Project[];
  selectedProjectId?: string;
  onProjectChange?: (id: string) => void;
  onEditContext?: () => void;
}) {
  const [projectId, setProjectId] = useState(selectedProjectId || projects[0]?.id || "");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [filter, setFilter] = useState<MediaFilter>("all");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (selectedProjectId && selectedProjectId !== projectId) setProjectId(selectedProjectId);
    else if (!projectId && projects.length) setProjectId(projects[0].id);
  }, [selectedProjectId, projects, projectId]);

  async function load(id = projectId) {
    if (!id) {
      setAssets([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setAssets(await api<Asset[]>(`/api/v1/projects/${id}/assets`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load project media");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(projectId); }, [projectId]);

  async function detach(asset: Asset) {
    if (!projectId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/v1/projects/${projectId}/assets/${asset.id}`, { method: "DELETE" });
      setNotice("Media detached from this project. The shared stored file was not deleted.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not detach media");
    } finally {
      setBusy(false);
    }
  }

  const mediaAssets = assets.filter(isMedia);
  const visibleAssets = filter === "all"
    ? mediaAssets
    : mediaAssets.filter(asset => asset.mime_type.startsWith(filter + "/"));

  return <section className="workspace-panel">
    <div className="panel-header">
      <div>
        <span className="eyebrow">MEDIA REVIEW & LIBRARY</span>
        <h2>Video & audio</h2>
        <p>Review project media, preview supported files and keep outputs attached to the right project.</p>
      </div>
      <button className="secondary-button" onClick={() => void load()} disabled={loading}>
        <RefreshCw size={14}/> Refresh
      </button>
    </div>
    <ProjectContextSummary project={projects.find(project => project.id === projectId)} onEdit={onEditContext}/>
    {projects.length === 0 ? <div className="empty-state">Create a project before organizing media.</div> : <>
      <div className="media-toolbar">
        <label className="field-label">Project
          <select value={projectId} onChange={event => {
            setProjectId(event.target.value);
            onProjectChange?.(event.target.value);
          }}>
            {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
        <div className="media-filter" role="group" aria-label="Filter media type">
          {(["all", "video", "audio"] as const).map(value =>
            <button key={value} type="button" className={filter === value ? "active" : ""}
              aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {value === "all" ? "All media" : value === "video" ? "Video" : "Audio"}
            </button>
          )}
        </div>
        <span className="media-count">{visibleAssets.length} of {mediaAssets.length} media files</span>
      </div>
      {error && <div className="connection-banner">{error}</div>}
      {notice && <div className="notice">{notice}</div>}
      {loading ? <div className="empty-state">Loading project media…</div> :
        visibleAssets.length === 0 ? <div className="empty-state">
          <div className="empty-icon"><FolderOpen size={22}/></div>
          <b>{mediaAssets.length === 0 ? "No video or audio files yet" : "No files in this filter"}</b>
          <span>{mediaAssets.length === 0
            ? "Upload media in Assets or create visual outputs in Storyboard. Files remain stored in the shared project asset library."
            : "Choose another media filter to see the remaining project files."}</span>
        </div> :
        <div className="media-library">
          {visibleAssets.map(asset => {
            const video = asset.mime_type.startsWith("video/");
            const previewUrl = `/api/v1/projects/${projectId}/assets/${asset.asset_id}/file?preview=true`;
            const downloadUrl = `/api/v1/projects/${projectId}/assets/${asset.asset_id}/file`;
            const canPreview = previewableMedia.has(asset.mime_type);
            return <article className="media-card" key={asset.id}>
              <div className="media-preview">
                {canPreview && video
                  ? <video controls preload="metadata" src={previewUrl} aria-label={`Preview ${asset.filename}`}/>
                  : canPreview
                    ? <div className="media-audio-preview">
                        <div><AudioLines size={26}/><span>Audio asset</span></div>
                        <audio controls preload="metadata" src={previewUrl} aria-label={`Preview ${asset.filename}`}/>
                      </div>
                    : <div className="media-unsupported">{video ? <FileVideo size={30}/> : <Volume2 size={30}/>}<span>Download to review</span></div>
                }
              </div>
              <div className="media-card-body">
                <div className="media-card-heading">
                  <b title={asset.filename}>{asset.filename}</b>
                  <span>{video ? <><Video size={12}/> VIDEO</> : <><AudioLines size={12}/> AUDIO</>}</span>
                </div>
                <small>{asset.mime_type} · {formatBytes(asset.size_bytes)} · {new Date(asset.created_at).toLocaleDateString()}</small>
                <div className="media-actions">
                  <a className="secondary-button" href={downloadUrl} download><Download size={13}/> Download</a>
                  <button className="danger-button" disabled={busy} onClick={() => void detach(asset)}><Trash2 size={13}/> Detach</button>
                </div>
              </div>
            </article>;
          })}
        </div>
      }
      <p className="media-boundary"><Volume2 size={13}/> This workspace provides media review and asset organization. Image/video generation and silent animatic rendering remain in Storyboard; audio generation, mixing, captions and full nonlinear editing are not implemented yet.</p>
    </>}
  </section>;
}
