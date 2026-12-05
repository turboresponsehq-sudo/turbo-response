import { useState } from "react";
import { ArrowRight, ArrowLeft, ShieldCheck, Landmark, House, GraduationCap, BriefcaseBusiness, HeartHandshake, FileSearch, Mail, CheckCircle2, ClipboardList, Scale, ChevronRight } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./GovernmentPublic.css";
import "./GovernmentArtwork.css";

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
function Footer(){return <footer className="gp-footer"><div className="gp-wrap"><strong>Government Intelligence · A Turbo Response service</strong><p>Independent resource navigation and administrative support. We are not a government agency or law firm. We do not guarantee benefits, eligibility or outcomes, or provide legal advice.</p><a href="/privacy-policy">Privacy policy</a><span> · </span><a href="/government">Home</a><span> · </span><a href="/government/client">Client sign in</a></div></footer>}
export function GovernmentPublicHome(){
  const cards=[
    {id:"housing",title:"Housing",icon:House,text:"Find housing programs, rent help and homeownership options."},
    {id:"bills",title:"Bills & utilities",icon:HeartHandshake,text:"Find help with essential bills, food and basic needs."},
    {id:"school",title:"Education & jobs",icon:GraduationCap,text:"Explore training, education support and job opportunities."},
    {id:"business",title:"Small business",icon:BriefcaseBusiness,text:"Find programs, funding and support to build your business."},
    {id:"denial",title:"Denials & appeals",icon:Scale,text:"Understand a denial and the review or appeal options available."},
    {id:"denial",title:"Public records",icon:FileSearch,text:"Find the right agency and request relevant government records."}
  ];
  const barriers=[
    {title:"Rules are confusing",text:"Program requirements and eligibility can be hard to understand."},
    {title:"Agencies are hard to navigate",text:"Multiple departments and procedures make it difficult to know where to go."},
    {title:"Appeal rights are overlooked",text:"People may not know when they can appeal a denial or how to meet a deadline."}
  ];
  return <div className="gp-root gp-home"><header className="gp-header"><div className="gp-wrap gp-nav"><a href="/government" className="gp-brand gp-home-brand"><span className="gp-brand-word"><span className="gp-tr-mark">TR</span> Turbo Response</span><span className="gp-brand-product"><Landmark size={26} strokeWidth={1.8}/> Government Intelligence</span></a><a href="/government/intake" className="gp-button gp-small">Start here <ArrowRight size={16}/></a></div></header>
    <main>
      <section className="gp-civic-hero"><div className="gp-civic-art" role="img" aria-label="Illustration of a diverse community standing together outside a government building"/><div className="gp-wrap gp-civic-inner"><div className="gp-civic-copy"><h1>Government should<br/><em>work for you.</em></h1><span className="gp-accent-rule"/><p>Many people miss out on housing, benefits, training and public opportunities because they do not know the rules, the right agencies, or how to follow through.</p><div className="gp-hero-actions"><a href="/government/intake" className="gp-button">Start here <ArrowRight size={19}/></a><a href="#how-it-works" className="gp-button gp-outline">See how it works <ChevronRight size={17}/></a></div></div></div></section>
      <section className="gp-wrap gp-home-row" id="resources"><div className="gp-row-intro"><h2>How we help</h2><span className="gp-accent-rule"/><p>Get connected to the right government resources, processes and next steps for your situation.</p></div><div className="gp-home-cards">{cards.map(c=><a href={"/government/intake?need="+c.id} className="gp-home-card" key={c.title}><c.icon size={32} strokeWidth={1.65}/><h3>{c.title}</h3><p>{c.text}</p></a>)}</div></section>
      <section className="gp-barrier-section"><div className="gp-wrap gp-home-row"><div className="gp-row-intro"><h2>Why people miss benefits</h2><span className="gp-accent-rule"/><p>Valuable programs can go unused because the system is hard to figure out.</p></div><div className="gp-barrier-grid">{barriers.map((b,i)=><article className="gp-barrier" key={b.title}><div className={"gp-barrier-art gp-barrier-art-"+i} aria-hidden="true"/><div><h3>{b.title}</h3><p>{b.text}</p></div></article>)}</div></div></section>
      <section className="gp-wrap gp-home-row" id="how-it-works"><div className="gp-row-intro"><h2>Our 4-step process</h2><span className="gp-accent-rule"/><p>A clear, practical path from your situation to action.</p></div><div className="gp-home-steps">{steps.map((step,i)=><article key={step.title}><div className="gp-step-top"><span>{i+1}</span><step.icon size={27} strokeWidth={1.7}/></div><h3>{["Find the right resources","Know what to do","Track letters and deadlines","Respond if denied"][i]}</h3><p>{step.text}</p></article>)}</div></section>
      <section className="gp-civic-cta"><div className="gp-wrap"><h2>Turn public resources<br/><em>into real opportunities.</em></h2><p>Start with a few questions. We'll review your situation and identify programs and next steps to explore.</p><a href="/government/intake" className="gp-button">Start here <ArrowRight size={20}/></a></div></section>
    </main><Footer/></div>
}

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

