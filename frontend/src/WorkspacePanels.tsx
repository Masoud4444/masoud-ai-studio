import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Activity, BookOpen, Check, CirclePause, CirclePlay, Cloud, Cpu, Download, FileText, FolderOpen, Link2, Plus, RefreshCw, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import { ProjectContextSummary, type ProjectSummary } from "./ProjectContextSummary";
type Project=ProjectSummary & {slug:string};
type Workflow={workflow_key:string;version:number;description:string;steps:Array<{key:string;approval_required:boolean}>};
type Run={id:string;workflow_key:string;status:string;project_id:string|null;created_at:string;steps:Array<{step_key:string;status:string;approval_required:boolean;task_id:string;error_code:string|null;execution_mode?:string;progress_stage?:string;progress_percent?:number}>};
type Agent={id:string;slug:string;name:string;purpose:string;status:string;version:number;provider_id:string|null;model_id:string|null;tools:Array<{tool_name:string;permission:string;approval_required:boolean;is_enabled:boolean}>};
type Asset={id:string;asset_id:string;filename:string;mime_type:string;size_bytes:number;created_at:string};
type CreativeAssetRecord={id:string;asset_id:string;asset_sha256:string|null;asset_mime_type:string|null;owner_type:string;owner_id:string;story_id:string|null;category:string;title:string;description:string|null;revision:number;status:string;prompt_snapshot:string|null;provenance:Record<string,unknown>;review_note:string|null;supersedes_id:string|null;version:number;created_at:string;updated_at:string};
type ResearchSearchResult={id:string;kind:"source"|"evidence"|"claim";title:string;excerpt:string;source_type?:string;claim_type?:string;status?:string;locator?:string;source_id?:string;project_id?:string;project_ids?:string[]};
type ResearchSearchResponse={query:string;totals:{sources:number;evidence:number;claims:number};sources:ResearchSearchResult[];evidence:ResearchSearchResult[];claims:ResearchSearchResult[]};
async function api<T>(path:string,init?:RequestInit):Promise<T>{const response=await fetch(path,init);const body=await response.json().catch(()=>null);if(!response.ok){const detail=body?.detail;const message=typeof detail==="string"?detail:detail?.message??detail?.code??`Request failed (${response.status})`;throw new Error(message);}return body as T;}
function PanelHeader({eyebrow,title,description,onRefresh}:{eyebrow:string;title:string;description:string;onRefresh:()=>void}){return <div className="panel-header"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div><button className="secondary-button" onClick={onRefresh}><RefreshCw size={14}/> Refresh</button></div>}
function Status({value}:{value:string}){return <span className={`status-pill status-${value.replaceAll("_","-")}`}>{value.replaceAll("_"," ")}</span>}
export function ProductionPanel({projects,selectedProjectId,onProjectChange,onEditContext}:{projects:Project[];selectedProjectId?:string;onProjectChange?:(id:string)=>void;onEditContext?:()=>void}) {
 const [workflows,setWorkflows]=useState<Workflow[]>([]),[runs,setRuns]=useState<Run[]>([]),[workflowKey,setWorkflowKey]=useState(""),[projectId,setProjectId]=useState(selectedProjectId??""),[brief,setBrief]=useState(""),[executionMode,setExecutionMode]=useState<"auto"|"local"|"cloud"|"">(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){setLoading(true);setError("");try{const [w,r]=await Promise.all([api<Workflow[]>("/api/v1/production/workflows"),api<{items:Run[]}>("/api/v1/production/runs?limit=50")]);setWorkflows(w);setRuns(r.items??[]);if(!workflowKey&&w.length)setWorkflowKey(w[0].workflow_key);}catch(e){setError(e instanceof Error?e.message:"Could not load production data");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 useEffect(()=>{if(selectedProjectId!==undefined&&selectedProjectId!==projectId)setProjectId(selectedProjectId);},[selectedProjectId]);
 async function create(e:FormEvent){e.preventDefault();if(!workflowKey||!brief.trim())return;setBusy(true);setError("");setNotice("");try{await api("/api/v1/production/runs",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({workflow_key:workflowKey,project_id:projectId||null,inputs:{brief:brief.trim()},execution_mode:executionMode||null})});setBrief("");setNotice("Production run created. Approval gates remain active.");await load();}catch(e){setError(e instanceof Error?e.message:"Could not create run");}finally{setBusy(false);}}
 async function control(id:string,action:"pause"|"resume"|"cancel"){setBusy(true);setError("");try{await api(`/api/v1/production/runs/${id}/${action}`,{method:"POST"});setNotice(`Run ${action} request completed.`);await load();}catch(e){setError(e instanceof Error?e.message:"Run action failed");}finally{setBusy(false);}}
 return <section className="workspace-panel"><PanelHeader eyebrow="PRODUCTION ORCHESTRATOR" title="Production room" description="Create and monitor preproduction workflows with explicit human approval gates." onRefresh={()=>void load()}/><ProjectContextSummary project={projects.find(p=>p.id===projectId)} onEdit={onEditContext}/><form className="create-strip" onSubmit={create}><label className="field-label">Workflow<select value={workflowKey} onChange={e=>setWorkflowKey(e.target.value)}>{workflows.map(w=><option key={w.workflow_key} value={w.workflow_key}>{w.workflow_key} · v{w.version}</option>)}</select></label><label className="field-label">Project<select value={projectId} onChange={e=>{setProjectId(e.target.value);onProjectChange?.(e.target.value);}}><option value="">No project selected</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field-label">Execution mode<select value={executionMode} onChange={e=>setExecutionMode(e.target.value as "auto"|"local"|"cloud"|"")}><option value="">Workspace default</option><option value="auto">Automatic</option><option value="local">Local</option><option value="cloud">Cloud</option></select></label><label className="field-label brief-field">Creative brief<textarea rows={2} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Describe the idea, audience, intent and desired outcome…" required/></label><button className="primary-button" disabled={busy||!brief.trim()||!workflowKey}><Plus size={15}/> Create run</button></form>{error&&<div className="connection-banner">{error}</div>}{notice&&<div className="notice"><Check size={14}/>{notice}<button onClick={()=>setNotice("")}><X size={13}/></button></div>}<div className="panel-list-heading"><b>Production runs</b><span>{runs.length} records</span></div>{loading?<div className="empty-state">Loading production runs…</div>:runs.length===0?<div className="empty-state"><div className="empty-icon"><Activity size={22}/></div><b>No production runs yet</b><span>Create a run above to start the preproduction pipeline.</span></div>:<div className="run-list">{runs.map(run=><article className="run-card" key={run.id}><div className="run-top"><div><b>{run.workflow_key}</b><small>{new Date(run.created_at).toLocaleString()}</small></div><Status value={run.status}/></div><div className="run-steps">{run.steps.map(step=><div className="run-step" key={step.task_id}><span className={`step-indicator step-${step.status}`}/><span>{step.step_key.replaceAll("_"," ")}</span><small>{step.execution_mode==="cloud"?"CLOUD":"LOCAL"}{step.progress_percent ? " · "+step.progress_percent+"%" : ""}</small>{step.approval_required&&<small>HUMAN APPROVAL</small>}<Status value={step.status}/></div>)}</div><div className="run-actions">{["running","queued","waiting_approval"].includes(run.status)&&<button className="secondary-button" disabled={busy} onClick={()=>void control(run.id,"pause")}><CirclePause size={14}/> Pause</button>}{["paused","pausing"].includes(run.status)&&<button className="secondary-button" disabled={busy} onClick={()=>void control(run.id,"resume")}><CirclePlay size={14}/> Resume</button>}{!["succeeded","failed","cancelled"].includes(run.status)&&<button className="danger-button" disabled={busy||run.steps.some(step=>step.status==="running")} onClick={()=>void control(run.id,"cancel")}>{run.steps.some(step=>step.status==="running")?"Wait for active step":"Cancel run"}</button>}</div></article>)}</div>}</section>;
}
export function AgentsPanel(){
 const [agents,setAgents]=useState<Agent[]>([]),[name,setName]=useState(""),[purpose,setPurpose]=useState(""),[prompt,setPrompt]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){setLoading(true);try{const d=await api<{items:Agent[]}>("/api/v1/agents?limit=100");setAgents(d.items??[]);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load agents");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 async function create(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const slug=name.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,100)+"-"+Math.random().toString(36).slice(2,7);await api("/api/v1/agents",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({slug,name:name.trim(),purpose:purpose.trim(),system_prompt:prompt,permissions:["ai.generate"],max_cost_per_run_usd:0.25,monthly_budget_usd:5})});setName("");setPurpose("");setPrompt("");setNotice("Draft agent created. Configure a provider and model before enabling it.");await load();}catch(e){setError(e instanceof Error?e.message:"Could not create agent");}finally{setBusy(false);}}
 async function toggle(agent:Agent){setBusy(true);try{await api(`/api/v1/agents/${agent.id}/${agent.status==="enabled"?"disable":"enable"}`,{method:"POST"});await load();}catch(e){setError(e instanceof Error?e.message:"Agent action failed");}finally{setBusy(false);}}
 return <section className="workspace-panel"><PanelHeader eyebrow="AGENT MANAGER" title="AI agents" description="Create controlled agent profiles. Runtime execution remains gated by provider setup, pricing and budgets." onRefresh={()=>void load()}/><form className="agent-create" onSubmit={create}><div className="form-title"><Sparkles size={16}/> Create an agent profile</div><div className="form-grid"><label className="field-label">Agent name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Research analyst" minLength={2} required/></label><label className="field-label">Purpose<input value={purpose} onChange={e=>setPurpose(e.target.value)} placeholder="Research and synthesize evidence" minLength={5} required/></label></div><label className="field-label">System prompt<textarea rows={3} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Define role, boundaries, expected output and source discipline…"/></label><div className="form-foot"><span><ShieldCheck size={14}/> Starts as draft · no provider call</span><button className="primary-button" disabled={busy||!name.trim()||!purpose.trim()}><Plus size={15}/> Create draft</button></div></form>{error&&<div className="connection-banner">{error}</div>}{notice&&<div className="notice"><Check size={14}/>{notice}<button onClick={()=>setNotice("")}><X size={13}/></button></div>}<div className="panel-list-heading"><b>Agent registry</b><span>{agents.length} agents</span></div>{loading?<div className="empty-state">Loading agents…</div>:agents.length===0?<div className="empty-state"><div className="empty-icon"><Sparkles size={22}/></div><b>No agents configured</b><span>Create a draft profile to begin.</span></div>:<div className="agent-grid">{agents.map(agent=><article className="agent-card" key={agent.id}><div className="agent-card-top"><div className="agent-symbol"><Sparkles size={18}/></div><Status value={agent.status}/></div><h3>{agent.name}</h3><p>{agent.purpose}</p><div className="agent-meta"><span>v{agent.version}</span><span>{agent.provider_id?"Provider configured":"No provider"}</span><span>{agent.tools.length} tool grants</span></div><button className="secondary-button" disabled={busy||(!agent.provider_id||!agent.model_id)&&agent.status!=="enabled"} onClick={()=>void toggle(agent)}>{agent.status==="enabled"?"Disable agent":"Enable agent"}</button></article>)}</div>}</section>;
}
export function AssetsPanel({projects,selectedProjectId,onProjectChange,onEditContext}:{projects:Project[];selectedProjectId?:string;onProjectChange?:(id:string)=>void;onEditContext?:()=>void}){
 const [projectId,setProjectId]=useState(selectedProjectId??projects[0]?.id??""),[assets,setAssets]=useState<Asset[]>([]),[records,setRecords]=useState<CreativeAssetRecord[]>([]),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [category,setCategory]=useState("master_sheet"),[ownerType,setOwnerType]=useState("project"),[ownerId,setOwnerId]=useState(selectedProjectId??projects[0]?.id??""),[title,setTitle]=useState(""),[description,setDescription]=useState(""),[promptSnapshot,setPromptSnapshot]=useState("");
 const [registeringAsset,setRegisteringAsset]=useState<Asset|null>(null),[historyId,setHistoryId]=useState(""),[history,setHistory]=useState<CreativeAssetRecord[]>([]);
 const [dependencySourceId,setDependencySourceId]=useState(""),[dependencyTargetId,setDependencyTargetId]=useState(""),[categoryFilter,setCategoryFilter]=useState(""),[statusFilter,setStatusFilter]=useState("");
 useEffect(()=>{if(selectedProjectId!==undefined&&selectedProjectId!==projectId)setProjectId(selectedProjectId);else if(!projectId&&projects.length)setProjectId(projects[0].id);},[selectedProjectId,projects,projectId]);
 useEffect(()=>{if(ownerType==="project")setOwnerId(projectId);},[ownerType,projectId]);
 useEffect(()=>{if(records.length){if(!dependencySourceId)setDependencySourceId(records[0].id);if(!dependencyTargetId&&records.length>1)setDependencyTargetId(records[1].id);}},[records,dependencySourceId,dependencyTargetId]);
 async function load(id=projectId,isActive:()=>boolean=()=>true){if(!id){if(isActive()){setAssets([]);setRecords([]);}return;}if(isActive())setLoading(true);try{const [files,library]=await Promise.all([api<Asset[]>(`/api/v1/projects/${id}/assets`),api<{items:CreativeAssetRecord[];total:number}>(`/api/v1/projects/${id}/creative-assets?limit=200`)]);if(isActive()){setAssets(files);setRecords(library.items??[]);setError("");}}catch(e){if(isActive())setError(e instanceof Error?e.message:"Could not load project library");}finally{if(isActive())setLoading(false);}}
 useEffect(()=>{let active=true;void load(projectId,()=>active);return()=>{active=false;};},[projectId]);
 async function upload(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget;const file=(form.elements.namedItem("asset") as HTMLInputElement).files?.[0];if(!file||!projectId)return;const data=new FormData();data.append("file",file);setBusy(true);try{await api(`/api/v1/projects/${projectId}/assets`,{method:"POST",body:data});form.reset();setNotice("File safely stored in the project library. Register it below as a versioned creative reference when appropriate.");await load();}catch(e){setError(e instanceof Error?e.message:"Upload failed");}finally{setBusy(false);}}
 async function detach(linkId:string){if(!projectId)return;setBusy(true);try{await api(`/api/v1/projects/${projectId}/assets/${linkId}`,{method:"DELETE"});await load();}catch(e){setError(e instanceof Error?e.message:"Could not detach asset");}finally{setBusy(false);}}
 function openRegister(asset:Asset){setRegisteringAsset(asset);setTitle(asset.filename.replace(/\\.[^.]+$/,""));setDescription("");setPromptSnapshot("");setCategory("master_sheet");setOwnerType("project");setOwnerId(projectId);}
 async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!registeringAsset||!projectId||!ownerId.trim())return;setBusy(true);setError("");try{await api(`/api/v1/projects/${projectId}/creative-assets`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({asset_id:registeringAsset.asset_id,owner_type:ownerType,owner_id:ownerId.trim(),category,title:title.trim(),description:description.trim()||null,prompt_snapshot:promptSnapshot.trim()||null,provenance:{source:"project_asset_library",filename:registeringAsset.filename,mime_type:registeringAsset.mime_type}})});setRegisteringAsset(null);setNotice("Creative reference registered. Its file, category, owner and revision are now tracked separately.");await load();}catch(e){setError(e instanceof Error?e.message:"Could not register creative reference");}finally{setBusy(false);}}
 async function review(record:CreativeAssetRecord,status:"in_review"|"approved"|"rejected"|"archived"){setBusy(true);setError("");try{let current=record;if(status==="approved"&&record.status==="draft"){const submitted=await api<{record:CreativeAssetRecord}>(`/api/v1/projects/${projectId}/creative-assets/${record.id}/review`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:record.version,status:"in_review"})});current=submitted.record;}await api(`/api/v1/projects/${projectId}/creative-assets/${record.id}/review`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:current.version,status})});setNotice(`Reference status changed to ${status.replaceAll("_"," ")}.`);await load();}catch(e){setError(e instanceof Error?e.message:"Review action failed");await load();}finally{setBusy(false);}}
 async function createDependency(){if(!projectId||!dependencySourceId||!dependencyTargetId||dependencySourceId===dependencyTargetId)return;setBusy(true);setError("");try{await api(`/api/v1/projects/${projectId}/creative-assets/${dependencySourceId}/dependencies`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dependent_record_id:dependencyTargetId,relationship_type:"derived_from"})});setNotice("Dependency saved. If the upstream approved reference is superseded, downstream work will be marked stale.");}catch(e){setError(e instanceof Error?e.message:"Could not save dependency");}finally{setBusy(false);}}
 async function showHistory(id:string){if(historyId===id){setHistoryId("");return;}setHistoryId(id);try{const data=await api<{items:CreativeAssetRecord[]}>(`/api/v1/projects/${projectId}/creative-assets/${id}/history`);setHistory(data.items??[]);}catch(e){setError(e instanceof Error?e.message:"Could not load revision history");}}
 return <section className="workspace-panel"><PanelHeader eyebrow="ASSET LIBRARY" title="Project files & creative references" description="Store original files once, then register durable, versioned references for character sheets, storyboards, world guides and production outputs." onRefresh={()=>void load()}/><ProjectContextSummary project={projects.find(p=>p.id===projectId)} onEdit={onEditContext}/>{projects.length===0?<div className="empty-state">Create a project before adding assets.</div>:<><div className="asset-toolbar"><label className="field-label">Project<select value={projectId} onChange={e=>{setProjectId(e.target.value);onProjectChange?.(e.target.value);}}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><form className="upload-form" onSubmit={upload}><input type="file" name="asset" required/><button className="primary-button" disabled={busy}><Upload size={14}/> Upload file</button></form></div>{error&&<div className="connection-banner">{error}</div>}{notice&&<div className="notice"><Check size={14}/>{notice}<button onClick={()=>setNotice("")}><X size={13}/></button></div>}
 <div className="creative-dependency-toolbar"><div><b>Dependency tracking</b><small>Connect an upstream reference to a downstream output. Superseding the source will flag dependent work for review.</small></div><label className="field-label">Source<select value={dependencySourceId} onChange={e=>setDependencySourceId(e.target.value)}>{records.map(x=><option key={x.id} value={x.id}>{x.title} · r{x.revision}</option>)}</select></label><label className="field-label">Depends on it<select value={dependencyTargetId} onChange={e=>setDependencyTargetId(e.target.value)}>{records.map(x=><option key={x.id} value={x.id}>{x.title} · r{x.revision}</option>)}</select></label><button className="secondary-button" disabled={busy||records.length<2||!dependencySourceId||!dependencyTargetId||dependencySourceId===dependencyTargetId} onClick={()=>void createDependency()}>Link dependency</button></div><div className="creative-library-summary"><div><b>{assets.length}</b><span>Stored files</span></div><div><b>{records.length}</b><span>Tracked references</span></div><div><b>{records.filter(x=>x.status==="approved").length}</b><span>Approved references</span></div><div><b>{records.filter(x=>x.status==="in_review").length}</b><span>Awaiting review</span></div></div>
 <div className="creative-library-filters"><div><b>Versioned creative references</b><small>Character sheets · Storyboards · World & story guides · Media</small></div><label className="field-label">Category<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="">All categories</option>{Array.from(new Set(records.map(x=>x.category))).sort().map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select></label><label className="field-label">Status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All statuses</option>{["draft","in_review","approved","stale","rejected","superseded","archived"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select></label></div>
 {loading?<div className="empty-state">Loading project library…</div>:records.length===0?<div className="empty-state"><div className="empty-icon"><FolderOpen size={22}/></div><b>No registered creative references yet</b><span>Upload a file, then register it as a character sheet, storyboard frame, Bible or another reusable production reference.</span></div>:<div className="creative-record-list">{records.filter(record=>(!categoryFilter||record.category===categoryFilter)&&(!statusFilter||record.status===statusFilter)).map(record=><article className="creative-record-card" key={record.id}><div className="creative-record-main">{record.asset_mime_type?.startsWith("image/")&&<img className="creative-record-thumbnail" src={`/api/v1/projects/${projectId}/assets/${record.asset_id}/file?preview=true`} alt={record.title}/>}<div className="creative-record-heading"><b>{record.title}</b><Status value={record.status}/></div><div className="creative-record-meta"><span>{record.category.replaceAll("_"," ")}</span><span>Revision {record.revision}</span><span>{record.owner_type} · {record.owner_id.slice(0,8)}</span><span>v{record.version}</span></div>{record.description&&<p>{record.description}</p>}{record.review_note&&<small>Review: {record.review_note}</small>}</div><div className="creative-record-actions"><a className="secondary-button" href={`/api/v1/projects/${projectId}/assets/${record.asset_id}/file`}><Download size={13}/> Original</a><button className="secondary-button" disabled={busy} onClick={()=>void showHistory(record.id)}>Revision history</button>{record.status==="stale"&&<button className="secondary-button" disabled={busy} onClick={()=>void review(record,"in_review")}>Re-review stale output</button>}{record.status==="draft"&&<><button className="secondary-button" disabled={busy} onClick={()=>void review(record,"in_review")}>Submit for review</button><button className="secondary-button" disabled={busy} onClick={()=>void review(record,"approved")}>Approve</button><button className="danger-button" disabled={busy} onClick={()=>void review(record,"rejected")}>Reject</button></>}{record.status==="in_review"&&<><button className="primary-button" disabled={busy} onClick={()=>void review(record,"approved")}>Approve</button><button className="danger-button" disabled={busy} onClick={()=>void review(record,"rejected")}>Reject</button></>}{["rejected","approved","superseded"].includes(record.status)&&<button className="secondary-button" disabled={busy} onClick={()=>void review(record,"archived")}>Archive</button>}</div>{historyId===record.id&&<div className="creative-history"><b>Revision history</b>{history.map(item=><div key={item.id}><span>r{item.revision} · {item.title}</span><Status value={item.status}/><small>{new Date(item.created_at).toLocaleString()}</small></div>)}</div>}</article>)}</div>}
 <div className="panel-list-heading"><b>Stored project files</b><span>Binary files remain content-addressed and reusable</span></div><div className="asset-list">{assets.length?assets.map(asset=><div className="asset-row" key={asset.id}><div className="asset-icon"><FolderOpen size={17}/></div><div className="asset-main"><b>{asset.filename}</b><small>{asset.mime_type} · {(asset.size_bytes/1024).toFixed(1)} KB</small></div><div className="asset-actions">{["image/png","image/jpeg","image/gif","image/webp","audio/mpeg","audio/wav","audio/ogg","audio/flac","video/mp4","video/webm"].includes(asset.mime_type)&&<a className="secondary-button" href={`/api/v1/projects/${projectId}/assets/${asset.asset_id}/file?preview=true`} target="_blank" rel="noreferrer">Preview</a>}<a className="secondary-button" href={`/api/v1/projects/${projectId}/assets/${asset.asset_id}/file`}>Download</a><button className="secondary-button" onClick={()=>openRegister(asset)}>Register reference</button><button className="danger-button" disabled={busy||records.some(r=>r.asset_id===asset.asset_id)} onClick={()=>void detach(asset.id)} title={records.some(r=>r.asset_id===asset.asset_id)?"A tracked reference uses this file; archive the reference before detaching it.":"Detach from project"}>Detach</button></div></div>):<div className="empty-state">No assets attached to this project yet.</div>}</div>
 </>}
 {registeringAsset&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setRegisteringAsset(null);}}><form className="modal creative-register-modal" onSubmit={register}><div className="modal-heading"><div><span className="eyebrow">PERSISTENT CREATIVE LIBRARY</span><h2>Register creative reference</h2><p>{registeringAsset.filename}</p></div><button type="button" className="icon-button" onClick={()=>setRegisteringAsset(null)} aria-label="Close"><X size={16}/></button></div><label className="field-label">Reference category<select value={category} onChange={e=>setCategory(e.target.value)}>{["master_sheet","expression_sheet","pose_sheet","turnaround_sheet","wardrobe_sheet","color_material_sheet","animation_guide","consistency_guide","character_bible","world_bible","story_bible","storyboard_frame","storyboard_shot","scene_reference","location_reference","prop_reference","generated_image","generated_video","voice_audio","music","final_export","cover_art","subtitle_file","other"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select></label><label className="field-label">Belongs to<select value={ownerType} onChange={e=>setOwnerType(e.target.value)}>{["project","story","character","location","prop","scene","shot"].map(x=><option key={x} value={x}>{x}</option>)}</select></label><label className="field-label">Owner ID<input value={ownerId} onChange={e=>setOwnerId(e.target.value)} disabled={ownerType==="project"} required placeholder="Paste the exact entity ID"/></label><label className="field-label">Display title<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={240}/></label><label className="field-label">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} rows={2} maxLength={8000} placeholder="What is this reference used for?"/></label><label className="field-label">Prompt / generation snapshot<textarea value={promptSnapshot} onChange={e=>setPromptSnapshot(e.target.value)} rows={3} maxLength={20000} placeholder="Optional prompt, model and settings used to create this asset"/></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setRegisteringAsset(null)}>Cancel</button><button className="primary-button" disabled={busy||!ownerId.trim()}><Check size={14}/> Save reference</button></div></form></div>}
 </section>;
}
export function ComingSoonPanel({title,description}:{title:string;description:string}){return <section className="workspace-panel"><div className="coming-soon"><div className="empty-icon"><Sparkles size={24}/></div><span className="eyebrow">STUDIO MODULE</span><h2>{title}</h2><p>{description}</p><span className="module-state">Planned module · implementation staged</span></div></section>}

