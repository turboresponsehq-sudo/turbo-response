import { useEffect, useRef, useState } from "react";
import { Building2, House, GraduationCap, Landmark, ArrowUpRight, ClipboardList, Plus, MessageSquare, ShieldCheck, ArrowLeft, LayoutDashboard, ChevronRight, LockKeyhole, Route, Mail, FileSearch, Scale, Send, CircleAlert } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./GovernmentIntelligence.css";
import GovernmentVoice, { type VoicePage } from "./GovernmentVoice";
import { CivicSidebar, GovernmentCalendar, GovernmentNews, usePolicyNews } from "./GovernmentCivic";
import { buildPlan, localDate, priorityReason, rankTasks, effectiveDueDate } from "./priorityPlan";
import { GOVERNMENT_STEPS } from "../../../../shared/governmentManual";
import { publicProgramReferences } from "../../../../shared/governmentSources";

const categories = [
  {id:"housing",name:"Housing & help",icon:House,description:"Housing, benefits and move-in support"},
  {id:"business",name:"Business",icon:Building2,description:"Tax resources, funding and contracts"},
  {id:"education",name:"School & jobs",icon:GraduationCap,description:"Training, school and career resources"},
  {id:"accountability",name:"Government records",icon:Landmark,description:"Records, program rules and agency follow-up"},
] as const;
type Category = typeof categories[number]["id"];
type Intake = {county?:string;housingSituation?:string;preferredAreas?:string;householdSize?:number;monthlyIncome?:string;employment?:string;education?:string;business?:string;needsBy?:string;barriers?:string};
type Profile = {location:string;objective:string;goals:Category[];intake?:Intake};
const intakeFields=[["county","County"],["housingSituation","Current housing situation"],["preferredAreas","Where would you like to live?"],["monthlyIncome","Monthly household income (estimate or range)"],["employment","Work situation"],["education","School or training"],["business","Business situation"],["barriers","Other things that may affect your application"]] as const;
const applicationStatuses=[["unknown","Not confirmed"],["not_applied","Not applied"],["applied","Applied"],["waiting","Waiting for a reply"],["approved","Approved"],["denied","Denied"],["appealed","Appeal submitted"],["closed","Closed"]] as const;
const recordStatuses=[["unknown","Not confirmed"],["not_requested","Not requested"],["requested","Requested"],["received","Received"]] as const;


