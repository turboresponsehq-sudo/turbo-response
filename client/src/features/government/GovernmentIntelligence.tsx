import { useEffect, useRef, useState } from "react";
import { Building2, House, GraduationCap, Landmark, ArrowUpRight, ClipboardList, Plus, MessageSquare, ShieldCheck, ArrowLeft } from "lucide-react";
import { trpc } from "@/lib/trpc";

const categories = [
  {id:"housing",name:"Housing & assistance",icon:House,description:"Housing, benefits and move-in support"},
  {id:"business",name:"Business opportunities",icon:Building2,description:"Tax resources, funding and contracts"},
  {id:"education",name:"Education & employment",icon:GraduationCap,description:"Training, school and career resources"},
  {id:"accountability",name:"Public accountability",icon:Landmark,description:"Records, program rules and agency follow-up"},
] as const;
type Category = typeof categories[number]["id"];
type Profile = {location:string;objective:string;goals:Category[]};
const panel="rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const primary="rounded-lg bg-[#102640] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1e3d60] disabled:opacity-50";
const secondary="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-[#102640] hover:bg-slate-50 disabled:opacity-50";
const field="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900";
const title="text-lg font-bold text-[#102640]";

export default function GovernmentIntelligence() {
  const utils=trpc.useUtils();
  const q=trpc.governmentIntelligence.get.useQuery(undefined,{retry:false,refetchOnWindowFocus:false,refetchOnMount:"always",gcTime:0});
  type State=NonNullable<typeof q.data>;
  const update=(result:Omit<State,"sourceConfigured">)=>{
    utils.governmentIntelligence.get.setData(undefined,old=>({...result,sourceConfigured:old?.sourceConfigured??false}));
  };
  const [view,setView]=useState<"home"|"intake"|"context">("home");
  const [active,setActive]=useState<Category>("housing");
  const [profile,setProfile]=useState<Profile>({location:"",objective:"",goals:[]});
  const [note,setNote]=useState("");
  const [taskTitle,setTaskTitle]=useState("");
  const [taskDetail,setTaskDetail]=useState("");
  const [taskUrl,setTaskUrl]=useState("");
  const [adding,setAdding]=useState(false);
  const [message,setMessage]=useState("");
  const onError=(error:{message:string})=>setMessage(error.message);
  const importPlan=trpc.governmentIntelligence.importPlan.useMutation({onSuccess:r=>{update(r);setMessage("Saved plan imported. Review eligibility and availability before applying.");},onError});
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
  const choose=(c:Category)=>{setActive(c);setView("home");setAdding(false);setMessage("");};

  return <main className="min-h-screen bg-[#f4f6f9] text-slate-800">
    <header className="bg-[#102640] text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-5">
        <div><div className="text-[10px] font-semibold tracking-[.2em] text-slate-300">TURBO RESPONSE • PROTECT</div>
          <h1 className="mt-1 text-xl font-bold sm:text-2xl">Government Intelligence OS</h1></div>
        <a href="/admin/command-center" className="inline-flex items-center gap-2 rounded-lg border border-slate-500 px-3 py-2 text-xs text-white"><ArrowLeft size={15}/> Mission Control</a>
      </div>
    </header>
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8">
      <nav aria-label="Workspace navigation" className="mb-5 flex flex-wrap gap-2">
        <button className={view==="home"?primary:secondary} onClick={()=>setView("home")}>My workspace</button>
        <button className={view==="intake"?primary:secondary} onClick={openIntake} disabled={!state}>My intake</button>
        <button className={view==="context"?primary:secondary} onClick={()=>setView("context")} disabled={!state}>Add context</button>
      </nav>
      {q.isLoading && <div className={panel}>Loading your secure workspace…</div>}
      {q.isError && <div className={panel}><h2 className={title}>Workspace unavailable</h2><p className="my-3 text-sm">{q.error.message}</p><button className={secondary} onClick={()=>q.refetch()}>Retry</button></div>}
      {message && <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white p-3 text-sm"><span>{message}</span><button className="text-xs font-semibold" onClick={()=>{setMessage("");q.refetch();}}>Refresh</button></div>}
      {state && view==="home" && <>
        <section className="relative mb-5 overflow-hidden rounded-xl bg-[#102640] px-6 py-6 text-white sm:px-8">
          <Landmark className="pointer-events-none absolute -right-5 -bottom-12 h-64 w-64 opacity-10" strokeWidth={0.7}/>
          <div className="relative max-w-2xl"><div className="mb-2 text-[11px] font-semibold tracking-widest text-slate-300">KNOW YOUR RIGHTS</div>
            <p className="font-serif text-xl italic leading-relaxed sm:text-2xl">“Public officers are the trustees and servants of the people and are at all times amenable to them.”</p>
            <p className="mt-2 text-xs text-slate-300">Georgia Constitution, Art. I, Sec. II, Para. I</p>
          </div>
        </section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-2xl font-bold text-[#102640]">My opportunity plan</h2><p className="text-sm text-slate-600">{tasks.length-count} open actions · {count} completed</p></div>
          <button className={primary} onClick={()=>setView("context")}><span className="inline-flex items-center gap-2"><Plus size={17}/> Add context</span></button>
        </div>
        {!state.workspace.imported && state.sourceConfigured && <div className={panel+" mb-4 flex flex-wrap items-center justify-between gap-3"}><div><strong>Load your saved assistance plan</strong><p className="text-sm text-slate-600">Load your existing research and priorities into your account.</p></div><button disabled={busy} className={primary} onClick={()=>{setMessage("");importPlan.mutate();}}>{importPlan.isPending?"Importing…":"Import my plan"}</button></div>}
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {categories.map(c=>{const Icon=c.icon;const mine=tasks.filter(t=>t.category===c.id);const done=mine.filter(t=>t.done).length;return <button key={c.id} aria-pressed={active===c.id} onClick={()=>choose(c.id)} className={"min-w-0 rounded-xl border p-4 text-left shadow-sm transition "+(active===c.id?"border-[#102640] bg-[#102640] text-white":"border-slate-200 bg-white text-[#102640]")}>
            <Icon size={30} strokeWidth={1.6} className={active===c.id?"text-white":"text-[#16776e]"}/><h3 className="mt-3 text-sm font-bold sm:text-base">{c.name}</h3><p className={"mt-1 text-xs "+(active===c.id?"text-slate-300":"text-slate-500")}>{mine.length-done} open actions</p>
            <div className={"mt-3 h-1.5 rounded-full "+(active===c.id?"bg-slate-600":"bg-slate-200")}><div className="h-1.5 rounded-full bg-[#46a89d]" style={{width:mine.length?100*done/mine.length+"%":"0%"}}/></div>
          </button>})}
        </div>
        <section className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className={title}>{categories.find(c=>c.id===active)?.name}</h2><p className="text-sm text-slate-500">{categories.find(c=>c.id===active)?.description}</p></div>
          <button className={secondary} onClick={()=>setAdding(v=>!v)}>{adding?"Close":"+ Add action"}</button></div>
          {adding&&<form className="mt-4 space-y-3 rounded-lg border border-slate-200 p-3" onSubmit={e=>{e.preventDefault();setMessage("");addTask.mutate({category:active,title:taskTitle,detail:taskDetail,url:taskUrl,version:state.version});}}>
            <label className="block text-sm font-medium">Action<input required maxLength={240} className={field} value={taskTitle} onChange={e=>setTaskTitle(e.target.value)}/></label>
            <label className="block text-sm font-medium">Details<textarea className={field} maxLength={4000} value={taskDetail} onChange={e=>setTaskDetail(e.target.value)}/></label>
            <label className="block text-sm font-medium">Official source (optional)<input type="url" className={field} value={taskUrl} onChange={e=>setTaskUrl(e.target.value)}/></label><button className={primary} disabled={busy}>Save action</button>
          </form>}
          {!tasks.some(t=>t.category===active)&&<div className="my-6 text-center text-sm text-slate-600"><ClipboardList className="mx-auto mb-2 text-slate-400" size={30}/>No actions yet. Import your plan or complete intake.<div className="mt-3"><button className={secondary} onClick={openIntake}>Open intake</button></div></div>}
          <div className="mt-3 divide-y divide-slate-200">{tasks.filter(t=>t.category===active).map(t=><div key={t.id} className="flex items-start gap-3 py-4">
            <input aria-label={"Complete "+t.title} type="checkbox" checked={t.done} disabled={busy} className="mt-1 h-5 w-5 shrink-0 accent-[#16776e]" onChange={e=>{setMessage("");toggle.mutate({id:t.id,done:e.target.checked,version:state.version});}}/>
            <div className="min-w-0 flex-1"><div className={"break-words font-semibold "+(t.done?"text-slate-500 line-through":"text-[#102640]")}>{t.title}</div><p className="mt-1 break-words text-sm leading-relaxed text-slate-600">{t.detail}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3"><span className="text-xs font-medium text-slate-500">{t.done?"Completed":"Research / verify"}</span>{t.url&&<a href={t.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#16776e]">Source <ArrowUpRight size={12}/></a>}</div></div>
          </div>)}</div>
        </section>
      </>}
      {state&&view==="intake"&&<section className={panel+" max-w-3xl"}>
        <h2 className={title}>My intake</h2><p className="mb-5 mt-1 text-sm text-slate-600">Start with your goals. We organize research leads around what matters to you.</p>
        <form onSubmit={e=>{e.preventDefault();setMessage("");saveProfile.mutate({profile,version:state.version});}} className="space-y-5">
          <label className="block text-sm font-semibold">Where do you live or need assistance?<input maxLength={200} placeholder="City, county, state" className={field} value={profile.location} onChange={e=>setProfile(p=>({...p,location:e.target.value}))}/></label>
          <label className="block text-sm font-semibold">What are you trying to accomplish?<textarea maxLength={4000} rows={4} className={field} value={profile.objective} onChange={e=>setProfile(p=>({...p,objective:e.target.value}))}/></label>
          <div><div className="mb-2 text-sm font-semibold">Choose your areas of focus</div><div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{categories.map(c=><label key={c.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#16776e]" checked={profile.goals.includes(c.id)} onChange={e=>setProfile(p=>({...p,goals:e.target.checked?[...p.goals,c.id]:p.goals.filter(g=>g!==c.id)}))}/>{c.name}</label>)}</div></div>
          <button className={primary} disabled={busy||!profile.goals.length}>Save intake and find starting points</button>
          <p className="text-xs text-slate-500">The initial matching uses a curated resource list, not an eligibility determination.</p>
        </form>
      </section>}
      {state&&view==="context"&&<section className={panel+" max-w-3xl"}>
        <h2 className={title}>Add new context</h2><p className="mb-4 mt-1 text-sm text-slate-600">New goals, circumstances, discoveries, or questions. Use your device's keyboard dictation if you prefer speaking.</p>
        <textarea rows={5} maxLength={10000} className={field} value={note} onChange={e=>setNote(e.target.value)} placeholder="What changed today?"/>
        <button className={primary+" mt-3"} disabled={busy||!note.trim()} onClick={()=>{setMessage("");addNote.mutate({text:note,version:state.version});}}>Save to context inbox</button>
        <div className="mt-6 border-t border-slate-200 pt-4"><h3 className="mb-2 font-bold text-[#102640]">Context inbox</h3>{!state.workspace.notes.length&&<p className="text-sm text-slate-500">No context saved yet.</p>}{state.workspace.notes.map(n=><article key={n.id} className="border-b border-slate-200 py-3"><div className="flex items-center gap-2 text-xs text-slate-500"><MessageSquare size={13}/>{new Date(n.createdAt).toLocaleDateString()} · Saved for review</div><p className="mt-1 whitespace-pre-wrap break-words text-sm">{n.text}</p></article>)}</div>
      </section>}
      <footer className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><ShieldCheck className="shrink-0" size={16}/><span>Private owner workspace. Educational public information and administrative organization only; not legal advice. Research leads are not verified eligibility, benefits, or completed applications. No external submission is automatic.</span></footer>
    </div>
  </main>;
}