type SourceAssessment={source_tier:string;author_identity:string;methodology:string;independence:string;recency:string;limitations:string;reviewer_note:string};
type ResearchSource={id:string;source_type:string;title:string;asset_id?:string|null;canonical_url:string|null;author:string|null;publisher:string|null;summary:string|null;project_ids:string[];created_at:string;assessment:SourceAssessment;assessment_version:number};
const EMPTY_SOURCE_ASSESSMENT:SourceAssessment={source_tier:"unknown",author_identity:"unknown",methodology:"unknown",independence:"unknown",recency:"unknown",limitations:"",reviewer_note:""};
type ResearchEvidence={id:string;source_id:string;evidence_type:string;excerpt:string;locator:string|null;relationship?:string;note?:string};
type ResearchClaim={id:string;project_id:string;statement:string;claim_type:string;status:string;evidence:ResearchEvidence[]};

export function ResearchPanel({projects,selectedProjectId,onProjectChange,onEditContext}:{projects:Project[];selectedProjectId?:string;onProjectChange?:(id:string)=>void;onEditContext?:()=>void}) {
 const [projectId,setProjectId]=useState(selectedProjectId??projects[0]?.id??"");
 const [availableAssets,setAvailableAssets]=useState<Asset[]>([]);
 const [selectedAssetId,setSelectedAssetId]=useState("");
 const [sources,setSources]=useState<ResearchSource[]>([]);
 const [claims,setClaims]=useState<ResearchClaim[]>([]);
 const [sourceType,setSourceType]=useState("url");
 const [title,setTitle]=useState(""),[url,setUrl]=useState(""),[author,setAuthor]=useState(""),[summary,setSummary]=useState("");
 const [claimText,setClaimText]=useState(""),[claimType,setClaimType]=useState("factual");
 const [expanded,setExpanded]=useState("");
 const [evidenceBySource,setEvidenceBySource]=useState<Record<string,ResearchEvidence[]>>({});
 const [excerpt,setExcerpt]=useState(""),[locator,setLocator]=useState(""),[evidenceType,setEvidenceType]=useState("quote");
 const [selectedClaim,setSelectedClaim]=useState(""),[relationship,setRelationship]=useState("supports");
 const [searchText,setSearchText]=useState(""),[searchResults,setSearchResults]=useState<ResearchSearchResponse|null>(null),[searchBusy,setSearchBusy]=useState(false);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");

 const [assessmentDrafts,setAssessmentDrafts]=useState<Record<string,SourceAssessment>>({});

 function assessmentFor(source:ResearchSource):SourceAssessment {
  return assessmentDrafts[source.id]??source.assessment??EMPTY_SOURCE_ASSESSMENT;
 }

 function updateAssessment<K extends keyof SourceAssessment>(source:ResearchSource,field:K,value:SourceAssessment[K]) {
  setAssessmentDrafts(previous=>({
   ...previous,
   [source.id]:{...(previous[source.id]??source.assessment??EMPTY_SOURCE_ASSESSMENT),[field]:value}
  }));
 }

 async function saveAssessment(e:FormEvent<HTMLFormElement>,source:ResearchSource) {
  e.preventDefault();
  setBusy(true);setError("");setNotice("");
  try {
   const updated=await api<ResearchSource>("/api/v1/research/sources/"+source.id+"/assessment",{
    method:"PATCH",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({expected_version:source.assessment_version,assessment:assessmentFor(source)})
   });
   setSources(previous=>previous.map(item=>item.id===updated.id?updated:item));
   setAssessmentDrafts(previous=>({...previous,[updated.id]:updated.assessment}));
   setNotice("Source assessment saved as version "+updated.assessment_version+".");
  }catch(e) {
   if(e instanceof Error&&e.message==="research_assessment_version_conflict") {
    try {
     const latest=await api<ResearchSource>("/api/v1/research/sources/"+source.id);
     setSources(previous=>previous.map(item=>item.id===latest.id?latest:item));
     setError("This assessment changed elsewhere. The latest version was loaded; your draft is preserved. Review it and save again.");
    }catch {
     setError("This assessment changed elsewhere. Your draft is preserved, but the latest version could not be loaded. Refresh before saving again.");
    }
   } else {
    setError(e instanceof Error?e.message:"Could not save source assessment");
   }
  }finally {
   setBusy(false);
  }
 }

 async function load(id=projectId,isActive:()=>boolean=()=>true){
  if(isActive()){setLoading(true);setError("");}
  try{
   const sourceQuery=id?"?limit=100&project_id="+encodeURIComponent(id):"?limit=100";
   const sourcePage=await api<{items:ResearchSource[]}>("/api/v1/research/sources"+sourceQuery);
   const claimPage=id?await api<{items:ResearchClaim[]}>("/api/v1/research/claims?project_id="+encodeURIComponent(id)+"&limit=100"):{items:[] as ResearchClaim[]};
   if(!isActive())return;
   setSources(sourcePage.items??[]);setClaims(claimPage.items??[]);
   if(selectedClaim&&!claimPage.items.some(c=>c.id===selectedClaim))setSelectedClaim("");
  }catch(e){if(isActive())setError(e instanceof Error?e.message:"Could not load Research Vault");}
  finally{if(isActive())setLoading(false);}
 }
 useEffect(()=>{if(selectedProjectId!==undefined&&selectedProjectId!==projectId)setProjectId(selectedProjectId);else if(!projectId&&projects.length)setProjectId(projects[0].id);},[selectedProjectId,projects,projectId]);
 useEffect(()=>{setSearchResults(null);setSearchText("");setEvidenceBySource({});setExpanded("");setSelectedClaim("");setAssessmentDrafts({});},[projectId]);
 useEffect(()=>{
  setSelectedAssetId("");
  if(!projectId){setAvailableAssets([]);return;}
  let active=true;
  api<Asset[]>("/api/v1/projects/"+projectId+"/assets").then(items=>{if(active)setAvailableAssets(items??[]);}).catch(()=>{if(active)setAvailableAssets([]);});
  return ()=>{active=false;};
 },[projectId]);
 useEffect(()=>{let active=true;void load(projectId,()=>active);return()=>{active=false;};},[projectId]);

 async function searchVault(e:FormEvent){
  e.preventDefault();if(searchText.trim().length<2)return;
  setSearchBusy(true);setError("");
  try{
   const params=new URLSearchParams({q:searchText.trim(),limit:"20"});
   if(projectId)params.set("project_id",projectId);
   setSearchResults(await api<ResearchSearchResponse>("/api/v1/research/search?"+params.toString()));
  }catch(e){setError(e instanceof Error?e.message:"Research search failed");}
  finally{setSearchBusy(false);}
 }
 function clearSearch(){setSearchText("");setSearchResults(null);}
 async function createSource(e:FormEvent){
  e.preventDefault();if(!title.trim())return;
  if(sourceType==="url"&&!url.trim()){setError("A URL is required for this source type.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   await api("/api/v1/research/sources",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    source_type:sourceType,title:title.trim(),canonical_url:sourceType==="url"?url.trim():null,
    author:author.trim()||null,summary:summary.trim()||null,project_id:projectId||null,
    asset_id:selectedAssetId||null
   })});
   setTitle("");setUrl("");setAuthor("");setSummary("");setNotice("Source saved with its provenance metadata.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not save source");}
  finally{setBusy(false);}
 }
 async function extractDocument(sourceId:string){
  setBusy(true);setError("");setNotice("");
  try{
   const result=await api<{evidence_created:number;already_present_or_empty:number;format:string}>("/api/v1/research/sources/"+sourceId+"/extract",{method:"POST"});
   setNotice(result.evidence_created+" evidence segments extracted from "+result.format.toUpperCase()+". "+result.already_present_or_empty+" were empty or already present.");
   const page=await api<{items:ResearchEvidence[]}>("/api/v1/research/sources/"+sourceId+"/evidence?limit=100");
   setEvidenceBySource(prev=>({...prev,[sourceId]:page.items??[]}));setExpanded(sourceId);
  }catch(e){setError(e instanceof Error?e.message:"Document extraction failed");}
  finally{setBusy(false);}
 }
 async function toggleEvidence(sourceId:string){
  if(expanded===sourceId){setExpanded("");return;}
  setExpanded(sourceId);setError("");
  try{
   const page=await api<{items:ResearchEvidence[]}>("/api/v1/research/sources/"+sourceId+"/evidence?limit=100");
   setEvidenceBySource(prev=>({...prev,[sourceId]:page.items??[]}));
  }catch(e){setError(e instanceof Error?e.message:"Could not load evidence");}
 }
 async function addEvidence(e:FormEvent,sourceId:string){
  e.preventDefault();if(!excerpt.trim())return;
  setBusy(true);setError("");
  try{
   await api("/api/v1/research/sources/"+sourceId+"/evidence",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    evidence_type:evidenceType,excerpt:excerpt.trim(),locator:locator.trim()||null
   })});
   setExcerpt("");setLocator("");
   const page=await api<{items:ResearchEvidence[]}>("/api/v1/research/sources/"+sourceId+"/evidence?limit=100");
   setEvidenceBySource(prev=>({...prev,[sourceId]:page.items??[]}));
   setNotice("Evidence recorded. Its source and locator are preserved.");
  }catch(e){setError(e instanceof Error?e.message:"Could not record evidence");}
  finally{setBusy(false);}
 }
 async function createClaim(e:FormEvent){
  e.preventDefault();if(!projectId||!claimText.trim())return;
  setBusy(true);setError("");
  try{
   await api("/api/v1/research/claims",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    project_id:projectId,statement:claimText.trim(),claim_type:claimType
   })});
   setClaimText("");setNotice("Draft claim created. Attach evidence before accepting it.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not create claim");}
  finally{setBusy(false);}
 }
 async function attachEvidence(item:ResearchEvidence){
  if(!selectedClaim)return;
  setBusy(true);setError("");
  try{
   await api("/api/v1/research/claims/"+selectedClaim+"/evidence/"+item.id,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({relationship})});
   setNotice("Evidence linked to the selected claim.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not link evidence");}
  finally{setBusy(false);}
 }
 async function reviewClaim(claim:ResearchClaim,status:"accepted"|"rejected"|"reviewed"){
  setBusy(true);setError("");
  try{
   await api("/api/v1/research/claims/"+claim.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});
   setNotice(status==="accepted"?"Claim accepted with supporting evidence.":status==="rejected"?"Claim rejected with contradicting evidence.":"Claim marked as reviewed.");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"Claim review failed");}
  finally{setBusy(false);}
 }
 return <section className="workspace-panel">
  <PanelHeader eyebrow="PROVENANCE & EVIDENCE" title="Research Vault" description="Curate sources, preserve exact evidence locations and connect claims to what supports or contradicts them." onRefresh={()=>void load()}/>
  <ProjectContextSummary project={projects.find(p=>p.id===projectId)} onEdit={onEditContext}/>
  <div className="research-toolbar">
   <label className="field-label">Project scope
    <select value={projectId} onChange={e=>{setProjectId(e.target.value);onProjectChange?.(e.target.value);}}>
     <option value="">Universal vault · all sources</option>
     {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
   </label>
   <span className="research-count"><BookOpen size={14}/>{sources.length} sources <i>·</i> {claims.length} claims</span>
  </div>
  <form className="research-search" onSubmit={searchVault}>
   <div><b>Search the knowledge vault</b><small>Search source metadata, exact excerpts, locators and project claims.</small></div>
   <input value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="Search a phrase, name, evidence or claim…" maxLength={200}/>
   <button className="primary-button" disabled={searchBusy||searchText.trim().length<2}><BookOpen size={14}/>{searchBusy?"Searching…":"Search"}</button>
   {searchResults&&<button type="button" className="secondary-button" onClick={clearSearch}>Clear</button>}
  </form>
  {searchResults&&<div className="research-search-results">
   <div className="panel-list-heading"><b>Search results for “{searchResults.query}”</b><span>{searchResults.totals.sources+searchResults.totals.evidence+searchResults.totals.claims} matches</span></div>
   {searchResults.totals.sources+searchResults.totals.evidence+searchResults.totals.claims===0?<div className="research-muted">No matching records in this scope.</div>:<>
    {[...searchResults.sources,...searchResults.evidence,...searchResults.claims].map(item=><article className="research-search-hit" key={item.kind+item.id}>
     <div><Status value={item.kind}/><b>{item.title}</b></div>
     {item.excerpt&&<p>{item.excerpt}</p>}
     <small>{item.kind==="evidence"?(item.locator||"Evidence excerpt"):item.kind==="claim"?(item.claim_type+" · "+item.status):(item.source_type||"Source record")}</small>
    </article>)}
   </>}
  </div>}
  <div className="research-layout">
   <div className="research-main">
    <form className="research-create" onSubmit={createSource}>
     <div className="form-title"><Plus size={16}/> Register a source</div>
     <div className="form-grid">
      <label className="field-label">Source type
       <select value={sourceType} onChange={e=>setSourceType(e.target.value)}>
        <option value="url">Web URL</option><option value="document">Document</option><option value="note">Research note</option><option value="transcript">Transcript</option><option value="dataset">Dataset</option><option value="other">Other</option>
       </select>
      </label>
      <label className="field-label">Title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Source title" maxLength={300} required/></label>
     </div>
     {sourceType==="url"&&<label className="field-label">Canonical URL<input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…" required/></label>}
     <div className="form-grid">
      <label className="field-label">Author / creator<input value={author} onChange={e=>setAuthor(e.target.value)} placeholder="Optional"/></label>
      <label className="field-label">Short summary<input value={summary} onChange={e=>setSummary(e.target.value)} placeholder="Optional context"/></label>
     </div>
     {projectId&&<label className="field-label">Attach a stored file · upload files first in Assets
      <select value={selectedAssetId} onChange={e=>setSelectedAssetId(e.target.value)}>
       <option value="">No file attached</option>
       {availableAssets.map(asset=><option key={asset.asset_id} value={asset.asset_id}>{asset.filename} · {asset.mime_type}</option>)}
      </select>
     </label>}
     <div className="form-foot"><span><ShieldCheck size={14}/> Metadata only · no background URL fetching</span><button className="primary-button" disabled={busy||!title.trim()}><Plus size={14}/> Save source</button></div>
    </form>
    {error&&<div className="connection-banner">{error}</div>}
    {notice&&<div className="notice"><Check size={14}/>{notice}<button onClick={()=>setNotice("")}><X size={13}/></button></div>}
    <div className="panel-list-heading"><b>Source library</b><span>{sources.length} records</span></div>
    {loading?<div className="empty-state">Loading sources…</div>:sources.length===0?<div className="empty-state"><div className="empty-icon"><BookOpen size={22}/></div><b>No sources in this view</b><span>Register a URL, document or research note to begin building the evidence base.</span></div>:
     <div className="research-source-list">{sources.map(source=><article className="research-source-card" key={source.id}>
      <div className="research-source-top"><div className="research-source-icon"><FileText size={17}/></div><div className="research-source-title"><div><b>{source.title}</b><Status value={source.source_type}/></div><small>{source.author||source.publisher||"Creator not recorded"} · {new Date(source.created_at).toLocaleDateString()}</small></div></div>
      {source.canonical_url&&<a className="research-source-url" href={source.canonical_url} target="_blank" rel="noreferrer">{source.canonical_url}</a>}
      {source.summary&&<p>{source.summary}</p>}
      <div className="research-source-actions">{source.source_type==="document"&&source.asset_id&&<button className="secondary-button" disabled={busy} onClick={()=>void extractDocument(source.id)}><FileText size={14}/> Extract text</button>}<button className="secondary-button" onClick={()=>void toggleEvidence(source.id)}><BookOpen size={14}/>{expanded===source.id?"Hide details":"Assessment & evidence"}</button><span>{source.project_ids.length} project links</span></div>
      {expanded===source.id&&<div className="research-evidence-area">
       <form className="research-assessment-form" onSubmit={e=>void saveAssessment(e,source)}>
        <div className="form-title"><ShieldCheck size={15}/> Source quality assessment · human reviewed <small>v{source.assessment_version}</small></div>
        <div className="form-grid">
         <label className="field-label">Source tier<select value={assessmentFor(source).source_tier} onChange={e=>updateAssessment(source,"source_tier",e.target.value)}><option value="unknown">Unknown</option><option value="primary">Primary</option><option value="secondary">Secondary</option><option value="tertiary">Tertiary</option></select></label>
         <label className="field-label">Author identity<select value={assessmentFor(source).author_identity} onChange={e=>updateAssessment(source,"author_identity",e.target.value)}><option value="unknown">Unknown</option><option value="verified">Verified</option><option value="named_unverified">Named · not verified</option><option value="anonymous">Anonymous</option><option value="not_applicable">Not applicable</option></select></label>
         <label className="field-label">Methodology<select value={assessmentFor(source).methodology} onChange={e=>updateAssessment(source,"methodology",e.target.value)}><option value="unknown">Unknown</option><option value="transparent">Transparent</option><option value="partial">Partially described</option><option value="not_reported">Not reported</option><option value="not_applicable">Not applicable</option></select></label>
         <label className="field-label">Independence<select value={assessmentFor(source).independence} onChange={e=>updateAssessment(source,"independence",e.target.value)}><option value="unknown">Unknown</option><option value="independent">Independent</option><option value="affiliated">Affiliated / sponsored</option></select></label>
         <label className="field-label">Recency<select value={assessmentFor(source).recency} onChange={e=>updateAssessment(source,"recency",e.target.value)}><option value="unknown">Unknown</option><option value="current">Current for this topic</option><option value="historical">Historical / dated</option></select></label>
        </div>
        <label className="field-label">Known limitations<textarea rows={2} value={assessmentFor(source).limitations} onChange={e=>updateAssessment(source,"limitations",e.target.value)} maxLength={2000} placeholder="Sampling limits, missing data, conflicts of interest, scope…"/></label>
        <label className="field-label">Reviewer note<textarea rows={2} value={assessmentFor(source).reviewer_note} onChange={e=>updateAssessment(source,"reviewer_note",e.target.value)} maxLength={2000} placeholder="Why these dimensions were selected; what needs verification…"/></label>
        <div className="form-foot"><span><ShieldCheck size={14}/> Transparent dimensions · no automatic credibility score</span><button className="primary-button" disabled={busy}><Check size={14}/> Save assessment</button></div>
       </form>
              <form className="research-evidence-form" onSubmit={e=>void addEvidence(e,source.id)}>
        <label className="field-label">Evidence type<select value={evidenceType} onChange={e=>setEvidenceType(e.target.value)}><option value="quote">Direct quote</option><option value="data">Data point</option><option value="observation">Observation</option><option value="transcript">Transcript excerpt</option><option value="other">Other</option></select></label>
        <label className="field-label">Exact excerpt<textarea rows={3} value={excerpt} onChange={e=>setExcerpt(e.target.value)} placeholder="Paste the exact passage or data point…" required/></label>
        <div className="form-foot"><label className="field-label locator-field">Locator<input value={locator} onChange={e=>setLocator(e.target.value)} placeholder="Page 4 · 00:32 · Table 2"/></label><button className="primary-button" disabled={busy||!excerpt.trim()}><Plus size={14}/> Add evidence</button></div>
       </form>
       {(evidenceBySource[source.id]??[]).map(item=><div className="research-evidence-item" key={item.id}><div><span>{item.evidence_type}</span>{item.locator&&<small>{item.locator}</small>}</div><p>{item.excerpt}</p><div className="research-evidence-link"><select value={selectedClaim} onChange={e=>setSelectedClaim(e.target.value)} disabled={!claims.length}><option value="">Select project claim…</option>{claims.map(claim=><option key={claim.id} value={claim.id}>{claim.statement.slice(0,80)}</option>)}</select><select value={relationship} onChange={e=>setRelationship(e.target.value)}><option value="supports">Supports</option><option value="contradicts">Contradicts</option><option value="contextualizes">Context</option></select><button className="secondary-button" disabled={busy||!selectedClaim} onClick={()=>void attachEvidence(item)}><Link2 size={13}/> Link</button></div></div>)}
       {(evidenceBySource[source.id]??[]).length===0&&<small className="research-muted">No evidence excerpts recorded for this source yet.</small>}
      </div>}
     </article>)}</div>}
   </div>
   <aside className="research-claims">
    <form className="research-create" onSubmit={createClaim}>
     <div className="form-title"><Check size={16}/> Capture a research claim</div>
     <label className="field-label">Claim statement<textarea rows={3} value={claimText} onChange={e=>setClaimText(e.target.value)} placeholder="State one testable or interpretable claim…" required disabled={!projectId}/></label>
     <label className="field-label">Claim type<select value={claimType} onChange={e=>setClaimType(e.target.value)}><option value="factual">Factual</option><option value="interpretive">Interpretive</option><option value="forecast">Forecast</option><option value="creative">Creative premise</option><option value="other">Other</option></select></label>
     <button className="primary-button" disabled={busy||!projectId||!claimText.trim()}><Plus size={14}/> Create draft claim</button>
     {!projectId&&<small className="research-muted">Select a project to create claims.</small>}
    </form>
    <div className="panel-list-heading"><b>Claims & review</b><span>{claims.length}</span></div>
    {claims.length===0?<div className="empty-state compact-empty">Claims are organized within a project.</div>:claims.map(claim=><article className="research-claim-card" key={claim.id}>
     <div className="research-claim-top"><Status value={claim.status}/><span>{claim.claim_type}</span></div>
     <p>{claim.statement}</p><small>{claim.evidence.length} linked evidence items</small>
     {claim.evidence.length>0&&<div className="claim-evidence-summary">{claim.evidence.map(ev=><span key={ev.id}>{ev.relationship}</span>)}</div>}
     <div className="claim-review-actions">
      {claim.status!=="accepted"&&claim.evidence.some(ev=>ev.relationship==="supports")&&<button className="secondary-button" disabled={busy} onClick={()=>void reviewClaim(claim,"accepted")}>Accept</button>}
      {claim.status!=="rejected"&&claim.evidence.some(ev=>ev.relationship==="contradicts")&&<button className="secondary-button" disabled={busy} onClick={()=>void reviewClaim(claim,"rejected")}>Reject</button>}
      {claim.status==="draft"&&claim.evidence.length>0&&<button className="secondary-button" disabled={busy} onClick={()=>void reviewClaim(claim,"reviewed")}>Mark reviewed</button>}
     </div>
    </article>)}
   </aside>
  </div>
 </section>;
}


type StoryRecord={id:string;project_id:string;title:string;format:string;genre:string|null;target_audience:string|null;premise:string|null;logline:string|null;synopsis:string|null;creative_intent:string|null;central_question:string|null;human_value:string|null;act_structure:Array<{act:string;purpose:string;turning_point:string}>;status:string;version:number;scene_count:number;scenes:StoryScene[];revisions?:Array<{id:string;version:number;change_note:string|null;created_at:string}>};
type StoryScene={id:string;position:number;title:string;slugline:string|null;summary:string|null;dramatic_purpose:string|null;location:string|null;time_of_day:string|null;beats:string[];body:string|null;version:number};
type OutlineProposal={logline:string;synopsis:string;central_question:string;human_value:string;act_structure:Array<{act:string;purpose:string;turning_point:string}>;scenes:Array<{title:string;slugline:string|null;summary:string;dramatic_purpose:string|null;beats:string[]}>};
export function StoryPanel({projects,selectedProjectId,onProjectChange,onEditContext}:{projects:Project[];selectedProjectId?:string;onProjectChange?:(id:string)=>void;onEditContext?:()=>void}){
 const [projectId,setProjectId]=useState(selectedProjectId??projects[0]?.id??""),[stories,setStories]=useState<StoryRecord[]>([]),[selected,setSelected]=useState<StoryRecord|null>(null),[title,setTitle]=useState(""),[format,setFormat]=useState("short_film"),[logline,setLogline]=useState(""),[premise,setPremise]=useState(""),[sceneTitle,setSceneTitle]=useState(""),[sceneSummary,setSceneSummary]=useState(""),[outlineModel,setOutlineModel]=useState(""),[outlineBrief,setOutlineBrief]=useState(""),[outlineTaskId,setOutlineTaskId]=useState(""),[outlineProposal,setOutlineProposal]=useState<{task_id:string;proposal:OutlineProposal}|null>(null),[sceneGenBrief,setSceneGenBrief]=useState(""),[sceneGenCount,setSceneGenCount]=useState(6),[sceneGenTaskId,setSceneGenTaskId]=useState(""),[sceneGenProposal,setSceneGenProposal]=useState<{task_id:string;proposal:{scenes:Array<{title:string;slugline:string|null;summary:string;dramatic_purpose:string;location_id:string|null;time_of_day:string|null;character_ids:string[];conflict:string;emotional_turn:string;beats:string[];continuity_notes:string}>}}|null>(null),[editing,setEditing]=useState<StoryScene|null>(null),[sceneDraft,setSceneDraft]=useState({title:"",slugline:"",summary:"",dramatic_purpose:"",location:"",time_of_day:"",beats:"",body:""}),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(id=projectId,isActive:()=>boolean=()=>true){if(!id){if(isActive()){setStories([]);setSelected(null);}return;}if(isActive())setLoading(true);try{const d=await api<{items:StoryRecord[]}>("/api/v1/stories?project_id="+id+"&limit=100");if(!isActive())return;setStories(d.items??[]);if(selected){const fresh=(d.items??[]).find(x=>x.id===selected.id);setSelected(fresh??null);}setError("");}catch(e){if(isActive())setError(e instanceof Error?e.message:"Could not load stories");}finally{if(isActive())setLoading(false);}}
 useEffect(()=>{if(selectedProjectId!==undefined&&selectedProjectId!==projectId)setProjectId(selectedProjectId);else if(!projectId&&projects.length)setProjectId(projects[0].id);},[selectedProjectId,projects,projectId]);
  useEffect(()=>{setSelected(null);setEditing(null);setOutlineTaskId("");setOutlineProposal(null);setSceneGenTaskId("");setSceneGenProposal(null);setError("");setNotice("");},[projectId]);
  useEffect(()=>{let active=true;void load(projectId,()=>active);return()=>{active=false;};},[projectId]);
 useEffect(()=>{if(!outlineTaskId)return;const timer=window.setInterval(()=>{void api<{status:string;result?:{kind:string;proposal:OutlineProposal}}>("/api/v1/tasks/"+outlineTaskId).then(task=>{if(task.status==="succeeded"&&task.result?.kind==="story_outline_proposal"&&task.result.proposal){setOutlineProposal({task_id:outlineTaskId,proposal:task.result.proposal});setOutlineTaskId("");setNotice("Outline proposal is ready for review. It has not changed the story.");}else if(["failed","cancelled","blocked"].includes(task.status)){setError("Story outline task ended with status: "+task.status);setOutlineTaskId("");}}).catch(e=>{setError(e instanceof Error?e.message:"Could not check outline task");setOutlineTaskId("");});},3000);return()=>window.clearInterval(timer);},[outlineTaskId]);
  useEffect(()=>{if(!sceneGenTaskId)return;const timer=window.setInterval(()=>{void api<{status:string;result?:{kind:string;proposal:NonNullable<typeof sceneGenProposal>["proposal"]}}>("/api/v1/tasks/"+sceneGenTaskId).then(task=>{if(task.status==="succeeded"&&task.result?.kind==="story_scenes_proposal"&&task.result.proposal){setSceneGenProposal({task_id:sceneGenTaskId,proposal:task.result.proposal});setSceneGenTaskId("");setNotice("Scene proposal is ready for review. Canonical story data is unchanged.");}else if(["failed","cancelled","blocked"].includes(task.status)){setError("Scene generation task ended with status: "+task.status);setSceneGenTaskId("");}}).catch(e=>{setError(e instanceof Error?e.message:"Could not check scene generation");setSceneGenTaskId("");});},3000);return()=>window.clearInterval(timer);},[sceneGenTaskId]);
 async function refreshSelected(id:string){const fresh=await api<StoryRecord>("/api/v1/stories/"+id);setSelected(fresh);const d=await api<{items:StoryRecord[]}>("/api/v1/stories?project_id="+projectId+"&limit=100");setStories(d.items??[]);}
 async function create(e:FormEvent){e.preventDefault();if(!projectId||!title.trim())return;setBusy(true);setError("");try{const s=await api<StoryRecord>("/api/v1/stories",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({project_id:projectId,title:title.trim(),format,logline:logline.trim()||null,premise:premise.trim()||null})});setTitle("");setLogline("");setPremise("");setOutlineProposal(null);setOutlineTaskId("");setSelected(s);setNotice("Story dossier created with its first immutable revision.");const d=await api<{items:StoryRecord[]}>("/api/v1/stories?project_id="+projectId+"&limit=100");setStories(d.items??[]);}catch(e){setError(e instanceof Error?e.message:"Story creation failed");}finally{setBusy(false);}}
 async function requestOutline(e:FormEvent){e.preventDefault();if(!selected||!outlineModel.trim()||!outlineBrief.trim())return;setBusy(true);setError("");setNotice("");try{const task=await api<{id:string}>("/api/v1/stories/"+selected.id+"/outline-tasks",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({model:outlineModel.trim(),brief:outlineBrief.trim()})});setOutlineProposal(null);setOutlineTaskId(task.id);setNotice("Outline task queued. This panel will show the proposal when generation finishes.");}catch(e){setError(e instanceof Error?e.message:"Could not queue story outline");}finally{setBusy(false);}}
 async function applyOutline(){if(!selected||!outlineProposal)return;setBusy(true);setError("");try{const fresh=await api<StoryRecord>("/api/v1/stories/"+selected.id+"/outline-tasks/"+outlineProposal.task_id+"/apply",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:selected.version})});setSelected(fresh);setOutlineProposal(null);const d=await api<{items:StoryRecord[]}>("/api/v1/stories?project_id="+projectId+"&limit=100");setStories(d.items??[]);setNotice("Reviewed outline applied. Story revision "+fresh.version+" saved; "+fresh.scene_count+" scenes now available.");}catch(e){setError(e instanceof Error?e.message:"Could not apply outline proposal");}finally{setBusy(false);}}
  async function requestSceneGeneration(e:FormEvent){e.preventDefault();if(!selected||!outlineModel.trim()||!sceneGenBrief.trim())return;setBusy(true);setError("");try{const task=await api<{id:string}>("/api/v1/stories/"+selected.id+"/scene-generation-tasks",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({model:outlineModel.trim(),brief:sceneGenBrief.trim(),scene_count:sceneGenCount})});setSceneGenProposal(null);setSceneGenTaskId(task.id);setNotice("Scene generation queued against the current story version.");}catch(e){setError(e instanceof Error?e.message:"Could not queue scene generation");}finally{setBusy(false);}}
  async function applySceneGeneration(){if(!selected||!sceneGenProposal)return;setBusy(true);setError("");try{const fresh=await api<StoryRecord>("/api/v1/stories/"+selected.id+"/scene-generation-tasks/"+sceneGenProposal.task_id+"/apply",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:selected.version})});setSelected(fresh);setSceneGenProposal(null);const d=await api<{items:StoryRecord[]}>("/api/v1/stories?project_id="+projectId+"&limit=100");setStories(d.items??[]);setNotice("Scene proposal approved. "+fresh.scene_count+" scenes saved in revision "+fresh.version+".");}catch(e){setError(e instanceof Error?e.message:"Could not apply scene proposal");}finally{setBusy(false);}}

 async function addScene(e:FormEvent){e.preventDefault();if(!selected||!sceneTitle.trim())return;setBusy(true);setError("");try{await api("/api/v1/stories/"+selected.id+"/scenes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:sceneTitle.trim(),summary:sceneSummary.trim()||null})});setSceneTitle("");setSceneSummary("");await refreshSelected(selected.id);}catch(e){setError(e instanceof Error?e.message:"Could not add scene");}finally{setBusy(false);}}
 async function removeScene(scene:StoryScene){if(!selected||!window.confirm("Delete this scene? A new story revision will be saved."))return;setBusy(true);setError("");try{const fresh=await api<StoryRecord>("/api/v1/stories/"+selected.id+"/scenes/"+scene.id,{method:"DELETE"});setSelected(fresh);setEditing(null);const d=await api<{items:StoryRecord[]}>("/api/v1/stories?project_id="+projectId+"&limit=100");setStories(d.items??[]);}catch(e){setError(e instanceof Error?e.message:"Could not remove scene");}finally{setBusy(false);}}
 async function updateStatus(status:string){if(!selected)return;setBusy(true);setError("");try{const fresh=await api<StoryRecord>("/api/v1/stories/"+selected.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:selected.version,status,change_note:"Story status changed"})});setSelected(fresh);const d=await api<{items:StoryRecord[]}>("/api/v1/stories?project_id="+projectId+"&limit=100");setStories(d.items??[]);}catch(e){setError(e instanceof Error?e.message:"Could not update story");}finally{setBusy(false);}}
 function beginEdit(scene:StoryScene){setEditing(scene);setSceneDraft({title:scene.title,slugline:scene.slugline??"",summary:scene.summary??"",dramatic_purpose:scene.dramatic_purpose??"",location:scene.location??"",time_of_day:scene.time_of_day??"",beats:scene.beats.join("\n"),body:scene.body??""});}
 async function saveScene(e:FormEvent){e.preventDefault();if(!selected||!editing)return;setBusy(true);setError("");try{await api("/api/v1/stories/"+selected.id+"/scenes/"+editing.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:editing.version,change_note:"Scene editor update",title:sceneDraft.title,slugline:sceneDraft.slugline||null,summary:sceneDraft.summary||null,dramatic_purpose:sceneDraft.dramatic_purpose||null,location:sceneDraft.location||null,time_of_day:sceneDraft.time_of_day||null,beats:sceneDraft.beats.split("\n").map(x=>x.trim()).filter(Boolean),body:sceneDraft.body||null})});setEditing(null);await refreshSelected(selected.id);setNotice("Scene saved as a new immutable story revision.");}catch(e){setError(e instanceof Error?e.message:"Could not save scene");}finally{setBusy(false);}}
 async function moveScene(scene:StoryScene,direction:-1|1){if(!selected)return;const ordered=[...selected.scenes].sort((a,b)=>a.position-b.position),index=ordered.findIndex(s=>s.id===scene.id),target=index+direction;if(target<0||target>=ordered.length)return;[ordered[index],ordered[target]]=[ordered[target],ordered[index]];setBusy(true);setError("");try{const fresh=await api<StoryRecord>("/api/v1/stories/"+selected.id+"/scenes/reorder",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_story_version:selected.version,scene_ids:ordered.map(s=>s.id)})});setSelected(fresh);setNotice("Scene order saved.");}catch(e){setError(e instanceof Error?e.message:"Could not reorder scenes");}finally{setBusy(false);}}
 return <section className="workspace-panel"><div className="panel-header"><div><span className="eyebrow">STORY DEVELOPMENT</span><h2>Story Engine</h2><p>Develop the dossier, edit complete scene scripts and shape the narrative sequence. Every change creates a recoverable immutable revision.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 <ProjectContextSummary project={projects.find(p=>p.id===projectId)} onEdit={onEditContext}/>
 {projects.length===0?<div className="empty-state">Create a project before starting a story.</div>:<><div className="asset-toolbar"><label className="field-label">Project<select value={projectId} onChange={e=>{setProjectId(e.target.value);onProjectChange?.(e.target.value);}}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><span className="research-muted">Story records: {stories.length}</span></div>
 <div className="story-layout"><div className="story-sidebar"><form className="research-create" onSubmit={create}><div className="form-title"><Sparkles size={15}/> New story dossier</div><label className="field-label">Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={240} required placeholder="Working title"/></label><label className="field-label">Format<select value={format} onChange={e=>setFormat(e.target.value)}><option value="short_film">Short film</option><option value="feature_film">Feature film</option><option value="series">Series</option><option value="documentary">Documentary</option><option value="animation">Animation</option><option value="novel">Novel</option><option value="short_story">Short story</option><option value="advertisement">Advertisement</option><option value="other">Other</option></select></label><label className="field-label">Logline<input value={logline} onChange={e=>setLogline(e.target.value)} maxLength={1000} placeholder="The story in one compelling sentence"/></label><label className="field-label">Premise<textarea rows={3} value={premise} onChange={e=>setPremise(e.target.value)} maxLength={12000} placeholder="Core dramatic idea and central conflict"/></label><button className="primary-button" disabled={busy||!title.trim()}><Plus size={14}/> Create story</button></form><div className="story-list">{loading?"Loading stories…":stories.length?stories.map(s=><button key={s.id} className={selected?.id===s.id?"story-list-item selected":"story-list-item"} onClick={()=>{setEditing(null);setOutlineProposal(null);setOutlineTaskId("");setSelected(s);void api<StoryRecord>("/api/v1/stories/"+s.id).then(setSelected).catch(e=>setError(e.message));}}><b>{s.title}</b><small>{s.format.replaceAll("_"," ")} · v{s.version} · {s.scene_count} scenes</small></button>):<div className="empty-state compact-empty">No stories in this project yet.</div>}</div></div>
 <div className="story-editor">{error&&<div className="connection-banner">{error}</div>}{notice&&<div className="notice"><Check size={14}/>{notice}<button onClick={()=>setNotice("")}><X size={13}/></button></div>}{!selected?<div className="empty-state"><div className="empty-icon"><BookOpen size={22}/></div><b>Select or create a story</b><span>Your story dossier, outline and revision history will appear here.</span></div>:<><div className="story-editor-head"><div><span className="eyebrow">STORY DOSSIER · VERSION {selected.version}</span><h3>{selected.title}</h3><p>{selected.logline||"No logline recorded yet."}</p></div><select value={selected.status} disabled={busy} onChange={e=>void updateStatus(e.target.value)}>{["development","outlined","drafting","review","locked","archived"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></div><div className="story-meta-grid"><div><small>FORMAT</small><b>{selected.format.replaceAll("_"," ")}</b></div><div><small>GENRE</small><b>{selected.genre||"Not set"}</b></div><div><small>TARGET AUDIENCE</small><b>{selected.target_audience||"Not set"}</b></div><div><small>SCENES</small><b>{selected.scene_count}</b></div></div>{selected.premise&&<div className="story-premise"><small>PREMISE</small><p>{selected.premise}</p></div>}{(selected.central_question||selected.human_value||selected.act_structure?.length>0)&&<div className="story-premise"><small>STORY INTENT & STRUCTURE</small>{selected.central_question&&<p><b>Central question:</b> {selected.central_question}</p>}{selected.human_value&&<p><b>Human value:</b> {selected.human_value}</p>}{selected.act_structure?.map((act,index)=><p key={"saved-act-"+index}><b>{act.act}:</b> {act.purpose} <span>· Turning point: {act.turning_point}</span></p>)}</div>}<ContinuityReviewPanel storyId={selected.id} scenes={selected.scenes.map(scene=>({id:scene.id,title:scene.title}))}/><StoryboardPanel storyId={selected.id} storyVersion={selected.version} projectId={selected.project_id} scenes={selected.scenes.map(scene=>({id:scene.id,title:scene.title,body:scene.body,summary:scene.summary}))}/><form className="scene-script-editor" onSubmit={requestOutline}><div className="form-title"><Sparkles size={15}/> AI-assisted outline · review-first</div><p className="project-context-ai-note">Submitting this request sends a bounded snapshot of the Project Context and Canonical Bible through the configured AI Gateway. The result remains a proposal for your review.</p><label className="field-label">Configured model identifier<input value={outlineModel} onChange={e=>setOutlineModel(e.target.value)} maxLength={160} placeholder="Enter a model enabled in AI Gateway" required/></label><label className="field-label">Creative direction<textarea rows={3} value={outlineBrief} onChange={e=>setOutlineBrief(e.target.value)} maxLength={12000} placeholder="Describe the intended arc, tone, audience, constraints and what the story should make people think or feel…" required/></label><div className="form-foot"><span><ShieldCheck size={14}/> Runs through AI Gateway · does not overwrite story data</span><button className="primary-button" disabled={busy||!outlineModel.trim()||!outlineBrief.trim()}><Sparkles size={14}/> Generate outline proposal</button></div></form>{outlineTaskId&&<div className="notice"><Activity size={14}/> Generating outline proposal… Task {outlineTaskId.slice(0,8)}</div>}{outlineProposal&&<section className="scene-script-editor"><div className="form-title"><Sparkles size={15}/> Review AI outline proposal</div><p><b>Logline</b><br/>{outlineProposal.proposal.logline}</p><p><b>Synopsis</b><br/>{outlineProposal.proposal.synopsis}</p><p><b>Central question</b><br/>{outlineProposal.proposal.central_question}</p><p><b>Human value</b><br/>{outlineProposal.proposal.human_value}</p><div className="panel-list-heading"><b>Act structure</b><span>{outlineProposal.proposal.act_structure.length} acts</span></div>{outlineProposal.proposal.act_structure.map((act,index)=><article className="story-scene" key={"act-"+index}><div className="story-scene-number">A{index+1}</div><div className="story-scene-main"><b>{act.act}</b><p>{act.purpose}</p><small>Turning point: {act.turning_point}</small></div></article>)}<div className="panel-list-heading"><b>Proposed scenes</b><span>{outlineProposal.proposal.scenes.length}</span></div>{outlineProposal.proposal.scenes.map((scene,index)=><article className="story-scene" key={index}><div className="story-scene-number">{String(index+1).padStart(2,"0")}</div><div className="story-scene-main"><b>{scene.title}</b><small>{scene.slugline||"Slugline to be developed"}</small><p>{scene.summary}</p><small>{scene.dramatic_purpose||"Dramatic purpose not specified"}</small></div></article>)}<div className="form-foot"><span><ShieldCheck size={14}/> Applying appends scenes and saves a new revision. Existing scenes are preserved.</span><button type="button" className="secondary-button" disabled={busy} onClick={()=>setOutlineProposal(null)}>Discard proposal</button><button type="button" className="primary-button" disabled={busy||!!outlineTaskId} onClick={()=>void applyOutline()}><Check size={14}/> Approve & add scenes</button></div></section>}<form className="scene-script-editor" onSubmit={requestSceneGeneration}><div className="form-title"><Sparkles size={15}/> AI scene development · canonical-aware</div><p className="project-context-ai-note">Submitting this request sends the current Project Context and Canonical Bible through the configured AI Gateway. The result remains a proposal for your review.</p><label className="field-label">Number of scenes<select value={sceneGenCount} onChange={e=>setSceneGenCount(Number(e.target.value))}>{[3,4,5,6,8,10,12,15,20,25,30].map(n=><option key={n} value={n}>{n} scenes</option>)}</select></label><label className="field-label">Scene direction<textarea rows={3} value={sceneGenBrief} onChange={e=>setSceneGenBrief(e.target.value)} maxLength={12000} placeholder="Describe the sequence, dramatic escalation, character choices and emotional progression…" required/></label><div className="form-foot"><span><ShieldCheck size={14}/> Uses the current Canonical Bible and continuity facts · review before saving</span><button className="primary-button" disabled={busy||!!sceneGenTaskId||!outlineModel.trim()||!sceneGenBrief.trim()}><Sparkles size={14}/> Generate scenes</button></div></form>{sceneGenTaskId&&<div className="notice"><Activity size={14}/> Generating scene proposal… Task {sceneGenTaskId.slice(0,8)}</div>}{sceneGenProposal&&<section className="scene-script-editor"><div className="form-title"><Sparkles size={15}/> Review generated scenes</div>{sceneGenProposal.proposal.scenes.map((scene,index)=><article className="story-scene" key={"generated-"+index}><div className="story-scene-number">{String(index+1).padStart(2,"0")}</div><div className="story-scene-main"><b>{scene.title}</b><small>{scene.slugline||"Slugline to be developed"} · {scene.time_of_day||"Time unspecified"}</small><p>{scene.summary}</p><small><b>Purpose:</b> {scene.dramatic_purpose}</small><p><b>Conflict:</b> {scene.conflict}</p><p><b>Emotional turn:</b> {scene.emotional_turn}</p><p><b>Continuity:</b> {scene.continuity_notes||"No additional note"}</p><small>{scene.beats.join(" · ")}</small></div></article>)}<div className="form-foot"><span><ShieldCheck size={14}/> Existing scenes remain unchanged. New scenes append in order.</span><button type="button" className="secondary-button" disabled={busy} onClick={()=>setSceneGenProposal(null)}>Discard proposal</button><button type="button" className="primary-button" disabled={busy||!!sceneGenTaskId} onClick={()=>void applySceneGeneration()}><Check size={14}/> Approve & save scenes</button></div></section>}<div className="panel-list-heading"><b>Scene outline & script</b><span>{selected.scenes.length} scenes · ordered</span></div><div className="story-export-actions"><a className="secondary-button" href={"/api/v1/stories/"+selected.id+"/export/fountain"} download><FileText size={14}/> Export screenplay (.fountain)</a></div><div className="story-scenes">{selected.scenes.map(scene=><article className="story-scene" key={scene.id}><div className="story-scene-number">{String(scene.position).padStart(2,"0")}</div><div className="story-scene-main"><b>{scene.title}</b><small>{scene.slugline||"Slugline not set"} · v{scene.version}</small>{scene.summary&&<p>{scene.summary}</p>}<div className="story-scene-actions"><button className="secondary-button" disabled={busy||scene.position===1} onClick={()=>void moveScene(scene,-1)}>↑ Move up</button><button className="secondary-button" disabled={busy||scene.position===selected.scenes.length} onClick={()=>void moveScene(scene,1)}>↓ Move down</button><button className="secondary-button" disabled={busy} onClick={()=>beginEdit(scene)}>Edit script</button><button className="danger-button" disabled={busy} onClick={()=>void removeScene(scene)}>Remove</button></div></div></article>)}{!selected.scenes.length&&<div className="empty-state compact-empty">No scenes yet. Add the opening scene to begin the outline.</div>}</div>{editing&&<form className="scene-script-editor" onSubmit={saveScene}><div className="form-title"><FileText size={15}/> Edit scene · v{editing.version}</div><label className="field-label">Scene title<input value={sceneDraft.title} onChange={e=>setSceneDraft({...sceneDraft,title:e.target.value})} maxLength={240} required/></label><label className="field-label">Slugline<input value={sceneDraft.slugline} onChange={e=>setSceneDraft({...sceneDraft,slugline:e.target.value})} maxLength={300} placeholder="INT. LOCATION – NIGHT"/></label><div className="scene-editor-grid"><label className="field-label">Location<input value={sceneDraft.location} onChange={e=>setSceneDraft({...sceneDraft,location:e.target.value})} maxLength={240}/></label><label className="field-label">Time of day<input value={sceneDraft.time_of_day} onChange={e=>setSceneDraft({...sceneDraft,time_of_day:e.target.value})} maxLength={80} placeholder="Night / Dawn / Present"/></label></div><label className="field-label">Scene summary<textarea rows={2} value={sceneDraft.summary} onChange={e=>setSceneDraft({...sceneDraft,summary:e.target.value})} maxLength={12000}/></label><label className="field-label">Dramatic purpose<input value={sceneDraft.dramatic_purpose} onChange={e=>setSceneDraft({...sceneDraft,dramatic_purpose:e.target.value})} maxLength={1000} placeholder="What must change because of this scene?"/></label><label className="field-label">Beats <small>One beat per line</small><textarea rows={4} value={sceneDraft.beats} onChange={e=>setSceneDraft({...sceneDraft,beats:e.target.value})} placeholder={"Inciting event\nDecision\nComplication\nTurn"}/></label><label className="field-label">Scene script<textarea className="scene-script-textarea" rows={12} value={sceneDraft.body} onChange={e=>setSceneDraft({...sceneDraft,body:e.target.value})} maxLength={50000} placeholder={"CHARACTER\nDialogue or action...\n\nCUT TO:"}/></label><div className="scene-editor-actions"><button className="primary-button" disabled={busy||!sceneDraft.title.trim()}>Save scene</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>setEditing(null)}>Discard edits</button></div></form>}<form className="story-add-scene" onSubmit={addScene}><label className="field-label">New scene title<input value={sceneTitle} onChange={e=>setSceneTitle(e.target.value)} maxLength={240} required placeholder="e.g. The signal arrives"/></label><label className="field-label">Scene summary<textarea rows={2} value={sceneSummary} onChange={e=>setSceneSummary(e.target.value)} maxLength={12000} placeholder="What changes in this scene?"/></label><button className="primary-button" disabled={busy||!sceneTitle.trim()}><Plus size={14}/> Add scene</button></form><div className="story-revisions"><b>Revision history · latest 100</b>{(selected.revisions??[]).map(r=><span key={r.id}>v{r.version} · {r.change_note||"Saved revision"} · {new Date(r.created_at).toLocaleString()}</span>)}</div></>}</div></div></> }</section>;
}


