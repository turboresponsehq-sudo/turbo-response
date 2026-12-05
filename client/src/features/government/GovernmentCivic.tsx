import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ArrowUpRight, Newspaper } from "lucide-react";
import { localDate } from "./priorityPlan";

type Level="Federal"|"Georgia"|"Local"|"My deadlines";
type Event={id:string;date:string;title:string;level:Level;purpose:string;impact:string;url?:string;time?:string;status:string};
type News={id:string;date:string;title:string;source:string;url:string;type:string;summary?:string};
const east="https://eastpointga.gov/meetings-agendas-and-minutes-2/";
const atl="https://citycouncil.atlantaga.gov/council-members/advanced-components/custom-pages/custom-documents-images-calendar/-item-5040/-toggle-allupcoming/-folder-215/-npage-4";
const dcaComment="https://dca.georgia.gov/public-notice/2026-12-01/notice-public-comment-2026-lihtc-and-home-compliance-manual-draft";
export const milestones:Event[]=[
{id:"atl-dec7",date:"2026-12-07",title:"Atlanta City Council",level:"Local",time:"1:00 PM ET",status:"Published schedule",purpose:"Full council considers city legislation and spending.",impact:"Track housing, public services and local funding decisions.",url:atl},
{id:"ep-dec7",date:"2026-12-07",title:"East Point City Council",level:"Local",time:"6:30 PM ET",status:"Published schedule",purpose:"Regular council meeting.",impact:"Follow local policy, public spending and constituent concerns.",url:east},
{id:"ghfa-dec8",date:"2026-12-08",title:"Georgia Housing Finance Authority hearing",level:"Georgia",time:"10:00 AM ET",status:"Official notice",purpose:"Public hearing convened by the state housing finance authority.",impact:"Monitor affordable housing finance and the official hearing notice.",url:"https://dca.georgia.gov/public-notice/2026-11-30/ghfa-hearing-december-8"},
{id:"shtf-dec9",date:"2026-12-09",title:"State Housing Trust Fund commission",level:"Georgia",time:"1:30 PM ET",status:"Official notice",purpose:"Commission meeting on homelessness assistance.",impact:"Follow state housing support and program decisions.",url:"https://dca.georgia.gov/events/2026-12-09/shtf-meeting-december-9"},
{id:"ep-dec14",date:"2026-12-14",title:"East Point council work session",level:"Local",time:"6:30 PM ET",status:"Published schedule",purpose:"Council reviews issues and proposed actions.",impact:"Track proposals before council votes.",url:east},
{id:"ep-dec21",date:"2026-12-21",title:"East Point City Council",level:"Local",time:"6:30 PM ET",status:"Published schedule",purpose:"Regular council meeting.",impact:"Follow local decisions and public comment procedures.",url:east},
{id:"congress",date:"2027-01-03",title:"120th Congress begins",level:"Federal",status:"Constitutional term start",purpose:"New two-year congressional term begins; sitting date may differ.",impact:"Track new bills, funding priorities and federal oversight.",url:"https://www.govinfo.gov/content/pkg/HMAN-118/html/HMAN-118-pg113.htm"},
{id:"ga-session",date:"2027-01-11",title:"Georgia General Assembly convenes",level:"Georgia",status:"Constitutional schedule",purpose:"Annual state legislative session begins, unless otherwise provided by law.",impact:"Watch housing, business, education and assistance legislation.",url:"https://www.legis.ga.gov/"},
{id:"ga-comment",date:"2027-01-30",title:"Affordable housing compliance comments due",level:"Georgia",time:"5:00 PM ET",status:"Official deadline",purpose:"Public comments on the draft LIHTC and HOME compliance manual close.",impact:"Review proposed affordable housing compliance guidance.",url:dcaComment},
{id:"fed-budget",date:"2027-02-01",title:"Federal budget submission deadline",level:"Federal",status:"Statutory deadline",purpose:"President submits proposed spending for the next fiscal year.",impact:"Identify proposed investments; a proposal is not enacted funding.",url:"https://uscode.house.gov/us/usc/119-136/t31/s1105/"},
{id:"budget-resolution",date:"2027-04-15",title:"Congressional budget resolution target",level:"Federal",status:"Statutory target",purpose:"Congress targets agreement on its budget framework.",impact:"Watch funding priorities before appropriations decisions.",url:"https://uscode.house.gov/us/usc/119-138/t2/s632/"},
{id:"ga-fy",date:"2027-07-01",title:"Georgia fiscal year begins",level:"Georgia",status:"Fiscal milestone",purpose:"New annual state budget period starts.",impact:"Review enacted agency budgets and program allocations.",url:"https://opb.georgia.gov/budget-information/budget-process"},
{id:"fed-fy",date:"2027-10-01",title:"Federal fiscal year begins",level:"Federal",status:"Fiscal milestone",purpose:"New federal budget year begins.",impact:"Monitor appropriations, grants and contracts; availability depends on enacted funding.",url:"https://uscode.house.gov/us/usc/119-136/t2/s631/"},
];
const stateNews:News[]=[
{id:"planfirst",date:"2026-12-02",title:"Five communities awarded PlanFirst designation",source:"Georgia DCA",type:"Community development",url:"https://dca.georgia.gov/press-releases/2026-12-02/five-communities-awarded-2027-2029-planfirst-designation",summary:"Designated communities may receive incentives on qualifying housing funding applications."},
{id:"manual",date:"2026-12-01",title:"Draft affordable housing compliance manual open for comment",source:"Georgia DCA",type:"Public comment",url:dcaComment,summary:"Written comments due January 30, 2027, at 5 PM ET."},
{id:"hearing",date:"2026-11-30",title:"Housing Finance Authority public hearing announced",source:"Georgia DCA",type:"Public notice",url:"https://dca.georgia.gov/public-notice/2026-11-30/ghfa-hearing-december-8",summary:"Public hearing scheduled for December 8."}
];
const sources=[["Georgia DCA news","https://dca.georgia.gov/news"],["Georgia General Assembly","https://www.legis.ga.gov/"],["East Point agendas",east],["Atlanta council calendar",atl],["Federal Register","https://www.federalregister.gov/"]];
const formatDate=(date:string)=>new Date(date+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
export function usePolicyNews(enabled:boolean){
  const [items,setItems]=useState<News[]>([]);
  const [status,setStatus]=useState<"loading"|"live"|"unavailable">("loading");
  const [checked,setChecked]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{if(!enabled)return;const interval=window.setInterval(()=>setRevision(x=>x+1),30*60*1000);return ()=>window.clearInterval(interval);},[enabled]);
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    let disposed=false;
    const timer=window.setTimeout(()=>controller.abort(),12000);
    setStatus("loading");
    // Public request only. No client data, session token or credentials are sent.
    const params=new URLSearchParams({per_page:"12",order:"newest"});
    for(const agency of ["housing-and-urban-development-department","small-business-administration","internal-revenue-service","education-department","employment-and-training-administration"]) params.append("conditions[agencies][]",agency);
    for(const field of ["document_number","title","publication_date","html_url","type","agency_names"]) params.append("fields[]",field);
    fetch("https://www.federalregister.gov/api/v1/documents.json?"+params,{credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal})
    .then(r=>{if(!r.ok)throw Error("Feed unavailable");return r.json();})
    .then(data=>{
      if(!Array.isArray(data.results))throw Error("Invalid feed");
      const parsed:News[]=data.results.flatMap((x:any)=>{
        if(typeof x.title!=="string"||typeof x.html_url!=="string"||!/^https:\/\/www\.federalregister\.gov\/documents\//.test(x.html_url)||!/^\d{4}-\d{2}-\d{2}$/.test(x.publication_date))return [];
        return [{id:String(x.document_number),title:x.title,date:x.publication_date,source:Array.isArray(x.agency_names)?String(x.agency_names[0]||"Federal Register"):"Federal Register",url:x.html_url,type:String(x.type||"Notice")}];
      });
      if(!disposed&&!controller.signal.aborted){setItems(parsed);setStatus("live");setChecked(new Date().toLocaleString());}
    }).catch(()=>{if(!disposed)setStatus("unavailable");}).finally(()=>window.clearTimeout(timer));
    return ()=>{disposed=true;window.clearTimeout(timer);controller.abort();};
  },[enabled,revision]);
  return {items:[...stateNews,...items].sort((a,b)=>b.date.localeCompare(a.date)),status,checked,refresh:()=>setRevision(x=>x+1)};
}
type Deadline={id:string;title:string;dueDate?:string;done:boolean;category:string};
export function GovernmentCalendar({tasks,onTask}:{tasks:Deadline[];onTask:(id:string,category:string)=>void}){
  const [filter,setFilter]=useState<"All"|Level>("All");
  const [month,setMonth]=useState(()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1);});
  const [selected,setSelected]=useState<string|null>(null);
  const today=localDate();
  const events=useMemo<Event[]>(()=>[...milestones,...tasks.filter(t=>!t.done&&t.dueDate).map((t):Event=>({id:"task-"+t.id,date:t.dueDate!,title:t.title,level:"My deadlines" as const,purpose:"Your saved action deadline.",impact:"Open the project to review or update the action.",status:"User-entered date"}))].sort((a,b)=>a.date.localeCompare(b.date)),[tasks]);
  const filtered=events.filter(e=>filter==="All"||e.level===filter);
  const ym=localDate(month).slice(0,7),days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const shown=selected?filtered.filter(e=>e.date===selected):filtered.filter(e=>e.date>=today);
  const move=(delta:number)=>{setMonth(m=>new Date(m.getFullYear(),m.getMonth()+delta,1));setSelected(null);};
  return <section className="gi-panel gi-civic-panel">
    <div className="gi-panel-heading"><div><h2>Strategic calendar</h2><p className="gi-sub">Major government milestones and your saved deadlines.</p></div><CalendarDays size={24}/></div>
    <div className="gi-filters">{(["All","Federal","Georgia","Local","My deadlines"] as const).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setSelected(null);}}>{f}</button>)}</div>
    <div className="gi-month-head"><button aria-label="Previous month" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><strong>{month.toLocaleDateString("en-US",{month:"long",year:"numeric"})}</strong><button aria-label="Next month" onClick={()=>move(1)}><ChevronRight size={20}/></button></div>
    <div className="gi-month-grid">{["Su","Mo","Tu","We","Th","Fr","Sa"].map(d=><span className="gi-weekday" key={d}>{d}</span>)}{Array.from({length:month.getDay()},(_,i)=><span key={"empty"+i}/>)}{Array.from({length:days},(_,i)=>{const date=ym+"-"+String(i+1).padStart(2,"0");const has=filtered.some(e=>e.date===date);return <button key={date} className={(date===today?"gi-today ":"")+(date===selected?"gi-day-selected ":"")+(has?"gi-has-event":"")} aria-label={formatDate(date)+(has?", events available":"")} aria-pressed={date===selected} onClick={()=>setSelected(s=>s===date?null:date)}>{i+1}{has&&<i/>}</button>;})}</div>
    <div className="gi-panel-heading gi-event-heading"><h2>{selected?formatDate(selected):"Upcoming milestones"}</h2>{selected&&<button className="gi-text-button" onClick={()=>setSelected(null)}>Show upcoming</button>}</div>
    {!shown.length&&<p className="gi-empty">No matching events loaded for this selection.</p>}
    {shown.map(e=><details className="gi-event" key={e.id}><summary><div className="gi-event-date"><span>{new Date(e.date+"T12:00:00").toLocaleDateString("en-US",{month:"short"})}</span><strong>{e.date.slice(-2)}</strong></div><div className="gi-event-info"><small>{e.level} · {e.time||e.status}</small><strong>{e.title}</strong><em>{e.purpose}</em></div><ChevronRight className="gi-arrow" size={17}/></summary><div className="gi-event-details"><p><b>Your impact:</b> {e.impact}</p><p className="gi-sub">{e.status} · {formatDate(e.date)}. Check the source for changes.</p>{e.url&&<a className="gi-text-button" href={e.url} target="_blank" rel="noopener noreferrer">Official source <ArrowUpRight size={13}/></a>}{e.level==="My deadlines"&&<button className="gi-text-button" onClick={()=>{const t=tasks.find(t=>"task-"+t.id===e.id);if(t)onTask(t.id,t.category);}}>Open action <ChevronRight size={14}/></button>}</div></details>)}
    <p className="gi-sub">Curated calendar checked Dec 5, 2026. Dates are not a live agency calendar; follow official notices for updates.</p>
  </section>;
}
export function GovernmentNews({feed}:{feed:ReturnType<typeof usePolicyNews>}){
  const [filter,setFilter]=useState("All");
  const items=feed.items.filter(n=>filter==="All"||(filter==="Georgia"?n.source==="Georgia DCA":n.source!=="Georgia DCA"));
  return <section className="gi-panel gi-civic-panel"><div className="gi-panel-heading"><div><h2>Policy news</h2><p className="gi-sub">Agency updates, notices and rule changes.</p></div><Newspaper size={24}/></div>
    <div className="gi-filters">{["All","Georgia","Federal"].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
    <div className="gi-feed-status"><span>{feed.status==="live"?"Federal feed loaded · "+feed.checked:feed.status==="loading"?"Loading federal notices…":"Federal feed unavailable. Showing saved notices and any previous results."}</span><button className="gi-text-button" onClick={feed.refresh}>Refresh</button></div>
    {items.map(n=><article className="gi-news-row" key={n.id}><div className="gi-sub">{formatDate(n.date)} · {n.source} · {n.type}</div><a href={n.url} target="_blank" rel="noopener noreferrer">{n.title} <ArrowUpRight size={14}/></a>{n.summary&&<p>{n.summary}</p>}</article>)}
    {!items.length&&<p className="gi-empty">No notices available for this filter.</p>}
    <p className="gi-sub">Georgia notices are a dated curated snapshot; federal notices refresh when the workspace opens. A notice is not a confirmed benefit or eligibility decision.</p>
    <div className="gi-source-links">{sources.map(([label,url])=><a key={label} href={url} target="_blank" rel="noopener noreferrer">{label} <ArrowUpRight size={12}/></a>)}</div>
  </section>;
}
export function CivicSidebar({onCalendar,onNews,feed}:{onCalendar:()=>void;onNews:()=>void;feed:ReturnType<typeof usePolicyNews>}){
  const next=milestones.find(e=>e.date>=localDate());
  const news=feed.items[0];
  return <div className="gi-civic-side"><div className="gi-civic-label">GOVERNMENT INTELLIGENCE</div><button className="gi-side-feature" onClick={onCalendar}><CalendarDays size={19}/><span><strong>Calendar</strong><small>{next?formatDate(next.date)+" · "+next.title:"View key milestones"}</small></span><ChevronRight size={14}/></button><button className="gi-side-feature" onClick={onNews}><Newspaper size={19}/><span><strong>Policy news</strong><small>{news?news.title:"Agency updates"}</small></span><ChevronRight size={14}/></button></div>;
}
