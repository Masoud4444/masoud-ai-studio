export type ProjectContext = {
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

export type ProjectSummary = {
  id: string;
  name: string;
  context?: ProjectContext;
};

export function ProjectContextSummary({ project, onEdit }: { project?: ProjectSummary; onEdit?: () => void }) {
  if (!project) return null;
  const context = project.context;
  const details = [
    ["Objective", context?.objective],
    ["Audience", context?.target_audience],
    ["Format", context?.format],
    ["Genre", context?.genre],
    ["Language", context?.language],
    ["Tone", context?.tone],
    ["Visual direction", context?.visual_direction],
    ["Reference notes", context?.reference_notes],
  ].filter((item): item is [string, string] => Boolean(item[1]?.trim()));
  const constraintCount = context?.constraints?.length ?? 0;
  const successCount = context?.success_criteria?.length ?? 0;
  const hasContext = details.length > 0 || constraintCount > 0 || successCount > 0 || Boolean(context?.reference_notes?.trim());

  return <section className="project-context-summary">
    <div className="project-context-summary-head">
      <div><span className="eyebrow">SHARED PROJECT CONTEXT</span><b>{project.name}</b></div>
      {onEdit && <button type="button" className="secondary-button" onClick={onEdit}>Edit context</button>}
    </div>
    {hasContext ? <>
      <div className="project-context-summary-grid">{details.map(([label, value]) =>
        <div key={label}><small>{label}</small><span>{value}</span></div>
      )}</div>
      {(constraintCount > 0 || successCount > 0) && <div className="project-context-counts">
        {constraintCount > 0 && <span>{constraintCount} constraints</span>}
        {successCount > 0 && <span>{successCount} success criteria</span>}
      </div>}
    </> : <p>No shared context has been added yet. Add the objective, audience and constraints so each workspace starts from the same brief.</p>}
  </section>;
}
