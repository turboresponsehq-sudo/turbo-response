import { useState } from "react";
import { ArrowRight, ArrowLeft, ShieldCheck, Landmark, House, GraduationCap, BriefcaseBusiness, HeartHandshake, FileSearch, Mail, CheckCircle2, ClipboardList, Scale, ChevronRight } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./GovernmentPublic.css";

const options=[
  {id:"housing",label:"Housing & rent",icon:House,detail:"Affordable housing, rental and move-in assistance."},
  {id:"bills",label:"Bills & utilities",icon:HeartHandshake,detail:"Help with essential household expenses."},
  {id:"food",label:"Food & basic needs",icon:HeartHandshake,detail:"Food assistance and other support programs."},
  {id:"school",label:"Education & training",icon:GraduationCap,detail:"School, tuition and job training resources."},
  {id:"work",label:"Jobs & employment",icon:BriefcaseBusiness,detail:"Employment and workforce services."},
  {id:"business",label:"Small business",icon:BriefcaseBusiness,detail:"Business resources, grants and contracting leads."},
  {id:"denial",label:"Denials & government records",icon:FileSearch,detail:"Find out why a request was denied and what review options may be available."},
  {id:"other",label:"Something else",icon:ClipboardList,detail:"Tell us what you need."}
] as const;
type Need=typeof options[number]["id"];
const steps=[
  {icon:FileSearch,title:"Find the right resources",text:"Start with your situation, goals and location."},
  {icon:ClipboardList,title:"Know what to do",text:"Understand the requirements, where to apply and what to keep."},
  {icon:Mail,title:"Follow through",text:"Track replies, deadlines and documents."},
  {icon:Scale,title:"Understand your options",text:"If denied, find the reason and available review or appeal procedures."}
];
function Header(){return <header className="gp-header"><div className="gp-wrap gp-nav"><a href="/government" className="gp-brand"><ShieldCheck size={30} strokeWidth={1.6}/><span><strong>TURBO RESPONSE</strong><small>Government Intelligence</small></span></a><a href="/government/intake" className="gp-button gp-small">Get started <ArrowRight size={16}/></a></div></header>}
function Footer(){return <footer className="gp-footer"><div className="gp-wrap"><strong>Government Intelligence · A Turbo Response service</strong><p>Independent resource navigation and administrative support. We are not a government agency or law firm. We do not guarantee benefits, eligibility or outcomes, or provide legal advice.</p><a href="/privacy-policy">Privacy policy</a><span> · </span><a href="/government">Home</a></div></footer>}
export function GovernmentPublicHome(){return <div className="gp-root"><Header/>
  <main>
    <section className="gp-hero"><div className="gp-wrap gp-hero-grid"><div><p className="gp-eyebrow">PUBLIC RESOURCES. REAL OPPORTUNITIES.</p><h1>Government should work <em>for you.</em></h1><p className="gp-lead">Government programs and public services exist to support the people. Yet valuable resources are often overlooked because people do not know the rules, the right agency, or how to apply.</p><p className="gp-hero-note">We help you find resources, understand your rights and available options, and follow the process with confidence.</p><a className="gp-button gp-light" href="/government/intake">Find resources for me <ArrowRight size={19}/></a></div>
    <div className="gp-principle"><Landmark size={62} strokeWidth={1.1}/><div className="gp-principle-line"/><span>THE PRINCIPLE</span><blockquote>Public service should serve the public.</blockquote><p>Know your options. Understand the process. Keep track of your progress.</p></div></div></section>
    <section className="gp-wrap gp-section"><div className="gp-section-intro"><p className="gp-eyebrow">WHERE WE CAN HELP</p><h2>Find the support you may qualify for.</h2><p>From housing to business opportunities, start with what matters to you.</p></div><div className="gp-resource-grid">{options.filter(o=>o.id!=="other").map(o=><a key={o.id} href={"/government/intake?need="+o.id} className="gp-resource"><span className="gp-icon"><o.icon size={25} strokeWidth={1.7}/></span><h3>{o.label}</h3><p>{o.detail}</p><span className="gp-resource-link">Get help <ChevronRight size={15}/></span></a>)}</div></section>
    <section className="gp-how"><div className="gp-wrap gp-section"><div className="gp-section-intro"><p className="gp-eyebrow">OUR APPROACH</p><h2>More than a list of programs.</h2><p>Resources can be overlooked because rules are difficult to understand, agencies are hard to navigate, or people do not know how to respond to a denial. We help make that process clearer.</p></div><div className="gp-steps">{steps.map((step,i)=><div key={step.title}><span className="gp-step-number">0{i+1}</span><step.icon size={27} strokeWidth={1.6}/><h3>{step.title}</h3><p>{step.text}</p></div>)}</div></div></section>
    <section className="gp-wrap gp-section"><div className="gp-cta"><div><h2>Tell us what you need.</h2><p>Start with a few simple questions. No account needed.</p></div><a href="/government/intake" className="gp-button gp-light">Get started <ArrowRight size={18}/></a></div></section>
  </main><Footer/></div>}

