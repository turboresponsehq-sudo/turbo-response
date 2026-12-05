import { useEffect, useRef, useState } from "react";
import { Building2, House, GraduationCap, Landmark, ArrowUpRight, ClipboardList, Plus, MessageSquare, ShieldCheck, ArrowLeft, LayoutDashboard, ChevronRight, LockKeyhole } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./GovernmentIntelligence.css";
import GovernmentVoice, { type VoicePage } from "./GovernmentVoice";
import { CivicSidebar, GovernmentCalendar, GovernmentNews, usePolicyNews } from "./GovernmentCivic";
import { buildPlan, localDate, priorityReason, rankTasks } from "./priorityPlan";

const categories = [
  {id:"housing",name:"Housing & assistance",icon:House,description:"Housing, benefits and move-in support"},
  {id:"business",name:"Business opportunities",icon:Building2,description:"Tax resources, funding and contracts"},
  {id:"education",name:"Education & employment",icon:GraduationCap,description:"Training, school and career resources"},
  {id:"accountability",name:"Public accountability",icon:Landmark,description:"Records, program rules and agency follow-up"},
] as const;
type Category = typeof categories[number]["id"];
type Profile = {location:string;objective:string;goals:Category[]};

export default function GovernmentIntelligence() {
  const utils=trpc.useUtils();
  const q=trpc.governmentIntelligence.get.useQuery(undefined,{retry:false,refetchOnWindowFocus:false,refetchOnMount:"always",gcTime:0});
  type State=NonNullable<typeof q.data>;
  const update=(result:Omit<State,"sourceConfigured">)=>{
    utils.governmentIntelligence.get.setData(undefined,old=>({...result,sourceConfigured:old?.sourceConfigured??false}));
  };
  const [view,setView]=useState<"home"|"intake"|"context"|"project"|"calendar"|"news">("home");
  const [active,setActive]=useState<Category>("housing");
  const [profile,setProfile]=useState<Profile>({location:"",objective:"",goals:[]});
  const [note,setNote]=useState("");
  const [taskTitle,setTaskTitle]=useState("");
  const [taskDetail,setTaskDetail]=useState("");
  const [taskUrl,setTaskUrl]=useState("");
  const [adding,setAdding]=useState(false);
  const [openTask,setOpenTask]=useState<string|null>(null);
  const [message,setMessage]=useState("");
  const onError=(error:{message:string})=>setMessage(error.message);
  const importPlan=trpc.governmentIntelligence.importPlan.useMutation({onSuccess:r=>{update(r);setMessage("");},onError});
  const saveProfile=trpc.governmentIntelligence.updateProfile.useMutation({onSuccess:r=>{update(r);setView("home");setMessage("Intake saved. Your selected projects now have research leads.");},onError});
  const toggle=trpc.governmentIntelligence.toggle.useMutation({onSuccess:r=>update(r),onError});
  const addNote=trpc.governmentIntelligence.addNote.useMutation({onSuccess:r=>{update(r);setNote("");setMessage("Context saved to your private workspace.");},onError});
  const addTask=trpc.governmentIntelligence.addTask.useMutation({onSuccess:r=>{update(r);setTaskTitle("");setTaskDetail("");setTaskUrl("");setAdding(false);},onError});
  const setTaskPlan=trpc.governmentIntelligence.setTaskPlan.useMutation({onSuccess:r=>{update(r);setMessage("");},onError});
  const busy=importPlan.isPending||saveProfile.isPending||toggle.isPending||addNote.isPending||addTask.isPending||setTaskPlan.isPending;
  const state=q.isSuccess && q.isFetchedAfterMount ? q.data : undefined;
  const attemptedImport=useRef(false);
  useEffect(()=>{
    if (state?.sourceConfigured && state.version===0 && !state.workspace.imported && !attemptedImport.current && !busy) {
      attemptedImport.current=true;
      importPlan.mutate();
    }
  },[state?.sourceConfigured,state?.version,state?.workspace.imported,busy,importPlan.mutate]);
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
    if(page==="intake"){openIntake();return;}
    if(page==="home"||page==="context"){setView(page);setMessage("");window.scrollTo({top:0,behavior:"auto"});return;}
    choose(page);
  };
  const draftVoice=(text:string)=>{
    const combined=note.trim()?note.trim()+"\n\n"+text:text;
    if(combined.length>10000)return false;
    setNote(combined);setView("context");setMessage("Voice draft ready. Review it, then tap Save context.");window.scrollTo({top:0,behavior:"auto"});return true;
  };
  const current=categories.find(c=>c.id===active)!;
  const focus=state?.workspace.profile.goals[0];
  const today=localDate();
  const plan=buildPlan(tasks,focus,today);
  const focusLabel=categories.find(c=>c.id===focus)?.name??"Choose your goal";
  const projectTasks=tasks.filter(t=>t.category===active);
  const selected=[...rankTasks(projectTasks,focus,today),...projectTasks.filter(t=>!t.done&&t.stage==="waiting"),...projectTasks.filter(t=>t.done)];
  const openSelected=selected.filter(t=>!t.done).length;
  const statusLabel=(t:typeof tasks[number])=>t.done?"Completed":t.stage==="waiting"?"Waiting for response":t.stage==="ready"?"Ready to act":t.stage==="in_progress"?"In progress":"Queued for review";
  const actionRow=(t:typeof tasks[number])=><button key={t.id} className="gi-action-row" onClick={()=>choose(t.category,t.id)}><div className="gi-next-copy"><strong>{t.title}</strong><span>{statusLabel(t)}{t.dueDate?" · Due "+t.dueDate:""}</span></div>{priorityReason(t,today)&&<span className="gi-priority">{priorityReason(t,today)}</span>}<ChevronRight className="gi-arrow" size={17}/></button>;
  const navItems=[{id:"home",label:"Overview",icon:LayoutDashboard,action:()=>{setView("home");setMessage("");}},{id:"intake",label:"My intake",icon:ClipboardList,action:openIntake},{id:"context",label:"Add context",icon:MessageSquare,action:()=>{setView("context");setMessage("");}}] as const;
  const nav=()=>navItems.map(n=><button key={n.id} className="gi-nav-button" aria-current={(view===n.id||(n.id==="home"&&view==="project"))?"page":undefined} onClick={n.action} disabled={n.id!=="home"&&!state}><n.icon size={19}/>{n.label}</button>);
  return <div className="gi-root">
    <aside className="gi-side">
      <div className="gi-brand"><ShieldCheck size={32} strokeWidth={1.6}/><div><strong>TURBO RESPONSE</strong><span>Government Intelligence</span></div></div>
      <nav aria-label="Workspace navigation">{nav()}</nav>
      {state&&<CivicSidebar onCalendar={()=>openCivic("calendar")} onNews={()=>openCivic("news")} feed={feed}/> }
      <div className="gi-side-bottom"><a href="/admin/command-center"><ArrowLeft size={15}/> Mission Control</a><div className="gi-secure"><LockKeyhole size={15}/> Secure workspace</div></div>
    </aside>
    <main className="gi-main">
      <header className="gi-top">
        <div className="gi-top-title"><Landmark size={25} strokeWidth={1.7}/><h1>Government Intelligence OS</h1></div>
        <div className="gi-top-actions">{state&&<GovernmentVoice onNavigate={navigateVoice} onDraft={draftVoice}/>}<div className="gi-private"><LockKeyhole size={14}/> Private workspace</div></div>
        <a className="gi-mobile-back" href="/admin/command-center" aria-label="Return to Mission Control"><ArrowLeft size={20}/></a>
      </header>
      <nav className="gi-mobile-nav" aria-label="Mobile workspace navigation">{nav()}</nav>
      {state&&<div className="gi-mobile-civic"><CivicSidebar onCalendar={()=>openCivic("calendar")} onNews={()=>openCivic("news")} feed={feed}/></div>}
      <div className="gi-content">
        {(q.isLoading||(!state&&!q.isError))&&<div className="gi-panel">Loading your secure workspace…</div>}
        {q.isError&&<div className="gi-panel"><h2>Workspace unavailable</h2><p className="gi-sub">{q.error.message}</p><div className="gi-form-actions"><button className="gi-secondary" onClick={()=>q.refetch()}>Retry</button></div></div>}
        {message&&<div role="status" className="gi-status"><span>{message}</span><button className="gi-text-button" onClick={()=>{setMessage("");q.refetch();}}>Refresh</button></div>}
        {state&&view==="home"&&<>
          <div className="gi-heading gi-welcome"><div><div className="gi-kicker">MY OPPORTUNITY PLAN</div><h2>Welcome to your workspace</h2><p>{plan.phase} · {count} of {tasks.length} actions complete</p></div><button className="gi-button" onClick={()=>setView("context")}><Plus size={16}/> Add context</button></div>
          {!state.workspace.imported&&state.sourceConfigured&&<div className="gi-status"><span>Load your saved assistance plan.</span><button className="gi-button" disabled={busy} onClick={()=>importPlan.mutate()}>{importPlan.isPending?"Importing…":"Import plan"}</button></div>}
          <section className="gi-start">
            <div className="gi-start-top"><span className="gi-start-label"><ClipboardList size={15}/> START HERE</span><span className="gi-start-focus">Focus: {focusLabel}</span></div>
            {plan.first?<><div className="gi-start-body"><div><p className="gi-start-reason">{priorityReason(plan.first,today)|| (plan.suggested?"Suggested for review":"Your next action")}</p><h3>{plan.first.title}</h3><p>{plan.suggested?"Confirm this research lead before deciding what to do.":"Review the instructions and complete your assigned action."}</p></div><div className="gi-start-actions"><button className="gi-start-button" onClick={()=>choose(plan.first!.category,plan.first!.id)}>Open action <ChevronRight size={16}/></button>{plan.suggested&&<button className="gi-start-secondary" disabled={busy} onClick={()=>{const t=plan.first!;setTaskPlan.mutate({id:t.id,version:state.version,responsibility:"client",priority:"high",stage:"queued",dueDate:t.dueDate??null});}}>Make this my priority</button>}</div></div></>:<div className="gi-start-body"><div><h3>{tasks.length?"No new actions ready":"Complete your intake"}</h3><p>{plan.waiting.length?"Check the projects waiting for a response.":"Update your goals or share new context."}</p></div><button className="gi-start-button" onClick={openIntake}>My intake <ChevronRight size={16}/></button></div>}
          </section>
          <div className="gi-responsibility-grid">
            <section className="gi-panel gi-lane">
              <div className="gi-panel-heading"><h2>What you need to do</h2><span className="gi-lane-count">{plan.client.length}</span></div>
              {plan.client.length?plan.client.slice(0,3).map(actionRow):<p className="gi-empty gi-lane-empty">No assigned actions yet. Review your suggested starting point.</p>}
              {plan.client.length>3&&<p className="gi-sub">Open your projects to see all assigned actions.</p>}
            </section>
            <section className="gi-panel gi-lane">
              <div className="gi-panel-heading"><h2>Turbo Response research queue</h2><span className="gi-lane-count">{plan.research.length}</span></div>
              {plan.research.length?plan.research.slice(0,2).map(actionRow):<p className="gi-empty gi-lane-empty">No open research items.</p>}
              <p className="gi-sub">{plan.waiting.length?plan.waiting.length+" waiting for a response. ":""}Queued items have not necessarily been researched.</p>
            </section>
          </div>
          <div className="gi-heading gi-project-heading"><div><h2>Your projects</h2><p>Open a project to see its full plan.</p></div><button className="gi-text-button" onClick={openIntake}>Update goals <ChevronRight size={15}/></button></div>
          <div className="gi-projects">{categories.map(c=>{const Icon=c.icon;const all=tasks.filter(t=>t.category===c.id);const done=all.filter(t=>t.done).length;return <button key={c.id} className="gi-project" onClick={()=>choose(c.id)}><div className="gi-project-top"><div className="gi-icon-tile"><Icon size={24} strokeWidth={1.65}/></div><ChevronRight className="gi-arrow" size={17}/></div><h3>{c.name}</h3><div className="gi-count">{all.length-done} open actions</div><div className="gi-progress" aria-hidden="true"><span style={{width:all.length?100*done/all.length+"%":"0%"}}/></div></button>})}</div>
          <details className="gi-objective"><summary>Your intake & overall goal <ChevronRight size={15}/></summary><p>{state.workspace.profile.objective||"No goal description saved yet."}</p><button className="gi-text-button" onClick={openIntake}>Edit intake</button></details>
          <section className="gi-rights"><Landmark size={24} strokeWidth={1.5}/><div><p>“Public officers are the trustees and servants of the people and are at all times amenable to them.”</p><cite>Georgia Constitution · Article I, Section II, Paragraph I</cite></div></section>
        </>}
        {state&&view==="calendar"&&<GovernmentCalendar tasks={tasks} onTask={(id,category)=>choose(category as Category,id)}/>}
        {state&&view==="news"&&<GovernmentNews feed={feed}/>}
        {state&&view==="project"&&<>
          <button className="gi-text-button" onClick={()=>{setView("home");setAdding(false);setMessage("");}}><ArrowLeft size={15}/> All projects</button>
          <div className="gi-heading" style={{marginTop:12}}><div><h2>{current.name}</h2><p>{openSelected} open actions · {selected.length-openSelected} completed</p></div><button className="gi-button" onClick={()=>setAdding(v=>!v)}>{adding?"Close":"+ Add action"}</button></div>
          <section className="gi-panel">
            <div className="gi-panel-heading"><h2>Action plan</h2><span className="gi-sub">Tap an action for details</span></div>
            {adding&&<form onSubmit={e=>{e.preventDefault();setMessage("");addTask.mutate({category:active,title:taskTitle,detail:taskDetail,url:taskUrl,version:state.version});}}>
              <label className="gi-field">Action<input required maxLength={240} className="gi-input" value={taskTitle} onChange={e=>setTaskTitle(e.target.value)}/></label>
              <label className="gi-field">Details<textarea className="gi-input" maxLength={4000} rows={3} value={taskDetail} onChange={e=>setTaskDetail(e.target.value)}/></label>
              <label className="gi-field">Official source (optional)<input type="url" className="gi-input" value={taskUrl} onChange={e=>setTaskUrl(e.target.value)}/></label>
              <div className="gi-form-actions"><button className="gi-button" disabled={busy}>Save action</button></div>
            </form>}
            {!selected.length&&<p className="gi-empty">No actions yet. Add an action or update your intake.</p>}
            {selected.map(t=><div key={t.id} className={"gi-task"+(t.done?" gi-task-done":"")}><input type="checkbox" checked={t.done} disabled={busy} aria-label={"Complete "+t.title} onChange={e=>{setMessage("");toggle.mutate({id:t.id,done:e.target.checked,version:state.version});}}/><div className="gi-task-body"><details id={"gi-task-"+t.id}><summary><span>{t.title}<small className="gi-task-meta">{t.responsibility==="client"?"Your action":t.responsibility==="research"?"Research":"Not yet assigned"} · {statusLabel(t)}{!t.done&&priorityReason(t,today)?" · "+priorityReason(t,today):""}</small></span><ChevronRight className="gi-arrow" size={16}/></summary><p>{t.detail}</p>{t.url&&<a href={t.url} target="_blank" rel="noopener noreferrer">Official source <ArrowUpRight size={13}/></a>}
              <form className="gi-task-planner" onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget);setMessage("");setTaskPlan.mutate({id:t.id,version:state.version,responsibility:fields.get("responsibility") as "client"|"research",priority:fields.get("priority") as "high"|"normal",stage:fields.get("stage") as "queued"|"ready"|"waiting"|"in_progress",dueDate:String(fields.get("dueDate")||"")||null});}}>
                <label>Responsibility<select name="responsibility" defaultValue={t.responsibility??"research"}><option value="client">My action</option><option value="research">Research / review</option></select></label>
                <label>Priority<select name="priority" defaultValue={t.priority??"normal"}><option value="normal">Normal</option><option value="high">High</option></select></label>
                <label>Status<select name="stage" defaultValue={t.stage??"queued"}><option value="queued">Queued</option><option value="ready">Ready to act</option><option value="in_progress">In progress</option><option value="waiting">Waiting for response</option></select></label>
                <label>Due date<input type="date" name="dueDate" defaultValue={t.dueDate??""}/></label>
                <button className="gi-secondary" disabled={busy}>Save action plan</button>
              </form>
            </details></div></div>)}
          </section>
        </>}
        {state&&view==="intake"&&<section className="gi-panel" style={{maxWidth:720}}>
          <div className="gi-panel-heading"><h2>My intake</h2></div><p className="gi-sub">Tell us what you want to accomplish.</p>
          <form onSubmit={e=>{e.preventDefault();setMessage("");saveProfile.mutate({profile,version:state.version});}}>
            <label className="gi-field">Where do you need assistance?<input maxLength={200} placeholder="City, county, state" className="gi-input" value={profile.location} onChange={e=>setProfile(p=>({...p,location:e.target.value}))}/></label>
            <label className="gi-field">Your main goals<textarea maxLength={4000} rows={4} className="gi-input" value={profile.objective} onChange={e=>setProfile(p=>({...p,objective:e.target.value}))}/></label>
            <div className="gi-field">Areas of focus</div><div className="gi-goals">{categories.map(c=><label className="gi-goal" key={c.id}><input type="checkbox" checked={profile.goals.includes(c.id)} onChange={e=>setProfile(p=>({...p,goals:e.target.checked?[...p.goals,c.id]:p.goals.filter(g=>g!==c.id)}))}/>{c.name}</label>)}</div>
            {profile.goals.length>0&&<label className="gi-field">Primary focus<select className="gi-input" value={profile.goals[0]} onChange={e=>{const goal=e.target.value as Category;setProfile(p=>({...p,goals:[goal,...p.goals.filter(g=>g!==goal)]}));}}>{categories.filter(c=>profile.goals.includes(c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
            <div className="gi-form-actions"><button className="gi-button" disabled={busy||!profile.goals.length}>Save intake</button></div><p className="gi-sub">Initial matching uses curated research leads, not an eligibility determination.</p>
          </form>
        </section>}
        {state&&view==="context"&&<>
          <section className="gi-panel" style={{maxWidth:720}}><div className="gi-panel-heading"><h2>Add context</h2></div><p className="gi-sub">New goals, circumstances or questions. Use your keyboard's dictation if you prefer speaking.</p>
            <label className="gi-field">What's on your mind?<textarea rows={5} maxLength={10000} className="gi-input" value={note} onChange={e=>setNote(e.target.value)} placeholder="What changed today?"/></label>
            <div className="gi-form-actions"><button className="gi-button" disabled={busy||!note.trim()} onClick={()=>{setMessage("");addNote.mutate({text:note,version:state.version});}}>Save context</button></div>
          </section><section className="gi-panel" style={{maxWidth:720}}><div className="gi-panel-heading"><h2>Context inbox</h2><span className="gi-sub">{state.workspace.notes.length} notes</span></div>{!state.workspace.notes.length&&<p className="gi-sub">Nothing saved yet.</p>}{state.workspace.notes.map(n=><article key={n.id} className="gi-note"><span className="gi-sub">{new Date(n.createdAt).toLocaleDateString()} · Saved for review</span><p>{n.text}</p></article>)}</section>
        </>}
        <footer className="gi-footer"><ShieldCheck size={15}/><span>Private workspace. Public information and administrative organization, not legal advice. Verify eligibility before applying.</span></footer>
      </div>
    </main>
  </div>;
}