function ClientPlanReview({id}:{id:string}){
  const [open,setOpen]=useState(false);const [message,setMessage]=useState("");
  const plan=trpc.governmentIntelligence.clientPlanForReview.useQuery({id},{enabled:open,retry:false,staleTime:0});
  const add=trpc.governmentIntelligence.addClientPlanTask.useMutation({onSuccess:()=>{setMessage("Task added to the client’s plan.");void plan.refetch();},onError:e=>setMessage(e.message)});
  return <details className="gp-request" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Review client plan & add next steps</summary>
  {plan.isLoading&&<p>Loading plan…</p>}{plan.isError&&<p>Could not load plan.</p>}{open&&plan.data&&<><p>Current tasks: {plan.data.workspace.tasks.length}</p>{plan.data.workspace.tasks.map(t=><p key={t.id}>{t.done?"✓ ":""}{t.title} · {t.responsibility==="client"?"Client":"Team / review"}</p>)}
  {plan.data.status!=="disabled"&&<form onSubmit={e=>{e.preventDefault();const form=e.currentTarget,fields=new FormData(form);add.mutate({id,version:plan.data!.version,category:fields.get("category") as "housing"|"business"|"education"|"accountability",title:String(fields.get("title")||""),detail:String(fields.get("detail")||""),url:String(fields.get("url")||""),responsibility:fields.get("responsibility") as "client"|"research",priority:fields.get("priority") as "high"|"normal",dueDate:String(fields.get("due")||"")||undefined});}}>
  <label>Task<input name="title" required maxLength={240}/></label><label>Instructions<textarea name="detail" rows={3} maxLength={4000}/></label><label>Official source (optional)<input name="url" type="url"/></label>
  <label>Project<select name="category"><option value="housing">Housing & help</option><option value="business">Business</option><option value="education">School & jobs</option><option value="accountability">Government records</option></select></label>
  <label>Who handles this?<select name="responsibility"><option value="client">Client</option><option value="research">Turbo Response</option></select></label><label>Priority<select name="priority"><option value="normal">Normal</option><option value="high">High</option></select></label>
  <label>Confirmed due date<input name="due" type="date"/></label><button className="gp-button" disabled={add.isPending}>Add task</button></form>}{message&&<p role="status">{message}</p>}</>}
  </details>
}
export function GovernmentServiceRequests(){
  const [link,setLink]=useState("");const [notice,setNotice]=useState("");
  const invite=trpc.governmentIntelligence.inviteServiceClient.useMutation({onSuccess:r=>{setLink(r.url);setNotice(r.emailSent?"Invitation emailed.":"Private invitation created. Copy it to send manually.");void q.refetch();},onError:()=>setNotice("Could not create invitation. Check for an existing client with this email.")});
  const revoke=trpc.governmentIntelligence.revokeServiceClient.useMutation({onSuccess:()=>{setLink("");setNotice("Access turned off.");void q.refetch();}});
  const q=trpc.governmentIntelligence.listServiceRequests.useQuery(undefined,{retry:false,staleTime:0,gcTime:0,refetchOnMount:"always"});
  return <div className="gp-root"><main className="gp-wrap gp-intake"><a href="/admin/government-intelligence" className="gp-back"><ArrowLeft size={16}/> My workspace</a><div className="gp-intake-head"><p className="gp-eyebrow">PRIVATE · TURBO RESPONSE</p><h1>New service requests</h1><p>Review requests submitted through the public intake. They are separate from your own plan.</p><button className="gp-button" onClick={()=>q.refetch()}>Refresh</button>{notice&&<p role="status">{notice}</p>}{link&&<div className="gp-form-card"><label>One-use invitation (24 hours)<input value={link} readOnly onFocus={e=>e.target.select()}/></label><button className="gp-button" onClick={()=>navigator.clipboard.writeText(link).then(()=>setNotice("Link copied."),()=>setNotice("Select the link to copy it."))}>Copy invitation</button></div>}</div>
  {q.isLoading&&<p>Loading requests…</p>}{q.isError&&<p>Requests could not be loaded.</p>}{q.isSuccess&&q.isFetchedAfterMount&&<section className="gp-form-card">{!q.data.length&&<p>No service requests yet.</p>}{q.data.map(r=><details className="gp-request" key={r.id}><summary>{r.request.name} · {r.request.location}<span>{new Date(r.createdAt).toLocaleDateString()}</span></summary><p>{r.reference}</p><p>{r.request.email}{r.request.phone?" · "+r.request.phone:""}</p><p>{r.request.needs.map(n=>options.find(o=>o.id===n)?.label).join(", ")}</p><p>{r.request.situation||"No additional information."}</p>{r.request.deadline&&<p>Reported deadline: {r.request.deadline}</p>}<p><strong>Portal:</strong> {r.portalStatus}</p>{r.emailDelivery&&<p>Owner email: {r.emailDelivery.owner} · Client email: {r.emailDelivery.client}</p>}<div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}><button className="gp-button" disabled={invite.isPending||revoke.isPending} onClick={()=>{if(window.confirm("Approve this client and email a new one-use invitation? Previous access will be reset.")){setLink("");invite.mutate({id:r.id,channel:"email"});}}}>Approve & email invitation</button><button className="gp-button" disabled={invite.isPending||revoke.isPending} onClick={()=>{if(window.confirm("Approve this client and create a new invitation to share manually? Previous access will be reset.")){setLink("");invite.mutate({id:r.id,channel:"text"});}}}>Create text invitation</button>{r.portalStatus!=="not invited"&&<button className="gp-button" disabled={invite.isPending||revoke.isPending} onClick={()=>{if(window.confirm("Turn off this client’s access?"))revoke.mutate({id:r.id});}}>Turn off access</button>}</div>{r.portalStatus!=="not invited"&&<ClientPlanReview id={r.id}/>}</details>)}</section>}</main></div>
}