export function GovernmentPublicIntake(){
  const [needs,setNeeds]=useState<Need[]>(()=>{const n=new URLSearchParams(window.location.search).get("need");return options.some(o=>o.id===n)?[n as Need]:[]});
  const [id]=useState(()=>crypto.randomUUID());
  const [name,setName]=useState("");const [email,setEmail]=useState("");const [phone,setPhone]=useState("");const [location,setLocation]=useState("");const [situation,setSituation]=useState("");const [deadline,setDeadline]=useState("");const [consent,setConsent]=useState(false);const [website,setWebsite]=useState("");
  const request=trpc.governmentIntelligence.submitServiceRequest.useMutation();
  return <div className="gp-root"><Header/><main className="gp-wrap gp-intake"><a className="gp-back" href="/government"><ArrowLeft size={16}/> Back to home</a>
  {request.isSuccess?<section className="gp-form-card gp-confirm"><CheckCircle2 size={44} color="#197970"/><h1>We received your request.</h1><p>Thank you for telling us what you need. Your information has been saved for Turbo Response to review.</p>{request.data.reference&&<p className="gp-reference">Reference: {request.data.reference}</p>}<p>This is a request for assistance, not an application to a government agency or a benefit approval. Keep track of any existing deadlines.</p><a href="/government" className="gp-button">Return home</a></section>:<>
    <div className="gp-intake-head"><p className="gp-eyebrow">START HERE</p><h1>How can we help you?</h1><p>Tell us a little about yourself and what you are trying to accomplish. We will use this information to review which resources may be relevant.</p></div>
    <form className="gp-form-card" onSubmit={e=>{e.preventDefault();if(!needs.length||!consent)return;request.mutate({requestId:id,name,email,phone:phone||undefined,location,needs,situation:situation||undefined,deadline:deadline||undefined,consent:true,website});}}>
      <h2>1. What do you need help with?</h2><p className="gp-form-hint">Choose as many as you need.</p>
      <div className="gp-choices">{options.map(o=><button key={o.id} type="button" aria-pressed={needs.includes(o.id)} onClick={()=>setNeeds(v=>v.includes(o.id)?v.filter(n=>n!==o.id):[...v,o.id])}><o.icon size={20}/><span>{o.label}</span>{needs.includes(o.id)&&<CheckCircle2 size={17}/>}</button>)}</div>
      <h2>2. Tell us about your situation</h2><label>City, county and state <span>*</span><input required maxLength={150} value={location} onChange={e=>setLocation(e.target.value)} placeholder="East Point, Fulton County, Georgia"/></label>
      <label>What are you hoping to accomplish? (optional)<textarea rows={4} maxLength={1500} value={situation} onChange={e=>setSituation(e.target.value)} placeholder="I need help finding affordable housing, or I received a denial letter…"/></label>
      <label>Do you have a deadline? (optional)<input type="date" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
      <h2>3. How can we reach you?</h2><label>Full name <span>*</span><input autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="gp-contact-grid"><label>Email <span>*</span><input autoComplete="email" type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Phone (optional)<input autoComplete="tel" type="tel" maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label></div>
      <div className="gp-trap" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/></label></div>
      <p className="gp-form-hint">Do not include Social Security numbers, passwords, medical records, bank details or other sensitive documents in this form.</p>
      <label className="gp-consent"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I agree that Turbo Response may store this request and contact me about the help I requested. I understand this is not a government application. <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">Privacy policy</a>.</span></label>
      {request.isError&&<p className="gp-error" role="alert">We could not save your request. Please try again. Your answers are still here.</p>}
      <button className="gp-button gp-submit" disabled={!needs.length||!consent||request.isPending}>{request.isPending?"Sending…":"Send my request"} <ArrowRight size={18}/></button>
    </form></>}
  </main><Footer/></div>
}

export function GovernmentServiceRequests(){
  const q=trpc.governmentIntelligence.listServiceRequests.useQuery(undefined,{retry:false,staleTime:0,gcTime:0,refetchOnMount:"always"});
  return <div className="gp-root"><main className="gp-wrap gp-intake"><a href="/admin/government-intelligence" className="gp-back"><ArrowLeft size={16}/> My workspace</a><div className="gp-intake-head"><p className="gp-eyebrow">PRIVATE · TURBO RESPONSE</p><h1>New service requests</h1><p>Review requests submitted through the public intake. They are separate from your own plan.</p><button className="gp-button" onClick={()=>q.refetch()}>Refresh</button></div>
  {q.isLoading&&<p>Loading requests…</p>}{q.isError&&<p>Requests could not be loaded.</p>}{q.isSuccess&&q.isFetchedAfterMount&&<section className="gp-form-card">{!q.data.length&&<p>No service requests yet.</p>}{q.data.map(r=><details className="gp-request" key={r.id}><summary>{r.request.name} · {r.request.location}<span>{new Date(r.createdAt).toLocaleDateString()}</span></summary><p>{r.reference}</p><p>{r.request.email}{r.request.phone?" · "+r.request.phone:""}</p><p>{r.request.needs.map(n=>options.find(o=>o.id===n)?.label).join(", ")}</p><p>{r.request.situation||"No additional information."}</p>{r.request.deadline&&<p>Reported deadline: {r.request.deadline}</p>}</details>)}</section>}</main></div>
}