type BackupRecord={id:string;size_bytes:number;modified_at:number;verification?:{valid:boolean;file_count:number;database_integrity:string;created_at?:string}};
export 
type ContinuityIssueRecord={id:string;code:string;severity:"high"|"medium"|"low";status:string;title:string;description:string;details:Record<string,unknown>;occurrences:number;last_seen:string};
type ContinuityAnalysisResult={facts_analyzed:number;issues_detected:number;open_issues:number;issues:ContinuityIssueRecord[]};
type ContinuityFactRecord={id:string;scene_id:string;subject_type:"character"|"location"|"prop";subject_label:string;attribute:string;value:string;transition_note:string|null;active:boolean;version:number};
type ContinuityBible={characters:Array<{id:string;name:string}>;locations:Array<{id:string;name:string}>};
type ContinuityProp={id:string;name:string;status:string;current_holder_id:string|null};

function ContinuityReviewPanel({storyId,scenes}:{storyId:string;scenes:Array<{id:string;title:string}>}){
 const [issues,setIssues]=useState<ContinuityIssueRecord[]>([]);
 const [facts,setFacts]=useState<ContinuityFactRecord[]>([]);
 const [characters,setCharacters]=useState<ContinuityBible["characters"]>([]);
 const [locations,setLocations]=useState<ContinuityBible["locations"]>([]);
 const [props,setProps]=useState<ContinuityProp[]>([]);
 const [factsAnalyzed,setFactsAnalyzed]=useState<number|null>(null);
 const [lastDetected,setLastDetected]=useState<number|null>(null);
 const [sceneId,setSceneId]=useState("");
 const [subjectType,setSubjectType]=useState<"character"|"location"|"prop">("character");
 const [subjectRef,setSubjectRef]=useState("");
 const [attribute,setAttribute]=useState("");
 const [value,setValue]=useState("");
 const [transitionNote,setTransitionNote]=useState("");
 const [evidenceNote,setEvidenceNote]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){
  setLoading(true);setError("");
  try{
   const [issueResult,factResult,bible,propResult]=await Promise.all([
    api<{items:ContinuityIssueRecord[]}>(`/api/v1/stories/${storyId}/continuity/issues?status=open`),
    api<{items:ContinuityFactRecord[]}>(`/api/v1/stories/${storyId}/continuity/facts`),
    api<ContinuityBible>(`/api/v1/stories/${storyId}/bible`),
    api<{items:ContinuityProp[]}>(`/api/v1/stories/${storyId}/props`)
   ]);
   setIssues(issueResult.items??[]);setFacts(factResult.items??[]);
   setCharacters(bible.characters??[]);setLocations(bible.locations??[]);setProps(propResult.items??[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not load continuity workspace");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();setFactsAnalyzed(null);setLastDetected(null);setSceneId(scenes[0]?.id??"");setSubjectRef("");},[storyId]);
 const sceneIdsKey=scenes.map(scene=>scene.id).join("|");
 useEffect(()=>{
  if(!scenes.some(scene=>scene.id===sceneId))setSceneId(scenes[0]?.id??"");
 },[sceneIdsKey,sceneId]);
 useEffect(()=>{
  const options=subjectType==="character"?characters:subjectType==="location"?locations:props;
  if(!options.some(item=>item.id===subjectRef))setSubjectRef(options[0]?.id??"");
 },[subjectType,characters,locations,props]);
 async function createFact(e:FormEvent){
  e.preventDefault();
  if(!sceneId||!subjectRef||!attribute.trim()||!value.trim())return;
  const options=subjectType==="character"?characters:subjectType==="location"?locations:props;
  const selectedSubject=options.find(item=>item.id===subjectRef);
  if(!selectedSubject)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(`/api/v1/stories/${storyId}/continuity/facts`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    scene_id:sceneId,subject_type:subjectType,subject_ref:subjectRef,subject_label:selectedSubject.name,
    attribute:attribute.trim(),value:value.trim(),transition_note:transitionNote.trim()||null,evidence_note:evidenceNote.trim()||null
   })});
   setValue("");setTransitionNote("");setEvidenceNote("");
   setNotice("Continuity fact saved. Run validation to check for conflicts.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not save continuity fact");}
  finally{setBusy(false);}
 }
 async function analyze(){
  setBusy(true);setError("");setNotice("");
  try{const result=await api<ContinuityAnalysisResult>(`/api/v1/stories/${storyId}/continuity/analyze`,{method:"POST"});setIssues(result.issues??[]);setFactsAnalyzed(result.facts_analyzed);setLastDetected(result.issues_detected);setNotice("Continuity analysis completed. No story or Canonical Bible records were changed.");}
  catch(e){setError(e instanceof Error?e.message:"Continuity analysis failed");}
  finally{setBusy(false);}
 }
 async function review(issueId:string,status:"accepted"|"dismissed"|"resolved"){
  setBusy(true);setError("");setNotice("");
  try{await api(`/api/v1/stories/${storyId}/continuity/issues/${issueId}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});await load();setNotice("Finding review status saved.");}
  catch(e){setError(e instanceof Error?e.message:"Could not update finding");}
  finally{setBusy(false);}
 }
 const subjectOptions=subjectType==="character"?characters:subjectType==="location"?locations:props;
 return <section className="scene-script-editor">
  <div className="panel-list-heading"><b>Continuity validation</b><span>{issues.length} open findings</span></div>
  <p className="settings-note">Record scene-specific facts for characters, locations and props, then check state changes, scene links and contradictory timeline order. Analysis is deterministic and review-only.</p>
  {error&&<div className="connection-banner">{error}</div>}
  {notice&&<div className="notice"><Check size={14}/>{notice}</div>}
  <form className="scene-script-editor" onSubmit={createFact}>
   <div className="form-title"><Plus size={15}/> Record a continuity fact</div>
   <label className="field-label">Scene<select value={sceneId} onChange={e=>setSceneId(e.target.value)} required><option value="">Select scene</option>{scenes.map(scene=><option key={scene.id} value={scene.id}>{scene.title}</option>)}</select></label>
   <div className="scene-editor-grid">
    <label className="field-label">Subject type<select value={subjectType} onChange={e=>setSubjectType(e.target.value as "character"|"location"|"prop")}><option value="character">Character</option><option value="location">Location</option><option value="prop">Prop</option></select></label>
    <label className="field-label">{subjectType==="character"?"Character":subjectType==="location"?"Location":"Prop"}<select value={subjectRef} onChange={e=>setSubjectRef(e.target.value)} required><option value="">Select {subjectType}</option>{subjectOptions.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
   </div>
   <div className="scene-editor-grid">
    <label className="field-label">Attribute<input value={attribute} onChange={e=>setAttribute(e.target.value)} maxLength={100} placeholder="e.g. clothing, injury, holder, condition" required/></label>
    <label className="field-label">Observed value<input value={value} onChange={e=>setValue(e.target.value)} maxLength={4000} placeholder="State in this scene" required/></label>
   </div>
   <label className="field-label">Transition note <small>Explain how a change happened, if applicable</small><textarea rows={2} value={transitionNote} onChange={e=>setTransitionNote(e.target.value)} maxLength={4000}/></label>
   <label className="field-label">Evidence note <textarea rows={2} value={evidenceNote} onChange={e=>setEvidenceNote(e.target.value)} maxLength={4000} placeholder="Optional source, dialogue or visual evidence"/></label>
   <div className="form-foot"><span>{facts.length} recorded facts · {subjectOptions.length} available subjects</span><button className="primary-button" disabled={busy||loading||!sceneId||!subjectRef||!attribute.trim()||!value.trim()}><Plus size={14}/> Save fact</button></div>
  </form>
  <div className="panel-list-heading"><b>Recorded facts</b><span>{facts.length} facts</span></div>
  {facts.length===0?<div className="empty-state compact-empty">No continuity facts recorded yet. Add scene-specific observations above.</div>:<div className="story-scenes">{facts.map(fact=><article className="story-scene" key={fact.id}><div className="story-scene-number">{fact.active?"●":"○"}</div><div className="story-scene-main"><b>{fact.subject_label} · {fact.attribute}</b><small>{scenes.find(scene=>scene.id===fact.scene_id)?.title??"Scene"} · {fact.subject_type}</small><p>{fact.value}</p>{fact.transition_note&&<small>Transition: {fact.transition_note}</small>}</div></article>)}</div>}
  <div className="form-foot"><span><ShieldCheck size={14}/> Read-only analysis · no automatic story edits</span><button type="button" className="primary-button" disabled={busy||loading||!storyId} onClick={()=>void analyze()}><Activity size={14}/>{busy?"Checking…":"Run continuity check"}</button></div>
  {factsAnalyzed!==null&&<div className="story-meta-grid"><div><small>FACTS ANALYZED</small><b>{factsAnalyzed}</b></div><div><small>FINDINGS DETECTED</small><b>{lastDetected??0}</b></div><div><small>OPEN FINDINGS</small><b>{issues.length}</b></div></div>}
  {loading?<div className="empty-state compact-empty">Loading continuity workspace…</div>:issues.length===0?<div className="empty-state compact-empty">{lastDetected===0?"No continuity issues were detected in the recorded facts or timeline.":"No open findings. Record facts and run a check to validate the current story."}</div>:<div className="story-scenes">{issues.map(issue=><article className="story-scene" key={issue.id}><div className="story-scene-number">{issue.severity==="high"?"!":issue.severity==="medium"?"~":"i"}</div><div className="story-scene-main"><div className="execution-job-head"><b>{issue.title}</b><span className={"task-status "+(issue.severity==="high"?"task-failed":issue.severity==="medium"?"task-blocked":"task-queued")}>{issue.severity}</span></div><p>{issue.description}</p><small>{issue.code.replaceAll("_"," ")} · Seen {issue.occurrences} time(s)</small><details><summary>Evidence & affected records</summary><pre>{JSON.stringify(issue.details,null,2)}</pre></details><div className="story-scene-actions"><button type="button" className="secondary-button" disabled={busy} onClick={()=>void review(issue.id,"accepted")}>Accept finding</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>void review(issue.id,"dismissed")}>Dismiss</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>void review(issue.id,"resolved")}>Mark resolved</button></div></div></article>)}</div>}
 </section>;
}

export function BackupPanel(){
 const [items,setItems]=useState<BackupRecord[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){setLoading(true);setError("");try{setItems(await api<BackupRecord[]>("/api/v1/backups"));}catch(e){setError(e instanceof Error?e.message:"Could not load backups");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 async function create(){setBusy(true);setError("");setNotice("");try{const result=await api<{id:string;size_bytes:number;file_count:number}>("/api/v1/backups",{method:"POST"});setNotice("Backup created: "+result.id+" · "+result.file_count+" files · "+formatBytes(result.size_bytes));await load();}catch(e){setError(e instanceof Error?e.message:"Backup creation failed");}finally{setBusy(false);}}
 async function verify(id:string){setBusy(true);setError("");setNotice("");try{const result=await api<{valid:boolean;file_count:number;database_integrity:string}>("/api/v1/backups/"+encodeURIComponent(id)+"/verify",{method:"POST"});setItems(old=>old.map(item=>item.id===id?{...item,verification:result}:item));setNotice(result.valid?"Integrity verified · "+result.file_count+" files · SQLite "+result.database_integrity:"Backup verification failed");}catch(e){setError(e instanceof Error?e.message:"Verification failed");}finally{setBusy(false);}}
 function formatBytes(value:number){if(value<1024)return value+" B";if(value<1024*1024)return (value/1024).toFixed(1)+" KB";return (value/1024/1024).toFixed(2)+" MB";}
 return <section className="workspace-panel"><div className="panel-header"><div><span className="eyebrow">LOCAL DATA PROTECTION</span><h2>Backup & restore</h2><p>Create verified snapshots of your studio database and asset library.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={busy}><RefreshCw size={14}/> Refresh</button></div>
 <div className="backup-hero"><div className="backup-hero-icon"><ShieldCheck size={23}/></div><div><b>Protect your creative workspace</b><p>Each archive contains a consistent SQLite snapshot, stored assets and a SHA-256 manifest. Backups stay on this computer.</p></div><button className="primary-button" onClick={()=>void create()} disabled={busy}><Plus size={15}/>{busy?"Working…":"Create backup"}</button></div>
 {error&&<div className="connection-banner">{error}</div>}{notice&&<div className="notice"><Check size={14}/>{notice}<button onClick={()=>setNotice("")}><X size={13}/></button></div>}
 <div className="panel-list-heading"><b>Available backups</b><span>{items.length} archives</span></div>
 {loading?<div className="empty-state">Loading backups…</div>:items.length===0?<div className="empty-state"><div className="empty-icon"><ShieldCheck size={22}/></div><b>No backups yet</b><span>Create your first local backup. It will be stored in the studio data folder.</span></div>:<div className="backup-list">{items.map(item=><article className="backup-item" key={item.id}><div className="backup-file-icon"><FileText size={18}/></div><div className="backup-main"><b>{item.id}</b><small>{new Date(item.modified_at*1000).toLocaleString()} · {formatBytes(item.size_bytes)}</small>{item.verification&&<span className="backup-verified"><Check size={12}/> Verified · {item.verification.file_count} files · SQLite {item.verification.database_integrity}</span>}</div><button className="secondary-button" disabled={busy} onClick={()=>void verify(item.id)}><ShieldCheck size={14}/> Verify</button></article>)}</div>}
 <div className="backup-guidance"><div><b>Restore is an offline operation</b><p>To restore, exit the studio completely, then run <code>restore-backup-windows.bat</code> from the installed application folder and provide the backup ZIP path. The tool checks the archive and keeps the previous database and storage as rollback copies.</p></div><div><b>Credential key protection</b><p>The Windows DPAPI key is deliberately excluded. Encrypted provider credentials can only be recovered with the original key under the same Windows account; otherwise, re-enter them after restoring.</p></div></div>
 </section>;
}


type SystemSettings={app_data_root:string;database_path:string|null;database_bytes:number;storage_path:string;storage:{bytes:number;files:number};backup_path:string;backup_count:number;disk:{total_bytes:number|null;used_bytes:number|null;free_bytes:number|null};max_upload_bytes:number;desktop_mode:boolean;credential_key_present:boolean;network_policy:string};
type RuntimeSettings={backend:{status:string;version:string};database:{status:string};worker:{enabled:boolean;status:string;worker_id:string;registered_handlers:string[]};execution_note:string};
type StudioPreferences = {backup_retention_count:number;execution_mode:"auto"|"local"|"cloud";local_max_estimated_seconds:number;local_max_payload_bytes:number};
type TaskArtifact = {id:string;asset_id:string;filename:string;mime_type:string;size_bytes:number;previewable:boolean;created_at:string};
type ExecutionTask = {id:string;project_id:string|null;task_type:string;status:string;execution_mode:string;progress_stage:string;progress_percent:number;remote_job_id:string|null;estimated_cost_usd:number|null;actual_cost_usd:number|null;error_code:string|null;error_message:string|null;created_at:string;finished_at:string|null};
export function ExecutionPanel(){
 const [tasks,setTasks]=useState<ExecutionTask[]>([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState("");
 const [artifacts,setArtifacts]=useState<Record<string,TaskArtifact[]>>({});
 const [artifactBusy,setArtifactBusy]=useState<Record<string,boolean>>({});
 const [artifactErrors,setArtifactErrors]=useState<Record<string,string>>({});
 async function loadArtifacts(taskId:string){setArtifactBusy(v=>({...v,[taskId]:true}));try{const rows=await api<TaskArtifact[]>(`/api/v1/tasks/${taskId}/artifacts`);setArtifacts(v=>({...v,[taskId]:rows}));setArtifactErrors(v=>({...v,[taskId]:""}));}catch(e){setArtifactErrors(v=>({...v,[taskId]:e instanceof Error?e.message:"Could not load artifacts"}));}finally{setArtifactBusy(v=>({...v,[taskId]:false}));}}
 async function uploadArtifact(taskId:string,file:File){setArtifactBusy(v=>({...v,[taskId]:true}));setArtifactErrors(v=>({...v,[taskId]:""}));try{const body=new FormData();body.append("file",file);await api(`/api/v1/tasks/${taskId}/artifacts`,{method:"POST",body});await loadArtifacts(taskId);}catch(e){setArtifactErrors(v=>({...v,[taskId]:e instanceof Error?e.message:"Artifact upload failed"}));}finally{setArtifactBusy(v=>({...v,[taskId]:false}));}}
 async function load(silent=false){if(!silent)setLoading(true);try{const page=await api<{items:ExecutionTask[]}>("/api/v1/tasks?limit=100");setTasks(page.items??[]);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not refresh job status");}finally{setLoading(false);}}
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(true),5000);return()=>window.clearInterval(timer);},[]);
 const formatBytes=(value:number)=>value<1024?value+" B":value<1024*1024?(value/1024).toFixed(1)+" KB":(value/1024/1024).toFixed(2)+" MB";
 const money=(value:number|null)=>value==null?"Not reported":"$"+value.toFixed(4);
 const stage=(value:string)=>({queued:"In queue",submitting:"Submitting to cloud",processing:"Processing on server",ready:"Ready for download"} as Record<string,string>)[value]??value;
 return <section className="workspace-panel"><div className="panel-header"><div><span className="eyebrow">JOB QUEUE · PERSISTENT</span><h2>Execution center</h2><p>Jobs remain in the local database when the app closes. Status refreshes automatically while this screen is open.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>
 {error&&<div className="connection-banner"><Activity size={16}/><span>{error} · Last known job states are retained on screen.</span></div>}
 {loading?<div className="empty-state">Loading saved jobs…</div>:tasks.length===0?<div className="empty-state"><div className="empty-icon"><Cpu size={22}/></div><b>No jobs yet</b><span>Submitted background jobs will appear here.</span></div>:<div className="execution-job-list">{tasks.map(task=><article className="execution-job" key={task.id}><div className="execution-job-head"><div><b>{task.task_type}</b><small>{task.id}</small></div><span className={"task-status task-"+task.status}>{task.status}</span></div><div className="execution-job-meta"><span>{task.execution_mode==="cloud"?<Cloud size={13}/>:<Cpu size={13}/>} {task.execution_mode==="cloud"?"Cloud":"Local"}</span><span>{stage(task.progress_stage)}</span><span>{new Date(task.created_at).toLocaleString()}</span></div><div className="execution-progress"><i style={{width:Math.max(0,Math.min(100,task.progress_percent||0))+"%"}}/></div><div className="execution-job-meta"><span>{task.progress_percent||0}%</span><span>Estimate: {money(task.estimated_cost_usd)}</span><span>Actual: {money(task.actual_cost_usd)}</span></div>{task.remote_job_id&&<small>Remote Job ID: <code>{task.remote_job_id}</code></small>}{task.error_message&&<p className="settings-note">{task.error_code??"Task error"} · {task.error_message}</p>}{task.status==="succeeded"&&<div className="execution-result-ready"><p className="settings-note">Result is saved with this job and can be retrieved after reopening the app.</p><button className="secondary-button" onClick={()=>{window.location.href=`/api/v1/tasks/${task.id}/result`;}}><Download size={14}/> Download result JSON</button><div className="task-artifact-tools"><div><b>Generated files & media</b><small>Attach finished outputs to this project task. Files remain in the local asset library.</small></div>{task.project_id?<label className="secondary-button"><Upload size={14}/> Add artifact<input type="file" hidden disabled={!!artifactBusy[task.id]} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadArtifact(task.id,file);e.currentTarget.value="";}}/></label>:<small>Assign this job to a project to attach files.</small>}<button className="secondary-button" disabled={!!artifactBusy[task.id]} onClick={()=>void loadArtifacts(task.id)}>{artifactBusy[task.id]?"Loading…":"Show artifacts"}</button></div>{artifactErrors[task.id]&&<p className="settings-note">{artifactErrors[task.id]}</p>}{(artifacts[task.id]??[]).map(item=><div className="execution-job-meta" key={item.id}><span><FileText size={13}/> {item.filename}</span><span>{item.mime_type} · {formatBytes(item.size_bytes)}</span><span><a href={`/api/v1/tasks/${task.id}/artifacts/${item.id}?preview=true`} target="_blank" rel="noreferrer">Preview</a> · <a href={`/api/v1/tasks/${task.id}/artifacts/${item.id}`}>Download</a></span></div>)}</div>}</article>)}</div>}</section>;
}
export function SettingsPanel(){
 const [preferences,setPreferences]=useState<StudioPreferences>({backup_retention_count:20,execution_mode:"auto",local_max_estimated_seconds:8,local_max_payload_bytes:2097152});
 const [savingPreferences,setSavingPreferences]=useState(false);
 const [preferenceNotice,setPreferenceNotice]=useState("");
 async function loadPreferences(){try{setPreferences(await api<StudioPreferences>("/api/v1/settings/preferences"));}catch(e){setPreferenceNotice(e instanceof Error?e.message:"Could not load preferences");}}
 async function savePreferences(){setSavingPreferences(true);setPreferenceNotice("");try{const saved=await api<StudioPreferences>("/api/v1/settings/preferences",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(preferences)});setPreferences(saved);setPreferenceNotice("Studio execution and backup preferences saved.");}catch(e){setPreferenceNotice(e instanceof Error?e.message:"Could not save preferences");}finally{setSavingPreferences(false);}}

 const [system,setSystem]=useState<SystemSettings|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [runtime,setRuntime]=useState<RuntimeSettings|null>(null);
 const [execution,setExecution]=useState<{cloud_executor_configured:boolean;worker_enabled:boolean;remote_protocol:string;status_persistence:string}|null>(null);
 async function load(){setLoading(true);setError("");try{const [settings,diagnostics,executionInfo]=await Promise.all([api<SystemSettings>("/api/v1/settings/system"),api<RuntimeSettings>("/api/v1/settings/runtime"),api<{cloud_executor_configured:boolean;worker_enabled:boolean;remote_protocol:string;status_persistence:string}>("/api/v1/settings/execution")]);setSystem(settings);setRuntime(diagnostics);setExecution(executionInfo);}catch(e){setError(e instanceof Error?e.message:"Could not load local settings");}finally{setLoading(false);}}
 useEffect(()=>{void load();void loadPreferences();},[]);
 const bytes=(value:number|null|undefined)=>{if(value==null)return "Unavailable";if(value<1024)return value+" B";if(value<1024*1024)return (value/1024).toFixed(1)+" KB";if(value<1024*1024*1024)return (value/1024/1024).toFixed(2)+" MB";return (value/1024/1024/1024).toFixed(2)+" GB";};
 const percent=system?.disk.total_bytes?Math.min(100,Math.max(0,(system.disk.used_bytes??0)/system.disk.total_bytes*100)):0;
 return <div className="settings-stack">
 <section className="workspace-panel"><div className="panel-header"><div><span className="eyebrow">STUDIO CONFIGURATION</span><h2>Local system settings</h2><p>Inspect the active data locations, disk capacity and local security posture.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>
 {error&&<div className="connection-banner">{error}</div>}
 {loading?<div className="empty-state">Reading local system configuration…</div>:system&&<>
 <div className="settings-block"><div className="settings-block-heading"><b>Service status</b><span>Live local diagnostics</span></div><div className="settings-security"><div><ShieldCheck size={16}/><span>Backend: {runtime?.backend.status??"Unknown"} · v{runtime?.backend.version??"—"}</span></div><div><Activity size={16}/><span>Database: {runtime?.database.status??"Unknown"}</span></div><div><Activity size={16}/><span>Worker: {runtime?.worker.status??"Unknown"} · {runtime?.worker.worker_id??"—"}</span></div><div><BookOpen size={16}/><span>Registered handlers: {runtime?.worker.registered_handlers.join(", ")||"None"}</span></div></div><p className="settings-note">{runtime?.execution_note??"Runtime status unavailable."}</p></div><div className="settings-metrics">
 <article className="settings-stat"><span>STORAGE USED</span><b>{bytes(system.storage.bytes)}</b><small>{system.storage.files.toLocaleString()} stored files</small></article>
 <article className="settings-stat"><span>DATABASE</span><b>{bytes(system.database_bytes)}</b><small>SQLite database and active journal files</small></article>
 <article className="settings-stat"><span>FREE DISK SPACE</span><b>{bytes(system.disk.free_bytes)}</b><small>On the application data volume</small></article>
 <article className="settings-stat"><span>BACKUP ARCHIVES</span><b>{system.backup_count}</b><small>Local backup files</small></article>
 </div>
 <div className="settings-block"><div className="settings-block-heading"><b>Disk capacity</b><span>{bytes(system.disk.used_bytes)} used of {bytes(system.disk.total_bytes)}</span></div><div className="settings-progress"><i style={{width:percent+"%"}}/></div><small>Storage usage is calculated from the local content-addressed asset directory.</small></div>
 <div className="settings-paths"><div><span>APPLICATION DATA</span><code>{system.app_data_root}</code></div><div><span>DATABASE</span><code>{system.database_path??"In-memory database"}</code></div><div><span>ASSET STORAGE</span><code>{system.storage_path}</code></div><div><span>BACKUP DIRECTORY</span><code>{system.backup_path}</code></div></div>
 <div className="settings-block"><div className="settings-block-heading"><b>Execution policy</b><span>Windows · Web · Android API</span></div><div className="settings-preference-row"><div><b>Default execution mode</b><small>Auto routes jobs using task type, estimated duration and payload size. Local is an explicit override.</small></div><select aria-label="Execution mode" value={preferences.execution_mode} onChange={e=>setPreferences({...preferences,execution_mode:e.target.value as StudioPreferences["execution_mode"]})}><option value="auto">Automatic</option><option value="local">Local only</option><option value="cloud">Cloud only</option></select></div><div className="form-grid"><label className="field-label">Local time threshold (seconds)<input type="number" min={1} max={3600} value={preferences.local_max_estimated_seconds} onChange={e=>setPreferences({...preferences,local_max_estimated_seconds:Number(e.target.value)})}/></label><label className="field-label">Local payload threshold (MB)<input type="number" min={1} max={50} value={Math.round(preferences.local_max_payload_bytes/1048576*10)/10} onChange={e=>setPreferences({...preferences,local_max_payload_bytes:Math.round(Number(e.target.value)*1048576)})}/></label></div><div className="settings-security"><div><Cloud size={15}/><span>Cloud executor: {execution?.cloud_executor_configured?"Configured":"Not configured"}</span></div><div><Activity size={15}/><span>Background worker: {execution?.worker_enabled?"Enabled":"Disabled"}</span></div><div><BookOpen size={15}/><span>Job state: persistent local database · polling supported</span></div></div>{!execution?.cloud_executor_configured&&<p className="settings-note">Cloud mode is safely unavailable until an administrator configures the HTTPS executor endpoint and secret token. Auto mode will not send heavy jobs to the local device as a silent fallback.</p>}</div><div className="settings-block"><div className="settings-block-heading"><b>Backup policy</b><span>Stored locally</span></div><div className="settings-preference-row"><div><b>Keep recent backup archives</b><small>After a new backup is created and its integrity is verified, older archives beyond this limit are removed.</small></div><select aria-label="Backup retention count" value={preferences.backup_retention_count} onChange={e=>setPreferences({...preferences,backup_retention_count:Number(e.target.value)})}><option value={3}>3 backups</option><option value={5}>5 backups</option><option value={10}>10 backups</option><option value={20}>20 backups</option><option value={30}>30 backups</option><option value={50}>50 backups</option><option value={100}>100 backups</option></select><button className="secondary-button" onClick={()=>void savePreferences()} disabled={savingPreferences}>{savingPreferences?"Saving…":"Save preferences"}</button></div>{preferenceNotice&&<p className="settings-note">{preferenceNotice}</p>}<p className="settings-note">The retention limit is applied only after a newly created archive passes SHA-256 and SQLite integrity verification. At least three recent backups are always retained.</p></div><div className="settings-block"><div className="settings-block-heading"><b>Local security & limits</b><span className={system.desktop_mode?"settings-good":"settings-neutral"}>{system.desktop_mode?"Packaged desktop mode":"Development mode"}</span></div><div className="settings-security"><div><ShieldCheck size={16}/><span>{system.network_policy}</span></div><div><FolderOpen size={16}/><span>Maximum upload size: {bytes(system.max_upload_bytes)}</span></div><div><ShieldCheck size={16}/><span>Windows credential key: {system.credential_key_present?"Present (key material not exposed)":"Not detected in this runtime"}</span></div></div><p className="settings-note">These diagnostics are read-only. Data paths and upload limits are shown for transparency; changing paths requires a controlled migration and application restart. Do not expose the local API to a public network.</p></div>
 </>}
 </section>
 <BackupPanel/>
 </div>;
}


type StoryboardTakeRecord={id:string;take_number:number;asset_id:string;asset_sha256:string;asset_mime_type?:string|null;status:string;engine_key:string;prompt_snapshot:string|null;review_note:string|null};
type StoryboardShotRecord={id:string;scene_id:string;position:number;title:string;description:string;shot_size:string;camera_angle:string;camera_movement:string;lens:string|null;composition:string|null;action:string|null;dialogue:string|null;duration_seconds:number;transition:string|null;source_excerpt:string;source_start:number|null;source_end:number|null;prompt:string|null;continuity_notes:string|null;approved_take_id:string|null;version:number;takes:StoryboardTakeRecord[]};
type StoryboardSceneOption={id:string;title:string;body?:string|null;summary?:string|null};

function StoryboardPanel({storyId,storyVersion,projectId,scenes}:{storyId:string;storyVersion:number;projectId:string;scenes:StoryboardSceneOption[]}){
 const [sceneId,setSceneId]=useState(scenes[0]?.id??"");
 const [shots,setShots]=useState<StoryboardShotRecord[]>([]);
 const [compareTakeIds,setCompareTakeIds]=useState<Record<string,string[]>>({});
 const [assets,setAssets]=useState<Asset[]>([]);
 const [title,setTitle]=useState("");
 const [excerpt,setExcerpt]=useState("");
 const [shotSize,setShotSize]=useState("ms");
 const [cameraMovement,setCameraMovement]=useState("static");
 const [cameraAngle,setCameraAngle]=useState("eye_level");
 const [duration,setDuration]=useState("4");
 const [lens,setLens]=useState("");
 const [assetByShot,setAssetByShot]=useState<Record<string,string>>({});
 const [editingShot,setEditingShot]=useState<StoryboardShotRecord|null>(null);
 const [promptModel,setPromptModel]=useState("");
 const [creativeDirection,setCreativeDirection]=useState("");
 const [promptTaskByShot,setPromptTaskByShot]=useState<Record<string,{id:string;status:string;result?:{prompt?:string}}>>({});
 const [imageTaskByShot,setImageTaskByShot]=useState<Record<string,{id:string;status:string;progress_percent?:number;result?:{take_id?:string;asset_id?:string;asset_sha256?:string}}>>({});
 const [videoTaskByShot,setVideoTaskByShot]=useState<Record<string,{id:string;status:string;progress_percent?:number;result?:{take_id?:string;asset_id?:string;mime_type?:string}}>>({});
 const [mediaWorkflows,setMediaWorkflows]=useState<Array<{workflow_id:string;version:string;engine:string;kind:"text_to_image"|"image_to_video";description:string;required_nodes:string[];required_models:string[]}>>([]);
 const [imageWorkflowId,setImageWorkflowId]=useState("checkpoint-basic-v1");
 const [videoWorkflowId,setVideoWorkflowId]=useState("wan2.1-i2v-basic-v1");
 const [workflowChecks,setWorkflowChecks]=useState<Record<string,{compatible:boolean;engine_available:boolean;error?:string|null;missing_nodes:string[];missing_models:string[];unsupported_inputs:string[]}>>({});
 const [checkingWorkflow,setCheckingWorkflow]=useState<string>("");
 const [videoFrames,setVideoFrames]=useState("33");
 const [videoFps,setVideoFps]=useState("16");
 const [imageWidth,setImageWidth]=useState("1024");
 const [imageHeight,setImageHeight]=useState("1024");
 const [imageNegativePrompt,setImageNegativePrompt]=useState("text, watermark, low quality, blurry");
 const [animaticTask,setAnimaticTask]=useState<{id:string;status:string;progress_percent?:number;result?:{video_asset_id?:string;timeline_asset_id?:string;duration_seconds?:number;resolution?:string;fps?:number;shot_count?:number}}|null>(null);
 const [animaticResolution,setAnimaticResolution]=useState<"1280x720"|"1920x1080">("1280x720");
 const [shotDraft,setShotDraft]=useState({title:"",source_excerpt:"",shot_size:"ms",camera_angle:"eye_level",camera_movement:"static",duration_seconds:"4",lens:"",description:"",composition:"",action:"",dialogue:"",transition:"",prompt:"",continuity_notes:""});
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const scene=scenes.find(item=>item.id===sceneId);
 useEffect(()=>{setAnimaticTask(null);},[storyId]);
 useEffect(()=>{setCompareTakeIds({});},[storyId]);
 useEffect(()=>{setVideoTaskByShot({});},[storyId]);
 useEffect(()=>{let active=true;api<{items:typeof mediaWorkflows}>("/api/v1/media-workflows").then(result=>{if(!active)return;const items=result.items??[];setMediaWorkflows(items);if(!items.some(item=>item.kind==="text_to_image"&&item.workflow_id===imageWorkflowId))setImageWorkflowId(items.find(item=>item.kind==="text_to_image")?.workflow_id??"");if(!items.some(item=>item.kind==="image_to_video"&&item.workflow_id===videoWorkflowId))setVideoWorkflowId(items.find(item=>item.kind==="image_to_video")?.workflow_id??"");}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load media workflow registry");});return()=>{active=false;};},[storyId]);

 async function checkWorkflow(workflowId:string,kind:"text_to_image"|"image_to_video"){
  if(!workflowId)return;
  const key=kind+":"+workflowId;setCheckingWorkflow(key);setError("");
  try{const result=await api<{compatible:boolean;engine_available:boolean;error?:string|null;missing_nodes:string[];missing_models:string[];unsupported_inputs:string[]}>(`/api/v1/media-workflows/${encodeURIComponent(workflowId)}/compatibility?kind=${kind}`);setWorkflowChecks(prev=>({...prev,[key]:result}));if(result.compatible)setNotice("Workflow is compatible with the configured ComfyUI installation.");else setNotice("Workflow compatibility check found missing requirements. Generation remains disabled.");}
  catch(e){setError(e instanceof Error?e.message:"Workflow compatibility check failed");setWorkflowChecks(prev=>({...prev,[key]:{compatible:false,engine_available:false,error:"check_failed",missing_nodes:[],missing_models:[],unsupported_inputs:[]}}));}
  finally{setCheckingWorkflow("");}
 }
 async function loadShots(){
  if(!storyId||!sceneId){setShots([]);return;}
  setLoading(true);
  try{const result=await api<{items:StoryboardShotRecord[]}>(`/api/v1/stories/${storyId}/scenes/${sceneId}/storyboard`);setShots(result.items??[]);setError("");}
  catch(e){setError(e instanceof Error?e.message:"Could not load storyboard shots");}
  finally{setLoading(false);}
 }
 useEffect(()=>{if(!scenes.some(item=>item.id===sceneId))setSceneId(scenes[0]?.id??"");},[scenes,sceneId]);
 useEffect(()=>{void loadShots();},[storyId,sceneId]);
 useEffect(()=>{if(!projectId){setAssets([]);return;}let active=true;api<Asset[]>(`/api/v1/projects/${projectId}/assets`).then(items=>{if(active)setAssets(items??[]);}).catch(()=>{if(active)setAssets([]);});return()=>{active=false;};},[projectId]);

 async function createShot(e:FormEvent){
  e.preventDefault();if(!sceneId||!title.trim()||!excerpt.trim())return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(`/api/v1/stories/${storyId}/storyboard/shots`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    scene_id:sceneId,title:title.trim(),source_excerpt:excerpt.trim(),shot_size:shotSize,camera_angle:cameraAngle,
    camera_movement:cameraMovement,duration_seconds:Number(duration),lens:lens.trim()||null
   })});
   setTitle("");setExcerpt("");setNotice("Shot added. The screenplay and Canonical Bible were not modified.");await loadShots();
  }catch(e){setError(e instanceof Error?e.message:"Could not create shot");}
  finally{setBusy(false);}
 }
 function beginEditShot(shot:StoryboardShotRecord){
  setEditingShot(shot);
  setShotDraft({title:shot.title,source_excerpt:shot.source_excerpt,shot_size:shot.shot_size,camera_angle:shot.camera_angle,camera_movement:shot.camera_movement,duration_seconds:String(shot.duration_seconds),lens:shot.lens??"",description:shot.description??"",composition:shot.composition??"",action:shot.action??"",dialogue:shot.dialogue??"",transition:shot.transition??"",prompt:shot.prompt??"",continuity_notes:shot.continuity_notes??""});
 }
 async function saveShot(e:FormEvent){
  e.preventDefault();if(!editingShot||!shotDraft.title.trim()||!shotDraft.source_excerpt.trim())return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(`/api/v1/stories/${storyId}/storyboard/shots/${editingShot.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    expected_version:editingShot.version,title:shotDraft.title.trim(),source_excerpt:shotDraft.source_excerpt.trim(),
    shot_size:shotDraft.shot_size,camera_angle:shotDraft.camera_angle,camera_movement:shotDraft.camera_movement,
    duration_seconds:Number(shotDraft.duration_seconds),lens:shotDraft.lens.trim()||null,
    description:shotDraft.description.trim(),composition:shotDraft.composition.trim()||null,
    action:shotDraft.action.trim()||null,dialogue:shotDraft.dialogue.trim()||null,
    transition:shotDraft.transition.trim()||null,prompt:shotDraft.prompt.trim()||null,
    continuity_notes:shotDraft.continuity_notes.trim()||null
   })});
   setEditingShot(null);setNotice("Shot updated. Its screenplay evidence was revalidated; any previous take approval was cleared.");await loadShots();
  }catch(e){setError(e instanceof Error?e.message:"Could not update shot");}
  finally{setBusy(false);}
 }
 async function moveShot(shot:StoryboardShotRecord,direction:-1|1){
  const ordered=[...shots].sort((a,b)=>a.position-b.position),index=ordered.findIndex(item=>item.id===shot.id),target=index+direction;
  if(target<0||target>=ordered.length)return;
  [ordered[index],ordered[target]]=[ordered[target],ordered[index]];
  setBusy(true);setError("");setNotice("");
  try{
   const result=await api<{items:StoryboardShotRecord[]}>(`/api/v1/stories/${storyId}/scenes/${sceneId}/storyboard/reorder`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_story_version:storyVersion,shot_ids:ordered.map(item=>item.id)})});
   setShots(result.items??[]);setNotice("Storyboard shot order saved.");
  }catch(e){setError(e instanceof Error?e.message:"Could not reorder shots");}
  finally{setBusy(false);}
 }
 async function generateShotPrompt(shot:StoryboardShotRecord){
  if(!promptModel.trim())return;
  setBusy(true);setError("");setNotice("");
  try{
   const task=await api<{id:string;status:string}>(`/api/v1/stories/${storyId}/storyboard/shots/${shot.id}/prompt-tasks`,{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({model:promptModel.trim(),creative_direction:creativeDirection.trim()})});
   setPromptTaskByShot(prev=>({...prev,[shot.id]:{id:task.id,status:task.status}}));
   setNotice("AI prompt task queued. It will not change the shot or screenplay until you apply the reviewed result.");
  }catch(e){setError(e instanceof Error?e.message:"Could not queue prompt generation");}
  finally{setBusy(false);}
 }
 async function refreshPromptTask(shot:StoryboardShotRecord){
  const current=promptTaskByShot[shot.id];if(!current)return;
  setBusy(true);setError("");
  try{
   const task=await api<{id:string;status:string;result?:{prompt?:string}}>(`/api/v1/tasks/${current.id}`);
   setPromptTaskByShot(prev=>({...prev,[shot.id]:{id:task.id,status:task.status,result:task.result}}));
  }catch(e){setError(e instanceof Error?e.message:"Could not refresh prompt task");}
  finally{setBusy(false);}
 }
 async function applyShotPrompt(shot:StoryboardShotRecord){
  const current=promptTaskByShot[shot.id];if(!current?.result?.prompt)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(`/api/v1/stories/${storyId}/storyboard/shots/${shot.id}/prompt-tasks/${current.id}/apply`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:shot.version})});
   setPromptTaskByShot(prev=>{const next={...prev};delete next[shot.id];return next;});
   setNotice("Reviewed AI prompt applied to the shot. The screenplay and Canonical Bible remain unchanged.");await loadShots();
  }catch(e){setError(e instanceof Error?e.message:"Could not apply generated prompt");}
  finally{setBusy(false);}
 }
 async function generateShotImage(shot:StoryboardShotRecord){
  if(!shot.prompt?.trim())return;
  setBusy(true);setError("");setNotice("");
  try{
   const task=await api<{id:string;status:string}>(`/api/v1/stories/${storyId}/storyboard/shots/${shot.id}/image-tasks`,{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({workflow_id:imageWorkflowId,width:Number(imageWidth),height:Number(imageHeight),negative_prompt:imageNegativePrompt})});
   setImageTaskByShot(prev=>({...prev,[shot.id]:{id:task.id,status:task.status}}));
   setNotice("Image generation queued through the local ComfyUI adapter. The result will be a new reviewable take.");
  }catch(e){setError(e instanceof Error?e.message:"Could not queue image generation");}
  finally{setBusy(false);}
 }
 async function refreshShotImageTask(shot:StoryboardShotRecord){
  const current=imageTaskByShot[shot.id];if(!current)return;
  setBusy(true);setError("");
  try{
   const task=await api<{id:string;status:string;progress_percent?:number;result?:{take_id?:string;asset_id?:string;asset_sha256?:string}}>(`/api/v1/tasks/${current.id}`);
   setImageTaskByShot(prev=>({...prev,[shot.id]:{id:task.id,status:task.status,progress_percent:task.progress_percent,result:task.result}}));
   if(task.status==="succeeded"){await loadShots();setNotice("Image generated and added as a new unapproved take. Review it before selecting or approving.");}
  }catch(e){setError(e instanceof Error?e.message:"Could not refresh image task");}
  finally{setBusy(false);}
 }
 async function generateShotVideo(shot:StoryboardShotRecord){
  if(!shot.prompt?.trim()||!shot.takes.some(take=>take.id===shot.approved_take_id&&take.asset_mime_type?.startsWith("image/")))return;
  setBusy(true);setError("");setNotice("");
  try{
   const task=await api<{id:string;status:string}>(`/api/v1/stories/${storyId}/storyboard/shots/${shot.id}/video-tasks`,{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({workflow_id:videoWorkflowId,frames:Number(videoFrames),fps:Number(videoFps),negative_prompt:imageNegativePrompt})});
   setVideoTaskByShot(prev=>({...prev,[shot.id]:{id:task.id,status:task.status}}));
   setNotice("Image-to-video generation queued from the currently approved image take. The result will be a new unapproved video take.");
  }catch(e){setError(e instanceof Error?e.message:"Could not queue video generation");}
  finally{setBusy(false);}
 }
 async function refreshShotVideoTask(shot:StoryboardShotRecord){
  const current=videoTaskByShot[shot.id];if(!current)return;
  setBusy(true);setError("");
  try{
   const task=await api<{id:string;status:string;progress_percent?:number;result?:{take_id?:string;asset_id?:string;mime_type?:string};error_code?:string}>(`/api/v1/tasks/${current.id}`);
   setVideoTaskByShot(prev=>({...prev,[shot.id]:{id:task.id,status:task.status,progress_percent:task.progress_percent,result:task.result}}));
   if(task.status==="succeeded"){await loadShots();setNotice("Video generated and added as a new unapproved take. Review it before selecting or approving.");}
   else if(task.status==="failed")setError("Video generation failed: "+(task.error_code??"unknown error"));
  }catch(e){setError(e instanceof Error?e.message:"Could not refresh video task");}
  finally{setBusy(false);}
 }
 async function createAnimatic(){
  setBusy(true);setError("");setNotice("");
  try{
   const [width,height]=animaticResolution.split("x").map(Number);
   const task=await api<{id:string;status:string}>("/api/v1/stories/"+storyId+"/animatic-tasks",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({width,height,fps:24})});
   setAnimaticTask({id:task.id,status:task.status});
   setNotice("Animatic queued from approved storyboard takes across all scenes. Unapproved takes are excluded.");
  }catch(e){setError(e instanceof Error?e.message:"Could not queue animatic");}
  finally{setBusy(false);}
 }
 async function refreshAnimaticTask(){
  if(!animaticTask)return;
  setBusy(true);setError("");
  try{
   const task=await api<{id:string;status:string;progress_percent?:number;result?:{video_asset_id?:string;timeline_asset_id?:string;duration_seconds?:number;resolution?:string;fps?:number;shot_count?:number}}>(`/api/v1/tasks/${animaticTask.id}`);
   setAnimaticTask({id:task.id,status:task.status,progress_percent:task.progress_percent,result:task.result});
   if(task.status==="succeeded")setNotice("Animatic rendered and saved to the project Asset Library with an OpenTimelineIO timeline.");
   else if(task.status==="failed")setError("Animatic task failed: "+(task as any).error_code);
  }catch(e){setError(e instanceof Error?e.message:"Could not refresh animatic task");}
  finally{setBusy(false);}
 }
 async function addTake(shot:StoryboardShotRecord){
  const assetId=assetByShot[shot.id];if(!assetId)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(`/api/v1/stories/${storyId}/storyboard/shots/${shot.id}/takes`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({asset_id:assetId,engine_key:"manual",prompt_snapshot:shot.prompt})});
   setNotice("Existing project asset attached as a new take.");await loadShots();
  }catch(e){setError(e instanceof Error?e.message:"Could not attach take");}
  finally{setBusy(false);}
 }
 function toggleTakeComparison(shotId:string,takeId:string){
  setCompareTakeIds(prev=>{
   const selected=prev[shotId]??[];
   if(selected.includes(takeId))return {...prev,[shotId]:selected.filter(id=>id!==takeId)};
   return {...prev,[shotId]:[...selected,takeId].slice(-2)};
  });
 }
 async function reviewTake(shot:StoryboardShotRecord,take:StoryboardTakeRecord,status:"selected"|"approved"|"rejected"){
  setBusy(true);setError("");setNotice("");
  try{
   await api(`/api/v1/stories/${storyId}/storyboard/shots/${shot.id}/takes/${take.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:shot.version,status})});
   setNotice(status==="approved"?"Take approved for this shot.":status==="selected"?"Take selected for review.":"Take rejected.");await loadShots();
  }catch(e){setError(e instanceof Error?e.message:"Could not update take review");}
  finally{setBusy(false);}
 }
 return <section className="scene-script-editor">
  <div className="panel-list-heading"><b>Storyboard & shot planning</b><span>{shots.length} shots · {shots.reduce((sum,item)=>sum+item.duration_seconds,0).toFixed(1)} sec</span></div>
  <div className="scene-script-editor">
   <div className="form-title">Animatic renderer</div>
   <p className="settings-note">Build a silent picture animatic from the approved takes in every scene. Shot order, durations and supported transitions are preserved. Unapproved or stale takes are never rendered.</p>
   <div className="scene-editor-actions">
    <label className="field-label">Output resolution<select value={animaticResolution} onChange={e=>setAnimaticResolution(e.target.value as "1280x720"|"1920x1080")}><option value="1280x720">HD · 1280 × 720</option><option value="1920x1080">Full HD · 1920 × 1080</option></select></label>
    <button type="button" className="primary-button" disabled={busy||!storyId||scenes.length===0} onClick={()=>void createAnimatic()}>Build approved animatic</button>
    {animaticTask&&<><span className="task-status task-queued">{animaticTask.status}{typeof animaticTask.progress_percent==="number"? " · "+animaticTask.progress_percent+"%":""}</span><button type="button" className="secondary-button" disabled={busy} onClick={()=>void refreshAnimaticTask()}>Check render</button></>}
   </div>
   {animaticTask?.result?.video_asset_id&&<div className="scene-script-editor">
    <video controls preload="metadata" className="storyboard-take-preview" src={`/api/v1/projects/${projectId}/assets/${animaticTask.result.video_asset_id}/file?preview=true`}/>
    <div className="scene-editor-actions"><span>{animaticTask.result.resolution} · {animaticTask.result.fps} fps · {animaticTask.result.shot_count} shots · {animaticTask.result.duration_seconds?.toFixed(1)} sec</span><a className="secondary-button" href={`/api/v1/projects/${projectId}/assets/${animaticTask.result.video_asset_id}/file`}>Download MP4</a>{animaticTask.result.timeline_asset_id&&<a className="secondary-button" href={`/api/v1/projects/${projectId}/assets/${animaticTask.result.timeline_asset_id}/file`}>OpenTimelineIO (.otio)</a>}</div>
   </div>}
  </div>
  <p className="settings-note">Build shots directly from existing scenes. Every shot retains its screenplay excerpt; media takes reference the existing project Asset Library. No AI generation is triggered from this panel.</p>
  {error&&<div className="connection-banner">{error}</div>}{notice&&<div className="notice">{notice}</div>}
  <label className="field-label">Scene<select value={sceneId} onChange={e=>setSceneId(e.target.value)}>{scenes.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
  <div className="scene-editor-grid">
   <label className="field-label">AI model for shot prompts<input value={promptModel} onChange={e=>setPromptModel(e.target.value)} placeholder="Enter configured model ID"/></label>
   <label className="field-label">Creative direction<input value={creativeDirection} onChange={e=>setCreativeDirection(e.target.value)} placeholder="e.g. naturalistic, restrained, anamorphic"/></label>
   <div className="field-label">Image workflow<select value={imageWorkflowId} onChange={e=>setImageWorkflowId(e.target.value)} disabled={!mediaWorkflows.some(item=>item.kind==="text_to_image")}><option value="">No image workflow installed</option>{mediaWorkflows.filter(item=>item.kind==="text_to_image").map(item=><option key={item.workflow_id} value={item.workflow_id}>{item.workflow_id} · v{item.version}</option>)}</select>
   <button type="button" className="secondary" disabled={!imageWorkflowId||checkingWorkflow!==""} onClick={()=>void checkWorkflow(imageWorkflowId,"text_to_image")}>{checkingWorkflow==="text_to_image:"+imageWorkflowId?"Checking…":"Check image workflow compatibility"}</button>
   {workflowChecks["text_to_image:"+imageWorkflowId]&&<p className="muted">{workflowChecks["text_to_image:"+imageWorkflowId].compatible?"Compatible with installed ComfyUI":`Missing: ${[...workflowChecks["text_to_image:"+imageWorkflowId].missing_nodes,...workflowChecks["text_to_image:"+imageWorkflowId].missing_models,...workflowChecks["text_to_image:"+imageWorkflowId].unsupported_inputs].join(", ")||workflowChecks["text_to_image:"+imageWorkflowId].error||"unknown requirements"}`}</p>}
   </div>
   <label className="field-label">Image width<input type="number" min="256" max="2048" step="8" value={imageWidth} onChange={e=>setImageWidth(e.target.value)}/></label>
   <label className="field-label">Image height<input type="number" min="256" max="2048" step="8" value={imageHeight} onChange={e=>setImageHeight(e.target.value)}/></label>
   <label className="field-label">Negative prompt<input value={imageNegativePrompt} onChange={e=>setImageNegativePrompt(e.target.value)} maxLength={6000}/></label>
  <div className="field-label">Video workflow<select value={videoWorkflowId} onChange={e=>setVideoWorkflowId(e.target.value)} disabled={!mediaWorkflows.some(item=>item.kind==="image_to_video")}><option value="">No video workflow installed</option>{mediaWorkflows.filter(item=>item.kind==="image_to_video").map(item=><option key={item.workflow_id} value={item.workflow_id}>{item.workflow_id} · v{item.version}</option>)}</select>
  <button type="button" className="secondary" disabled={!videoWorkflowId||checkingWorkflow!==""} onClick={()=>void checkWorkflow(videoWorkflowId,"image_to_video")}>{checkingWorkflow==="image_to_video:"+videoWorkflowId?"Checking…":"Check video workflow compatibility"}</button>
  {workflowChecks["image_to_video:"+videoWorkflowId]&&<p className="muted">{workflowChecks["image_to_video:"+videoWorkflowId].compatible?"Compatible with installed ComfyUI":`Missing: ${[...workflowChecks["image_to_video:"+videoWorkflowId].missing_nodes,...workflowChecks["image_to_video:"+videoWorkflowId].missing_models,...workflowChecks["image_to_video:"+videoWorkflowId].unsupported_inputs].join(", ")||workflowChecks["image_to_video:"+videoWorkflowId].error||"unknown requirements"}`}</p>}
  </div>
  <label className="field-label">Video frames<select value={videoFrames} onChange={e=>setVideoFrames(e.target.value)}><option value="33">33 frames · ~2 sec</option><option value="49">49 frames · ~3 sec</option><option value="73">73 frames · ~4.5 sec</option></select></label>
  <label className="field-label">Video FPS<select value={videoFps} onChange={e=>setVideoFps(e.target.value)}><option value="16">16 fps</option><option value="24">24 fps</option></select></label>
  </div>
  <form className="scene-script-editor" onSubmit={createShot}>
   <div className="form-title">Plan a shot</div>
   <label className="field-label">Shot title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={240} placeholder="e.g. The reveal at the doorway" required/></label>
   <label className="field-label">Screenplay evidence excerpt<textarea rows={3} value={excerpt} onChange={e=>setExcerpt(e.target.value)} maxLength={4000} placeholder={scene?.body||scene?.summary||"Paste the exact screenplay passage this shot covers"} required/></label>
   <div className="scene-editor-grid">
    <label className="field-label">Shot size<select value={shotSize} onChange={e=>setShotSize(e.target.value)}>{[["ecu","Extreme close-up"],["cu","Close-up"],["mcu","Medium close-up"],["ms","Medium shot"],["mws","Medium wide"],["ws","Wide shot"],["ews","Extreme wide"],["ots","Over the shoulder"],["pov","POV"],["aerial","Aerial"],["two_shot","Two-shot"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="field-label">Camera angle<select value={cameraAngle} onChange={e=>setCameraAngle(e.target.value)}>{["eye_level","high","low","birds_eye","worms_eye","dutch","overhead"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
   </div>
   <div className="scene-editor-grid">
    <label className="field-label">Camera movement<select value={cameraMovement} onChange={e=>setCameraMovement(e.target.value)}>{["static","pan","tilt","dolly_in","dolly_out","truck","crane","handheld","steadicam","zoom","tracking","orbit"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
    <label className="field-label">Duration (seconds)<input type="number" min="0.1" max="600" step="0.1" value={duration} onChange={e=>setDuration(e.target.value)} required/></label>
   </div>
   <label className="field-label">Lens note<input value={lens} onChange={e=>setLens(e.target.value)} maxLength={120} placeholder="e.g. 35mm anamorphic"/></label>
   <div className="form-foot"><span>Evidence-linked · review-first · no automatic canon edits</span><button className="primary-button" disabled={busy||!sceneId||!title.trim()||!excerpt.trim()}>Add shot</button></div>
  </form>
  <div className="scene-script-editor">
   <div className="form-title">Editing timeline · {scene?.title??"Scene"}</div>
   {shots.length===0?<small className="research-muted">Add storyboard shots to create the picture track.</small>:<div style={{display:"flex",gap:6,overflowX:"auto",alignItems:"stretch",paddingBottom:6}}>
    {shots.map(shot=><div key={shot.id} className="story-scene" style={{flexGrow:Math.max(1,shot.duration_seconds),flexBasis:0,minWidth:116,margin:0}}>
     <b>{String(shot.position).padStart(2,"0")} · {shot.title}</b><small>{shot.duration_seconds.toFixed(1)} sec · {shot.transition||"Cut"}</small><small>{shot.approved_take_id?"Approved take":"Awaiting approval"}</small>
    </div>)}
   </div>}
   <p className="settings-note">This picture track follows the current scene order. Reorder shots with the controls below; adjust clip duration and outgoing transition in Edit shot. The full story timeline is exported as OpenTimelineIO.</p>
  </div>
 {loading?<div className="empty-state compact-empty">Loading storyboard…</div>:shots.length===0?<div className="empty-state compact-empty">No shots in this scene yet. Add the first shot above.</div>:<div className="story-scenes">{shots.map(shot=><article className="story-scene" key={shot.id}>
   <div className="story-scene-number">{String(shot.position).padStart(2,"0")}</div><div className="story-scene-main">
    <div className="execution-job-head"><b>{shot.title}</b><span className="task-status task-queued">{shot.shot_size.toUpperCase()} · {shot.duration_seconds}s</span></div>
    <div className="story-scene-actions"><button type="button" className="secondary-button" disabled={busy||shot.position===1} onClick={()=>void moveShot(shot,-1)}>↑ Move up</button><button type="button" className="secondary-button" disabled={busy||shot.position===shots.length} onClick={()=>void moveShot(shot,1)}>↓ Move down</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>beginEditShot(shot)}>Edit shot</button></div>
    <small>{shot.camera_angle.replaceAll("_"," ")} · {shot.camera_movement.replaceAll("_"," ")}{shot.lens?" · "+shot.lens:""}</small>
    <p>{shot.source_excerpt}</p>{shot.approved_take_id&&<small>Approved take: {shot.takes.find(t=>t.id===shot.approved_take_id)?.take_number??"selected"}</small>}
    <div className="scene-editor-actions"><button type="button" className="secondary-button" disabled={busy||!promptModel.trim()} onClick={()=>void generateShotPrompt(shot)}>Generate AI prompt</button>{promptTaskByShot[shot.id]&&<><span className="task-status task-queued">{promptTaskByShot[shot.id].status}</span><button type="button" className="secondary-button" disabled={busy} onClick={()=>void refreshPromptTask(shot)}>Check task</button>{promptTaskByShot[shot.id].result?.prompt&&<button type="button" className="primary-button" disabled={busy} onClick={()=>void applyShotPrompt(shot)}>Review & apply prompt</button>}</>}</div>
    {promptTaskByShot[shot.id]?.result?.prompt&&<label className="field-label">Generated prompt proposal<textarea rows={4} readOnly value={promptTaskByShot[shot.id].result?.prompt??""}/></label>}
    <div className="scene-editor-actions"><button type="button" className="primary-button" disabled={busy||!shot.prompt?.trim()||!imageWorkflowId||workflowChecks["text_to_image:"+imageWorkflowId]?.compatible!==true} onClick={()=>void generateShotImage(shot)}>Generate image take</button><button type="button" className="secondary-button" disabled={busy||!shot.prompt?.trim()||!shot.approved_take_id||!videoWorkflowId||workflowChecks["image_to_video:"+videoWorkflowId]?.compatible!==true} onClick={()=>void generateShotVideo(shot)}>Generate video take</button>{videoTaskByShot[shot.id]&&<><span className="task-status task-queued">{videoTaskByShot[shot.id].status}{typeof videoTaskByShot[shot.id].progress_percent==="number"?" · "+videoTaskByShot[shot.id].progress_percent+"%":""}</span><button type="button" className="secondary-button" disabled={busy} onClick={()=>void refreshShotVideoTask(shot)}>Check video task</button></>}{imageTaskByShot[shot.id]&&<><span className="task-status task-queued">{imageTaskByShot[shot.id].status}{typeof imageTaskByShot[shot.id].progress_percent==="number"?` · ${imageTaskByShot[shot.id].progress_percent}%`:""}</span><button type="button" className="secondary-button" disabled={busy} onClick={()=>void refreshShotImageTask(shot)}>Check image task</button></>}</div>
    <div className="scene-editor-grid"><label className="field-label">Attach existing asset as take<select value={assetByShot[shot.id]??""} onChange={e=>setAssetByShot(prev=>({...prev,[shot.id]:e.target.value}))}><option value="">Choose project asset</option>{assets.map(asset=><option key={asset.id} value={asset.asset_id}>{asset.filename}</option>)}</select></label><div className="form-foot"><button type="button" className="secondary-button" disabled={busy||!assetByShot[shot.id]} onClick={()=>void addTake(shot)}>Add take</button></div></div>
    {shot.takes.map(take=><div className="asset-row" key={take.id}>{take.asset_mime_type?.startsWith("image/")&&<img className="storyboard-take-preview" src={`/api/v1/projects/${projectId}/assets/${take.asset_id}/file?preview=true`} alt={`Storyboard take ${take.take_number}`}/>}{take.asset_mime_type?.startsWith("video/")&&<video controls preload="metadata" className="storyboard-take-preview" src={`/api/v1/projects/${projectId}/assets/${take.asset_id}/file?preview=true`}/>}<div className="asset-main"><b>Take {take.take_number}</b><small>{take.status} · {take.asset_sha256.slice(0,12)}…</small></div><button type="button" className={compareTakeIds[shot.id]?.includes(take.id)?"primary-button":"secondary-button"} disabled={busy||take.status==="rejected"} onClick={()=>toggleTakeComparison(shot.id,take.id)}>{compareTakeIds[shot.id]?.includes(take.id)?"Comparing":"Compare"}</button>{take.status==="generated"&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>void reviewTake(shot,take,"selected")}>Select</button>}{take.status==="selected"&&<button type="button" className="primary-button" disabled={busy} onClick={()=>void reviewTake(shot,take,"approved")}>Approve</button>}<button type="button" className="danger-button" disabled={busy||take.status==="rejected"} onClick={()=>void reviewTake(shot,take,"rejected")}>Reject</button></div>)}{(compareTakeIds[shot.id]??[]).length>0&&<div className="take-comparison"><div className="panel-list-heading"><b>Take comparison</b><span>{(compareTakeIds[shot.id]??[]).length}/2 selected</span></div><div className="take-comparison-grid">{(compareTakeIds[shot.id]??[]).map(id=>shot.takes.find(item=>item.id===id)).filter((take):take is StoryboardTakeRecord=>Boolean(take)).map(take=><div className="take-comparison-item" key={take.id}><b>Take {take.take_number} · {take.status}</b>{take.asset_mime_type?.startsWith("image/")?<img src={`/api/v1/projects/${projectId}/assets/${take.asset_id}/file?preview=true`} alt={`Compare take ${take.take_number}`}/>:take.asset_mime_type?.startsWith("video/")?<video controls preload="metadata" src={`/api/v1/projects/${projectId}/assets/${take.asset_id}/file?preview=true`}/>:<span>{take.asset_mime_type??"Preview unavailable"}</span>}<small>SHA-256 · {take.asset_sha256}</small><button type="button" className="secondary-button" onClick={()=>toggleTakeComparison(shot.id,take.id)}>Remove from comparison</button></div>)}</div>{(compareTakeIds[shot.id]??[]).length===1&&<small className="research-muted">Choose one more take to compare them side by side.</small>}</div>}
   </div></article>)}</div>}
  {editingShot&&<form className="scene-script-editor" onSubmit={saveShot}>
   <div className="form-title">Edit shot · version {editingShot.version}</div>
   <label className="field-label">Shot title<input value={shotDraft.title} onChange={e=>setShotDraft({...shotDraft,title:e.target.value})} maxLength={240} required/></label>
   <label className="field-label">Exact screenplay evidence<textarea rows={3} value={shotDraft.source_excerpt} onChange={e=>setShotDraft({...shotDraft,source_excerpt:e.target.value})} maxLength={4000} required/></label>
   <div className="scene-editor-grid">
    <label className="field-label">Shot size<select value={shotDraft.shot_size} onChange={e=>setShotDraft({...shotDraft,shot_size:e.target.value})}>{[["ecu","Extreme close-up"],["cu","Close-up"],["mcu","Medium close-up"],["ms","Medium shot"],["mws","Medium wide"],["ws","Wide shot"],["ews","Extreme wide"],["ots","Over the shoulder"],["pov","POV"],["aerial","Aerial"],["two_shot","Two-shot"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="field-label">Camera angle<select value={shotDraft.camera_angle} onChange={e=>setShotDraft({...shotDraft,camera_angle:e.target.value})}>{["eye_level","high","low","birds_eye","worms_eye","dutch","overhead"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
   </div>
   <div className="scene-editor-grid">
    <label className="field-label">Camera movement<select value={shotDraft.camera_movement} onChange={e=>setShotDraft({...shotDraft,camera_movement:e.target.value})}>{["static","pan","tilt","dolly_in","dolly_out","truck","crane","handheld","steadicam","zoom","tracking","orbit"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
    <label className="field-label">Duration (seconds)<input type="number" min="0.1" max="600" step="0.1" value={shotDraft.duration_seconds} onChange={e=>setShotDraft({...shotDraft,duration_seconds:e.target.value})} required/></label>
   </div>
   <label className="field-label">Lens<input value={shotDraft.lens} onChange={e=>setShotDraft({...shotDraft,lens:e.target.value})} maxLength={120}/></label>
   <label className="field-label">Description<textarea rows={2} value={shotDraft.description} onChange={e=>setShotDraft({...shotDraft,description:e.target.value})} maxLength={12000}/></label>
   <label className="field-label">Composition<textarea rows={2} value={shotDraft.composition} onChange={e=>setShotDraft({...shotDraft,composition:e.target.value})} maxLength={2000}/></label>
   <label className="field-label">Action<textarea rows={2} value={shotDraft.action} onChange={e=>setShotDraft({...shotDraft,action:e.target.value})} maxLength={4000}/></label>
   <label className="field-label">Dialogue<textarea rows={2} value={shotDraft.dialogue} onChange={e=>setShotDraft({...shotDraft,dialogue:e.target.value})} maxLength={4000}/></label>
   <label className="field-label">Transition<input value={shotDraft.transition} onChange={e=>setShotDraft({...shotDraft,transition:e.target.value})} maxLength={120}/></label>
   <label className="field-label">Visual generation prompt<textarea rows={3} value={shotDraft.prompt} onChange={e=>setShotDraft({...shotDraft,prompt:e.target.value})} maxLength={12000}/></label>
   <label className="field-label">Continuity notes<textarea rows={2} value={shotDraft.continuity_notes} onChange={e=>setShotDraft({...shotDraft,continuity_notes:e.target.value})} maxLength={4000}/></label>
   <div className="scene-editor-actions"><button className="primary-button" disabled={busy||!shotDraft.title.trim()||!shotDraft.source_excerpt.trim()}>Save shot</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>setEditingShot(null)}>Discard edits</button></div>
  </form>}
 </section>;
}