export default function GovernmentIntelligence({privateAccess=false,clientAccess=false,onLeave}:{privateAccess?:boolean;clientAccess?:boolean;onLeave?:()=>void}={}) {
  const utils=trpc.useUtils();
  const q=trpc.governmentIntelligence.get.useQuery(undefined,{retry:false,refetchOnWindowFocus:false,refetchOnMount:"always",gcTime:0});
  type State=NonNullable<typeof q.data>;
  const update=(result:Omit<State,"sourceConfigured">)=>{
    utils.governmentIntelligence.get.setData(undefined,old=>({...result,sourceConfigured:old?.sourceConfigured??false}));
  };
  const [view,setView]=useState<"home"|"intake"|"context"|"project"|"calendar"|"news"|"plan">("home");
  const [active,setActive]=useState<Category>("housing");
  const [profile,setProfile]=useState<Profile>({location:"",objective:"",goals:[]});
  const [note,setNote]=useState("");
  const [taskTitle,setTaskTitle]=useState("");
  const [taskDetail,setTaskDetail]=useState("");
  const [taskUrl,setTaskUrl]=useState("");
  const [adding,setAdding]=useState(false);
  const [openTask,setOpenTask]=useState<string|null>(null);
  const [message,setMessage]=useState("");
  const [privateLink,setPrivateLink]=useState("");
  const issueLink=trpc.governmentIntelligence.createPrivateLink.useMutation({onSuccess:r=>{setPrivateLink(r.url);setMessage("");},onError:()=>setMessage("Could not create the private link. Try again from your signed-in workspace.")});
  const revokeLink=trpc.governmentIntelligence.revokePrivateLink.useMutation({onSuccess:()=>{setPrivateLink("");setMessage("Private link turned off.");},onError:()=>setMessage("Could not turn off the link. Try again.")});

  const onError=(error:{message:string})=>setMessage(error.message);
  const importPlan=trpc.governmentIntelligence.importPlan.useMutation({onSuccess:r=>{update(r);setMessage("");},onError});
  const saveProfile=trpc.governmentIntelligence.updateProfile.useMutation({onSuccess:r=>{update(r);setView("home");setMessage("Your goals are saved. Here are some things to look into.");},onError});
  const toggle=trpc.governmentIntelligence.toggle.useMutation({onSuccess:r=>update(r),onError});
  const addNote=trpc.governmentIntelligence.addNote.useMutation({onSuccess:r=>{update(r);setNote("");setMessage("Your update is saved.");},onError});
  const addTask=trpc.governmentIntelligence.addTask.useMutation({onSuccess:r=>{update(r);setTaskTitle("");setTaskDetail("");setTaskUrl("");setAdding(false);},onError});
  const setTaskPlan=trpc.governmentIntelligence.setTaskPlan.useMutation({onSuccess:r=>{update(r);setMessage("");},onError});
  const saveApplication=trpc.governmentIntelligence.saveApplication.useMutation({onSuccess:r=>{update(r);setMessage("Application details saved.");},onError});
  const busy=importPlan.isPending||saveProfile.isPending||toggle.isPending||addNote.isPending||addTask.isPending||setTaskPlan.isPending||saveApplication.isPending;
  const state=q.isSuccess && q.isFetchedAfterMount ? q.data : undefined;
  const attemptedImport=useRef(false);
  useEffect(()=>{
    if (!privateAccess && state?.sourceConfigured && state.version===0 && !state.workspace.imported && !attemptedImport.current && !busy) {
      attemptedImport.current=true;
      importPlan.mutate();
    }
  },[privateAccess,state?.sourceConfigured,state?.version,state?.workspace.imported,busy,importPlan.mutate]);
  const feed=usePolicyNews(Boolean(state));
  const tasks=state?.workspace.tasks??[];
  const count=tasks.filter(t=>t.done).length;
  const openIntake=()=>{if(state)setProfile({...state.workspace.profile,goals:[...state.workspace.profile.goals]});setView("intake");setMessage("");};
  const choose=(c:Category,id?:string)=>{setActive(c);setView("project");setAdding(false);setOpenTask(id??null);setMessage("");};
  useEffect(()=>{
    if(view!=="project") return;
    if(openTask){
      const item=document.getElementById("gi-task-"+openTask) as HTMLDetailsElement|null;
      if(item){item.open=true;item.scrollIntoView({block:"nearest"});}
    }else window.scrollTo({top:0,behavior:"auto"});
  },[view,active,openTask]);

  const openCivic=(page:"calendar"|"news")=>{setView(page);setMessage("");window.scrollTo({top:0,behavior:"auto"});};
  const navigateVoice=(page:VoicePage)=>{
    if(page==="calendar"||page==="news"){openCivic(page);return;}
    if(page==="plan"){setView("plan");setMessage("");window.scrollTo({top:0,behavior:"auto"});return;}
    if(page==="intake"){openIntake();return;}
    if(page==="home"||page==="context"){setView(page);setMessage("");window.scrollTo({top:0,behavior:"auto"});return;}
    choose(page);
  };
  const draftVoice=(text:string)=>{
    const combined=note.trim()?note.trim()+"\n\n"+text:text;
    if(combined.length>10000)return false;
    setNote(combined);setView("context");setMessage("Your note is ready. Check it and tap Save update.");window.scrollTo({top:0,behavior:"auto"});return true;
  };
  const current=categories.find(c=>c.id===active)!;
  const focus=state?.workspace.profile.goals[0];
  const today=localDate();
  const plan=buildPlan(tasks,focus,today);
  const focusLabel=categories.find(c=>c.id===focus)?.name??"Choose your goal";
  const projectTasks=tasks.filter(t=>t.category===active);
  const rankedProject=rankTasks(projectTasks,focus,today);
  const selected=[...rankedProject,...projectTasks.filter(t=>!rankedProject.some(r=>r.id===t.id))];
  const openSelected=selected.filter(t=>!t.done).length;
  const statusLabel=(t:typeof tasks[number])=>t.done?"Completed":t.stage==="waiting"?"Waiting for a reply":t.stage==="ready"?"Ready":t.stage==="in_progress"?"In progress":"Not checked yet";
  const actionRow=(t:typeof tasks[number])=><button key={t.id} className="gi-action-row" onClick={()=>choose(t.category,t.id)}><div className="gi-next-copy"><strong>{t.title}</strong><span>{statusLabel(t)}{effectiveDueDate(t)?" · Due "+effectiveDueDate(t):""}</span></div>{priorityReason(t,today)&&<span className="gi-priority">{priorityReason(t,today)}</span>}<ChevronRight className="gi-arrow" size={17}/></button>;
  const navItems=[{id:"home",label:"Home",icon:LayoutDashboard,action:()=>{setView("home");setMessage("");}},{id:"intake",label:"My goals",icon:ClipboardList,action:openIntake},{id:"context",label:"Add update",icon:MessageSquare,action:()=>{setView("context");setMessage("");}}] as const;
  const nav=()=>navItems.map(n=><button key={n.id} className="gi-nav-button" aria-current={(view===n.id||(n.id==="home"&&view==="project"))?"page":undefined} onClick={n.action} disabled={n.id!=="home"&&!state}><n.icon size={19}/>{n.label}</button>);
  return <div className="gi-root">
    <aside className="gi-side">
      <div className="gi-brand"><ShieldCheck size={32} strokeWidth={1.6}/><div><strong>TURBO RESPONSE</strong><span>Government Intelligence</span></div></div>
      <nav aria-label="Workspace navigation">{nav()}</nav>
      {state&&<CivicSidebar onCalendar={()=>openCivic("calendar")} onNews={()=>openCivic("news")} feed={feed}/> }
      <div className="gi-side-bottom">{privateAccess?<button className="gi-nav-button" onClick={()=>{if(!clientAccess)void utils.governmentIntelligence.get.reset();onLeave?.();}}>{clientAccess?"Sign out":"Close private access"}</button>:<a href="/admin/command-center"><ArrowLeft size={15}/> Mission Control</a>}<div className="gi-secure"><LockKeyhole size={15}/> Secure workspace</div></div>
    </aside>
    <main className="gi-main">
      <header className="gi-top">
        <div className="gi-top-title"><Landmark size={25} strokeWidth={1.7}/><h1>Government Intelligence OS</h1></div>
        <div className="gi-top-actions">{state&&!clientAccess&&<GovernmentVoice onNavigate={navigateVoice} onDraft={draftVoice}/>}<div className="gi-private"><LockKeyhole size={14}/> Private workspace</div></div>
        {privateAccess?<button className="gi-mobile-back gi-text-button" aria-label="Close private access" onClick={()=>{if(!clientAccess)void utils.governmentIntelligence.get.reset();onLeave?.();}}><ArrowLeft size={20}/></button>:<a className="gi-mobile-back" href="/admin/command-center" aria-label="Return to Mission Control"><ArrowLeft size={20}/></a>}
      </header>
      <nav className="gi-mobile-nav" aria-label="Mobile workspace navigation">{nav()}</nav>
      {state&&<div className="gi-mobile-civic"><CivicSidebar onCalendar={()=>openCivic("calendar")} onNews={()=>openCivic("news")} feed={feed}/></div>}
      <div className="gi-content">
        {(q.isLoading||(!state&&!q.isError))&&<div className="gi-panel">Opening your plan…</div>}
        {q.isError&&<div className="gi-panel"><h2>Can't open your plan</h2><p className="gi-sub">{q.error.message}</p><div className="gi-form-actions"><button className="gi-secondary" onClick={()=>q.refetch()}>Retry</button></div></div>}
        {message&&<div role="status" className="gi-status"><span>{message}</span><button className="gi-text-button" onClick={()=>{setMessage("");q.refetch();}}>Refresh</button></div>}
        {state&&view==="home"&&<>
          <div className="gi-heading gi-welcome"><div><div className="gi-kicker">MY PLAN</div><h2>Welcome back</h2><p>{count} of {tasks.length} tasks done · {plan.waiting.length} waiting for a reply</p></div><button className="gi-button" onClick={()=>setView("context")}><Plus size={16}/> Add update</button></div>
          {!privateAccess&&!state.workspace.imported&&state.sourceConfigured&&<div className="gi-status"><span>Load your saved assistance plan.</span><button className="gi-button" disabled={busy} onClick={()=>importPlan.mutate()}>{importPlan.isPending?"Importing…":"Import plan"}</button></div>}
          <section className={"gi-start"+(plan.first?" gi-start-priority":"")}>
            <div className="gi-start-top"><span className="gi-start-label">{plan.first?<CircleAlert size={17}/>:<ClipboardList size={15}/>} {plan.first?"YOUR TOP PRIORITY":"YOUR NEXT STEP"}</span><span className="gi-start-focus">Focus: {focusLabel}</span></div>
            {plan.first?<><div className="gi-start-body"><div><p className="gi-start-reason">{plan.reason}</p><h3>{plan.first.title}</h3><p>{plan.nextStep}</p></div><div className="gi-start-actions"><button className="gi-start-button" onClick={()=>choose(plan.first!.category,plan.first!.id)}>See details <ChevronRight size={16}/></button></div></div></>:<div className="gi-start-body"><div><h3>{tasks.length?"Nothing new to do":"Tell us your goals"}</h3><p>{plan.waiting.length?"Check the projects waiting for a response.":"Update your goals or tell us what changed."}</p></div><button className="gi-start-button" onClick={openIntake}>My goals <ChevronRight size={16}/></button></div>}
          </section>
          {!privateAccess&&<details className="gi-objective gi-access-control" ><summary>Open on another phone <ChevronRight size={15}/></summary><p>Create a private link for your iPhone. Anyone with this link can use this workspace for 24 hours. Keep it private. Creating a new link replaces the old one.</p><div className="gi-form-actions"><button className="gi-secondary" disabled={issueLink.isPending||revokeLink.isPending} onClick={()=>issueLink.mutate()}>{issueLink.isPending?"Creating…":"Create private link"}</button><button className="gi-text-button" disabled={issueLink.isPending||revokeLink.isPending} onClick={()=>revokeLink.mutate()}>Turn off link</button></div>{privateLink&&<><input className="gi-input" readOnly value={privateLink} aria-label="Private access link" onFocus={e=>e.target.select()}/><div className="gi-form-actions"><button className="gi-button" onClick={async()=>{try{await navigator.clipboard.writeText(privateLink);setMessage("Link copied. Open it on your iPhone.");}catch{setMessage("Select the link and copy it manually.");}}}>Copy link</button>{typeof navigator.share==="function"&&<button className="gi-secondary" onClick={()=>void navigator.share({url:privateLink}).catch(()=>{})}>Share link</button>}</div></>}</details>}
          {!privateAccess&&<details className="gi-objective"><summary>New service requests <ChevronRight size={15}/></summary><p>Review requests from people interested in Government Intelligence.</p><a className="gi-text-button" href="/admin/government-requests">View requests <ChevronRight size={15}/></a><div><a className="gi-text-button" href="/government" target="_blank" rel="noopener noreferrer">Public homepage <ArrowUpRight size={13}/></a></div></details>}
          <section className="gi-plan-preview">
            <div className="gi-icon-tile"><Route size={23}/></div><div><h3>Our plan</h3><p>Apply, watch for letters, ask for answers, and follow up.</p></div><button className="gi-secondary" onClick={()=>{setView("plan");window.scrollTo({top:0,behavior:"auto"});}}>See plan <ChevronRight size={15}/></button>
          </section>
          <div className="gi-responsibility-grid">
            <section className="gi-panel gi-lane">
              <div className="gi-panel-heading"><h2>{plan.client.length?"What you need to do":"Recommended next steps"}</h2><span className="gi-lane-count">{plan.client.length||Math.min(3,plan.research.length)}</span></div>
              {plan.client.length?plan.client.slice(0,3).map(actionRow):plan.research.length?plan.research.slice(0,3).map(actionRow):<p className="gi-empty gi-lane-empty">Nothing new to do. Tell us if anything changes.</p>}
              {plan.client.length>3&&<p className="gi-sub">Open your projects to see all your tasks.</p>}
            </section>
            <section className="gi-panel gi-lane">
              <div className="gi-panel-heading"><h2>Things we need to check</h2><span className="gi-lane-count">{plan.research.length}</span></div>
              {plan.research.length?plan.research.slice(0,2).map(actionRow):<p className="gi-empty gi-lane-empty">Nothing left to check.</p>}
              <p className="gi-sub">{plan.waiting.length?plan.waiting.length+" waiting for a response. ":""}These items still need to be checked.</p>
            </section>
          </div>
          <div className="gi-heading gi-project-heading"><div><h2>Your projects</h2><p>Tap a project for details.</p></div><button className="gi-text-button" onClick={openIntake}>Update goals <ChevronRight size={15}/></button></div>
          <div className="gi-projects">{categories.map(c=>{const Icon=c.icon;const all=tasks.filter(t=>t.category===c.id);const done=all.filter(t=>t.done).length;return <button key={c.id} className="gi-project" onClick={()=>choose(c.id)}><div className="gi-project-top"><div className="gi-icon-tile"><Icon size={24} strokeWidth={1.65}/></div><ChevronRight className="gi-arrow" size={17}/></div><h3>{c.name}</h3><div className="gi-count">{all.length-done} tasks left</div><div className="gi-progress" aria-hidden="true"><span style={{width:all.length?100*done/all.length+"%":"0%"}}/></div></button>})}</div>
          <details className="gi-objective"><summary>Your goals <ChevronRight size={15}/></summary><p>{state.workspace.profile.objective||"No goal description saved yet."}</p><button className="gi-text-button" onClick={openIntake}>Edit goals</button></details>
          <section className="gi-rights"><Landmark size={24} strokeWidth={1.5}/><div><p>“Public officers are the trustees and servants of the people and are at all times amenable to them.”</p><cite>Georgia Constitution · Article I, Section II, Paragraph I</cite></div></section>
        </>}
        {state&&view==="plan"&&<section className="gi-panel gi-strategy">
          <button className="gi-text-button" onClick={()=>setView("home")}><ArrowLeft size={15}/> Back to my plan</button>
          <div className="gi-panel-heading"><div><h2>Our plan</h2><p className="gi-sub">One step at a time. Keep proof of everything.</p></div></div>
          {GOVERNMENT_STEPS.map((step,i)=>({...step,icon:[ClipboardList,Mail,FileSearch,Scale,Send][i]!})).map((step,i)=><div className="gi-strategy-step" key={step.title}><div className="gi-icon-tile"><step.icon size={22}/></div><div><small>STEP {i+1}</small><h3>{step.title}</h3><p>{step.text}</p></div></div>)}
          <p className="gi-sub">This is the general approach, not a report of completed work. Rules and appeal rights differ by program. No application, appeal or complaint is sent automatically. For legal advice, contact a licensed attorney.</p>
          <div className="gi-form-actions"><button className="gi-button" onClick={()=>setView("context")}>Add an update</button><button className="gi-secondary" onClick={()=>setView("home")}>See my top priority</button></div>
        </section>}
        {state&&view==="calendar"&&<GovernmentCalendar tasks={tasks.map(t=>({...t,dueDate:effectiveDueDate(t)}))} onTask={(id,category)=>choose(category as Category,id)}/>}
        {state&&view==="news"&&<GovernmentNews feed={feed}/>}
        {state&&view==="project"&&<>
          <button className="gi-text-button" onClick={()=>{setView("home");setAdding(false);setMessage("");}}><ArrowLeft size={15}/> All projects</button>
          <div className="gi-heading" style={{marginTop:12}}><div><h2>{current.name}</h2><p>{openSelected} tasks left · {selected.length-openSelected} completed</p></div><button className="gi-button" onClick={()=>setAdding(v=>!v)}>{adding?"Close":"+ Add task"}</button></div>
          <section className="gi-panel">
            <div className="gi-panel-heading"><h2>Things to do</h2><span className="gi-sub">Tap a task for details</span></div>
            {adding&&<form onSubmit={e=>{e.preventDefault();setMessage("");addTask.mutate({category:active,title:taskTitle,detail:taskDetail,url:taskUrl,version:state.version});}}>
              <label className="gi-field">Task<input required maxLength={240} className="gi-input" value={taskTitle} onChange={e=>setTaskTitle(e.target.value)}/></label>
              <label className="gi-field">Details<textarea className="gi-input" maxLength={4000} rows={3} value={taskDetail} onChange={e=>setTaskDetail(e.target.value)}/></label>
              <label className="gi-field">Official source (optional)<input type="url" className="gi-input" value={taskUrl} onChange={e=>setTaskUrl(e.target.value)}/></label>
              <div className="gi-form-actions"><button className="gi-button" disabled={busy}>Save task</button></div>
            </form>}
            {!selected.length&&<p className="gi-empty">No tasks yet. Add one or update your goals.</p>}
            {selected.map(t=><div key={t.id} className={"gi-task"+(t.done?" gi-task-done":"")}><input type="checkbox" checked={t.done} disabled={busy} aria-label={"Complete "+t.title} onChange={e=>{setMessage("");toggle.mutate({id:t.id,done:e.target.checked,version:state.version});}}/><div className="gi-task-body"><details id={"gi-task-"+t.id}><summary><span>{t.title}<small className="gi-task-meta">{t.responsibility==="client"?"Your task":t.responsibility==="research"?"Research":"Not assigned"} · {statusLabel(t)}{!t.done&&priorityReason(t,today)?" · "+priorityReason(t,today):""}</small></span><ChevronRight className="gi-arrow" size={16}/></summary><p>{t.detail}</p>{t.url&&<a href={t.url} target="_blank" rel="noopener noreferrer">Official source <ArrowUpRight size={13}/></a>}{publicProgramReferences(t.title).map(ref=><div key={ref.url}><a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.label} <ArrowUpRight size={13}/></a></div>)}
              <form className="gi-task-planner" onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget);setMessage("");setTaskPlan.mutate({id:t.id,version:state.version,responsibility:fields.get("responsibility") as "client"|"research",priority:fields.get("priority") as "high"|"normal",stage:fields.get("stage") as "queued"|"ready"|"waiting"|"in_progress",dueDate:String(fields.get("dueDate")||"")||null});}}>
                <label>Who handles this?<select name="responsibility" defaultValue={t.responsibility??"research"}><option value="client">My action</option><option value="research">Turbo Response</option></select></label>
                <label>Priority<select name="priority" defaultValue={t.priority??"normal"}><option value="normal">Normal</option><option value="high">High</option></select></label>
                <label>Status<select name="stage" defaultValue={t.stage??"queued"}><option value="queued">Not started</option><option value="ready">Ready</option><option value="in_progress">In progress</option><option value="waiting">Waiting for a reply</option></select></label>
                <label>Due date<input type="date" name="dueDate" defaultValue={t.dueDate??""}/></label>
                <button className="gi-secondary" disabled={busy}>Save changes</button>
              </form>
              <details className="gi-application"><summary>Application & letters <ChevronRight className="gi-arrow" size={15}/></summary>
                <p className="gi-sub">Only enter dates and decisions you can confirm. This does not send an application or appeal.</p>
                <form className="gi-task-planner" onSubmit={e=>{
                  e.preventDefault();const fields=new FormData(e.currentTarget);
                  const val=(name:string)=>String(fields.get(name)||"").trim()||undefined;
                  saveApplication.mutate({id:t.id,version:state.version,application:{
                    status:fields.get("status") as typeof applicationStatuses[number][0],records:fields.get("records") as typeof recordStatuses[number][0],
                    submitted:val("submitted"),confirmation:val("confirmation"),decisionDate:val("decisionDate"),reason:val("reason"),appealDeadline:val("appealDeadline")
                  }});
                }}>
                  <label>Application status<select name="status" defaultValue={t.application?.status??"unknown"}>{applicationStatuses.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
                  <label>Date submitted<input type="date" name="submitted" defaultValue={t.application?.submitted??""}/></label>
                  <label>Confirmation or reference (optional)<input name="confirmation" maxLength={300} defaultValue={t.application?.confirmation??""}/></label>
                  <label>Date of decision<input type="date" name="decisionDate" defaultValue={t.application?.decisionDate??""}/></label>
                  <label>Reason given<input name="reason" maxLength={1500} defaultValue={t.application?.reason??""}/></label>
                  <label>Appeal deadline, if confirmed<input type="date" name="appealDeadline" defaultValue={t.application?.appealDeadline??""}/></label>
                  <label>Case records<select name="records" defaultValue={t.application?.records??"unknown"}>{recordStatuses.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
                  <button className="gi-secondary" disabled={busy}>Save application details</button>
                </form>
              </details>
            </details></div></div>)}
          </section>
        </>}
        {state&&view==="intake"&&<section className="gi-panel" style={{maxWidth:720}}>
          <div className="gi-panel-heading"><h2>My goals</h2></div><p className="gi-sub">Tell us what you want to accomplish.</p>
          <form onSubmit={e=>{e.preventDefault();setMessage("");saveProfile.mutate({profile,version:state.version});}}>
            <label className="gi-field">Where do you need assistance?<input maxLength={200} placeholder="City, county, state" className="gi-input" value={profile.location} onChange={e=>setProfile(p=>({...p,location:e.target.value}))}/></label>
            <label className="gi-field">Your main goals<textarea maxLength={4000} rows={4} className="gi-input" value={profile.objective} onChange={e=>setProfile(p=>({...p,objective:e.target.value}))}/></label>
            <div className="gi-field">What do you need help with?</div><div className="gi-goals">{categories.map(c=><label className="gi-goal" key={c.id}><input type="checkbox" checked={profile.goals.includes(c.id)} onChange={e=>setProfile(p=>({...p,goals:e.target.checked?[...p.goals,c.id]:p.goals.filter(g=>g!==c.id)}))}/>{c.name}</label>)}</div>
            {profile.goals.length>0&&<label className="gi-field">Most important goal<select className="gi-input" value={profile.goals[0]} onChange={e=>{const goal=e.target.value as Category;setProfile(p=>({...p,goals:[goal,...p.goals.filter(g=>g!==goal)]}));}}>{categories.filter(c=>profile.goals.includes(c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
            <details className="gi-intake-extra" open><summary>About you (optional)</summary><p className="gi-sub">These details help us narrow down programs. Leave anything you do not know or do not want to share blank. Do not enter passwords, Social Security numbers or bank details.</p>
              {intakeFields.map(([key,label])=><label className="gi-field" key={key}>{label}<input className="gi-input" maxLength={key==="county"||key==="monthlyIncome"?100:key==="employment"?200:key==="barriers"?1000:300} value={profile.intake?.[key]??""} onChange={e=>setProfile(p=>({...p,intake:{...p.intake,[key]:e.target.value||undefined}}))}/></label>)}
              <label className="gi-field">How many people in your household?<input type="number" min={1} max={30} className="gi-input" value={profile.intake?.householdSize??""} onChange={e=>setProfile(p=>({...p,intake:{...p.intake,householdSize:e.target.value?Number(e.target.value):undefined}}))}/></label>
              <label className="gi-field">When do you need help by?<input type="date" className="gi-input" value={profile.intake?.needsBy??""} onChange={e=>setProfile(p=>({...p,intake:{...p.intake,needsBy:e.target.value||undefined}}))}/></label>
            </details>
            <div className="gi-form-actions"><button className="gi-button" disabled={busy||!profile.goals.length}>Save goals</button></div><p className="gi-sub">We suggest programs to check. We still need to confirm if you qualify.</p>
          </form>
        </section>}
        {state&&view==="context"&&<>
          <section className="gi-panel" style={{maxWidth:720}}><div className="gi-panel-heading"><h2>Add update</h2></div><p className="gi-sub">Tell us what changed or ask a question. You can type or use your phone's microphone.</p>
            <label className="gi-field">What's on your mind?<textarea rows={5} maxLength={10000} className="gi-input" value={note} onChange={e=>setNote(e.target.value)} placeholder="What changed today?"/></label>
            <div className="gi-form-actions"><button className="gi-button" disabled={busy||!note.trim()} onClick={()=>{setMessage("");addNote.mutate({text:note,version:state.version});}}>Save update</button></div>
          </section><section className="gi-panel" style={{maxWidth:720}}><div className="gi-panel-heading"><h2>Your updates</h2><span className="gi-sub">{state.workspace.notes.length} notes</span></div>{!state.workspace.notes.length&&<p className="gi-sub">Nothing saved yet.</p>}{state.workspace.notes.map(n=><article key={n.id} className="gi-note"><span className="gi-sub">{new Date(n.createdAt).toLocaleDateString()} · Saved</span><p>{n.text}</p></article>)}</section>
        </>}
        <footer className="gi-footer"><ShieldCheck size={15}/><span>Your information is private. We help organize information, not give legal advice. Check whether you qualify before applying.</span></footer>
      </div>
    </main>
  </div>;
}
