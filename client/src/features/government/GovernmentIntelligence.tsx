import { useEffect, useRef, useState } from "react";
import { Building2, House, GraduationCap, Landmark, ArrowUpRight, ClipboardList, Plus, MessageSquare, ShieldCheck, ArrowLeft, LayoutDashboard, ChevronRight, LockKeyhole, ArrowRight } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./GovernmentIntelligence.css";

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
  const [view,setView]=useState<"home"|"intake"|"context"|"project">("home");
  const [active,setActive]=useState<Category>("housing");
  const [profile,setProfile]=useState<Profile>({location:"",objective:"",goals:[]});
  const [note,setNote]=useState("");
  const [taskTitle,setTaskTitle]=useState("");
  const [taskDetail,setTaskDetail]=useState("");
  const [taskUrl,setTaskUrl]=useState("");
  const [adding,setAdding]=useState(false);
  const [message,setMessage]=useState("");
  const onError=(error:{message:string})=>setMessage(error.message);
  const importPlan=trpc.governmentIntelligence.importPlan.useMutation({onSuccess:r=>{update(r);setMessage("");},onError});
  const saveProfile=trpc.governmentIntelligence.updateProfile.useMutation({onSuccess:r=>{update(r);setView("home");setMessage("Intake saved. Your selected projects now have research leads.");},onError});
  const toggle=trpc.governmentIntelligence.toggle.useMutation({onSuccess:r=>update(r),onError});
  const addNote=trpc.governmentIntelligence.addNote.useMutation({onSuccess:r=>{update(r);setNote("");setMessage("Context saved to your private workspace.");},onError});
  const addTask=trpc.governmentIntelligence.addTask.useMutation({onSuccess:r=>{update(r);setTaskTitle("");setTaskDetail("");setTaskUrl("");setAdding(false);},onError});
  const busy=importPlan.isPending||saveProfile.isPending||toggle.isPending||addNote.isPending||addTask.isPending;
  const state=q.isSuccess && q.isFetchedAfterMount ? q.data : undefined;
  const attemptedImport=useRef(false);
  useEffect(()=>{
    if (state?.sourceConfigured && state.version===0 && !state.workspace.imported && !attemptedImport.current && !busy) {
      attemptedImport.current=true;
      importPlan.mutate();
    }
  },[state?.sourceConfigured,state?.version,state?.workspace.imported,busy,importPlan.mutate]);
  const tasks=state?.workspace.tasks??[];
  const count=tasks.filter(t=>t.done).length;
  const openIntake=()=>{if(state)setProfile({...state.workspace.profile,goals:[...state.workspace.profile.goals]});setView("intake");setMessage("");};
  const choose=(c:Category)=>{setActive(c);setView("project");setAdding(false);setMessage("");};

  const current=categories.find(c=>c.id===active)!;
  const selected=tasks.filter(t=>t.category===active);
  const openSelected=selected.filter(t=>!t.done).length;
  const next=categories.map(c=>tasks.find(t=>t.category===c.id&&!t.done)).filter((t):t is NonNullable<typeof t>=>Boolean(t)).slice(0,3);
  const navItems=[{id:"home",label:"Overview",icon:LayoutDashboard,action:()=>{setView("home");setMessage("");}},{id:"intake",label:"My intake",icon:ClipboardList,action:openIntake},{id:"context",label:"Add context",icon:MessageSquare,action:()=>{setView("context");setMessage("");}}] as const;
  const nav=()=>navItems.map(n=><button key={n.id} className="gi-nav-button" aria-current={(view===n.id||(n.id==="home"&&view==="project"))?"page":undefined} onClick={n.action} disabled={n.id!=="home"&&!state}><n.icon size={19}/>{n.label}</button>);
  return <div className="gi-root">
    <aside className="gi-side">
      <div className="gi-brand"><ShieldCheck size={32} strokeWidth={1.6}/><div><strong>TURBO RESPONSE</strong><span>Government Intelligence</span></div></div>
      <nav aria-label="Workspace navigation">{nav()}</nav>
      <div className="gi-side-bottom"><a href="/admin/command-center"><ArrowLeft size={15}/> Mission Control</a><div className="gi-secure"><LockKeyhole size={15}/> Secure workspace</div></div>
    </aside>
    <main className="gi-main">
      <header className="gi-top">
        <div className="gi-top-title"><Landmark size={25} strokeWidth={1.7}/><h1>Government Intelligence OS</h1></div>
        <div className="gi-private"><LockKeyhole size={14}/> Private workspace</div>
        <a className="gi-mobile-back" href="/admin/command-center" aria-label="Return to Mission Control"><ArrowLeft size={20}/></a>
      </header>
      <nav className="gi-mobile-nav" aria-label="Mobile workspace navigation">{nav()}</nav>
      <div className="gi-content">
        {(q.isLoading||(!state&&!q.isError))&&<div className="gi-panel">Loading your secure workspace…</div>}
        {q.isError&&<div className="gi-panel"><h2>Workspace unavailable</h2><p className="gi-sub">{q.error.message}</p><div className="gi-form-actions"><button className="gi-secondary" onClick={()=>q.refetch()}>Retry</button></div></div>}
        {message&&<div role="status" className="gi-status"><span>{message}</span><button className="gi-text-button" onClick={()=>{setMessage("");q.refetch();}}>Refresh</button></div>}
        {state&&view==="home"&&<>
          <section className="gi-hero">
            <Landmark className="gi-hero-art" strokeWidth={.65} aria-hidden="true"/>
            <div className="gi-hero-copy"><p className="gi-eyebrow">CONSTITUTIONAL PRINCIPLE · GEORGIA</p><blockquote>“Public officers are the trustees and servants of the people and are at all times amenable to them.”</blockquote><cite>Georgia Constitution · Article I, Section II, Paragraph I</cite></div>
          </section>
          <div className="gi-heading"><div><h2>My opportunity plan</h2><p>{tasks.length-count} open actions · {count} completed</p></div><button className="gi-button" onClick={()=>setView("context")}><Plus size={16}/> Add context</button></div>
          {!state.workspace.imported&&state.sourceConfigured&&<div className="gi-status"><span>Load your saved assistance plan.</span><button className="gi-button" disabled={busy} onClick={()=>importPlan.mutate()}>{importPlan.isPending?"Importing…":"Import plan"}</button></div>}
          <div className="gi-projects">{categories.map(c=>{const Icon=c.icon;const all=tasks.filter(t=>t.category===c.id);const done=all.filter(t=>t.done).length;return <button key={c.id} className="gi-project" onClick={()=>choose(c.id)}><div className="gi-project-top"><div className="gi-icon-tile"><Icon size={24} strokeWidth={1.65}/></div><ChevronRight className="gi-arrow" size={17}/></div><h3>{c.name}</h3><div className="gi-count">{all.length-done} open actions</div><div className="gi-progress" aria-hidden="true"><span style={{width:all.length?100*done/all.length+"%":"0%"}}/></div></button>})}</div>
          <section className="gi-panel">
            <div className="gi-panel-heading"><h2>Next actions</h2><span className="gi-sub">Your starting points</span></div>
            {next.length===0&&<div className="gi-empty">Complete your intake to find research leads.</div>}
            {next.map(t=><div className="gi-next-row" key={t.id}><button onClick={()=>choose(t.category)}><div className="gi-next-copy"><strong>{t.title}</strong><span>{categories.find(c=>c.id===t.category)?.name}</span></div><ChevronRight className="gi-arrow" size={18}/></button></div>)}
          </section>
          <div className="gi-quick"><button className="gi-quick-button" onClick={openIntake}><span className="gi-icon-tile"><ClipboardList size={22}/></span><div><strong>My intake</strong><small>Update your goals</small></div><ArrowRight className="gi-arrow" size={16}/></button><button className="gi-quick-button" onClick={()=>setView("context")}><span className="gi-icon-tile"><MessageSquare size={22}/></span><div><strong>Context inbox</strong><small>{state.workspace.notes.length} saved notes</small></div><ArrowRight className="gi-arrow" size={16}/></button></div>
        </>}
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
            {selected.map(t=><div key={t.id} className={"gi-task"+(t.done?" gi-task-done":"")}><input type="checkbox" checked={t.done} disabled={busy} aria-label={"Complete "+t.title} onChange={e=>{setMessage("");toggle.mutate({id:t.id,done:e.target.checked,version:state.version});}}/><div className="gi-task-body"><details><summary>{t.title}<ChevronRight className="gi-arrow" size={16}/></summary><p>{t.detail}</p>{t.url&&<a href={t.url} target="_blank" rel="noopener noreferrer">Official source <ArrowUpRight size={13}/></a>}<p>{t.done?"Completed":"Research and verification needed"}</p></details></div></div>)}
          </section>
        </>}
        {state&&view==="intake"&&<section className="gi-panel" style={{maxWidth:720}}>
          <div className="gi-panel-heading"><h2>My intake</h2></div><p className="gi-sub">Tell us what you want to accomplish.</p>
          <form onSubmit={e=>{e.preventDefault();setMessage("");saveProfile.mutate({profile,version:state.version});}}>
            <label className="gi-field">Where do you need assistance?<input maxLength={200} placeholder="City, county, state" className="gi-input" value={profile.location} onChange={e=>setProfile(p=>({...p,location:e.target.value}))}/></label>
            <label className="gi-field">Your main goals<textarea maxLength={4000} rows={4} className="gi-input" value={profile.objective} onChange={e=>setProfile(p=>({...p,objective:e.target.value}))}/></label>
            <div className="gi-field">Areas of focus</div><div className="gi-goals">{categories.map(c=><label className="gi-goal" key={c.id}><input type="checkbox" checked={profile.goals.includes(c.id)} onChange={e=>setProfile(p=>({...p,goals:e.target.checked?[...p.goals,c.id]:p.goals.filter(g=>g!==c.id)}))}/>{c.name}</label>)}</div>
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
