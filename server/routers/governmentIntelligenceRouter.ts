import { createHash, randomUUID, randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure, publicProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { exportGoogleDocAsText } from "../googleDriveService";
import { startGovernmentVoice, stopGovernmentVoice, getGovernmentVoicePermission } from "./governmentVoice";
import { buildPlan, localDate, effectiveDueDate } from "../../shared/governmentPriority";
import { GOVERNMENT_MANUAL_VERSION } from "../../shared/governmentManual";
import { publicProgramReferences } from "../../shared/governmentSources";
import { authenticateGovernmentClient, clientTableExists, inviteGovernmentClient, claimGovernmentClient, loginGovernmentClient, clearClientSession, revokeGovernmentClient, sendGovernmentIntakeEmails } from "./governmentClientAccess";

const categories = ["housing", "business", "education", "accountability"] as const;
const category = z.enum(categories);
const link = z.string().max(2000).refine(s => {
  if (!s) return true;
  try { return ["https:", "http:"].includes(new URL(s).protocol); } catch { return false; }
});
const taskResponsibility = z.enum(["client", "research"]);
const taskPriority = z.enum(["high", "normal"]);
const taskStage = z.enum(["queued", "ready", "waiting", "in_progress"]);
const taskDueDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => {
  const d = new Date(s + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}, "Use a valid calendar date");
const applicationSchema=z.object({
  status:z.enum(["unknown","not_applied","applied","waiting","approved","denied","appealed","closed"]).default("unknown"),
  submitted:taskDueDate.optional(), confirmation:z.string().max(300).optional(),
  decisionDate:taskDueDate.optional(), reason:z.string().max(1500).optional(),
  appealDeadline:taskDueDate.optional(), records:z.enum(["unknown","not_requested","requested","received"]).default("unknown"),
});
const taskSchema = z.object({
  id: z.string().min(1).max(80),
  category,
  title: z.string().min(1).max(240),
  detail: z.string().max(4000),
  url: link,
  done: z.boolean(),
  responsibility: taskResponsibility.optional(),
  priority: taskPriority.optional(),
  stage: taskStage.optional(),
  dueDate: taskDueDate.optional(),
  application: applicationSchema.optional(),
});
const intakeSchema=z.object({
  county:z.string().max(100).optional(),
  housingSituation:z.string().max(300).optional(),
  preferredAreas:z.string().max(300).optional(),
  householdSize:z.number().int().min(1).max(30).optional(),
  monthlyIncome:z.string().max(100).optional(),
  employment:z.string().max(200).optional(),
  education:z.string().max(300).optional(),
  business:z.string().max(300).optional(),
  needsBy:taskDueDate.optional(),
  barriers:z.string().max(1000).optional(),
});
const profileSchema = z.object({
  location: z.string().max(200),
  objective: z.string().max(4000),
  goals: z.array(category).max(4),
  intake: intakeSchema.optional(),
});
const workspaceSchema = z.object({
  profile: profileSchema,
  tasks: z.array(taskSchema).max(300),
  notes: z.array(z.object({
    id: z.string().max(80),
    text: z.string().min(1).max(10000),
    createdAt: z.string().max(40),
  })).max(200),
  imported: z.boolean(),
});
type Workspace = z.infer<typeof workspaceSchema>;
const empty = (): Workspace => ({
  profile: { location: "", objective: "", goals: [] },
  tasks: [], notes: [], imported: false,
});

// The first release is for the single configured owner account only.
// No user-supplied identity, document ID, or cross-workspace lookup is accepted.
const ownerAdmin = adminProcedure.use(({ctx,next})=>{
  if (!process.env.GOV_INTEL_OWNER_ID || String(ctx.user.id)!==process.env.GOV_INTEL_OWNER_ID) throw new TRPCError({code:"FORBIDDEN",message:"This workspace is not enabled for your account."});
  return next({ctx});
});
const accessHash=(token:string)=>createHash("sha256").update(token).digest("hex");
const privateLinkError=()=>new TRPCError({code:"UNAUTHORIZED",message:"This private link has expired or was replaced. Create a new link from your signed-in workspace."});
// This identity is available ONLY to this router, never global admin authentication.
const ownerProcedure=publicProcedure.use(async ({ctx,next})=>{
  ctx.res.setHeader("Cache-Control","private, no-store");
  if(ctx.req.headers["x-government-client"]==="1"){
    const id=await authenticateGovernmentClient(ctx);
    return next({ctx:{...ctx,ownerId:-id,linkAccess:true}});
  }
  const ownerId=Number(process.env.GOV_INTEL_OWNER_ID);
  if(!Number.isSafeInteger(ownerId)||ownerId<1)throw privateLinkError();
  ctx.res.setHeader("Cache-Control","private, no-store");
  const supplied=ctx.req.headers["x-government-access"];
  if(supplied!==undefined){
    if(typeof supplied!=="string"||!(/^[a-f0-9]{64}$/.test(supplied)))throw privateLinkError();
    const db=await database();
    const exists=rows(await db.execute(sql`SELECT to_regclass('public.gov_intel_access_links') AS table_name`))[0]?.table_name;
    if(!exists)throw privateLinkError();
    const valid=rows(await db.execute(sql`SELECT l.owner_id FROM public.gov_intel_access_links l JOIN public.users u ON u.id=l.owner_id WHERE l.owner_id=${ownerId} AND l.token_hash=${accessHash(supplied)} AND l.expires_at>now() AND u.role='admin' LIMIT 1`))[0];
    if(!valid)throw privateLinkError();
    return next({ctx:{...ctx,ownerId,linkAccess:true}});
  }
  if(ctx.user?.role!=="admin"||ctx.user.id!==ownerId)throw privateLinkError();
  return next({ctx:{...ctx,ownerId,linkAccess:false}});
});

async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({code: "SERVICE_UNAVAILABLE", message: "Workspace storage is unavailable."});
  return db;
}

function rows(result: unknown): any[] {
  if (Array.isArray(result)) return result;
  return (result as {rows?: any[]})?.rows ?? [];
}

async function load(ownerId: number) {
  const db = await database();
  if(ownerId<0){
    const record=rows(await db.execute(sql`SELECT payload,version FROM public.gov_intel_clients WHERE id=${-ownerId} AND status='active'`))[0];
    if(!record)throw new TRPCError({code:"UNAUTHORIZED"});
    return {workspace:workspaceSchema.parse(record.payload),version:Number(record.version)};
  }
  const exists = rows(await db.execute(sql`SELECT to_regclass('public.gov_intel_workspaces') AS table_name`))[0]?.table_name;
  if (!exists) return {workspace: empty(), version: 0};
  const record = rows(await db.execute(sql`SELECT payload, version FROM public.gov_intel_workspaces WHERE owner_id = ${ownerId}`))[0];
  return record ? {workspace: workspaceSchema.parse(record.payload), version: Number(record.version)} : {workspace: empty(), version: 0};
}

async function save(ownerId: number, version: number, workspace: Workspace) {
  const db = await database();
  if(ownerId<0){
    const record=rows(await db.execute(sql`UPDATE public.gov_intel_clients SET payload=${JSON.stringify(workspace)}::jsonb,version=version+1,updated_at=now() WHERE id=${-ownerId} AND status='active' AND version=${version} RETURNING version`))[0];
    if(!record)throw new TRPCError({code:"CONFLICT",message:"Reload your plan before saving."});
    return {workspace,version:Number(record.version)};
  }
  // Additive, isolated storage, initialized only by an authorized owner write.
  await db.execute(sql`CREATE TABLE IF NOT EXISTS public.gov_intel_workspaces (
    owner_id integer PRIMARY KEY, payload jsonb NOT NULL,
    version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  const payload = JSON.stringify(workspace);
  const result = version === 0
    ? await db.execute(sql`INSERT INTO public.gov_intel_workspaces (owner_id, payload, version) VALUES (${ownerId}, ${payload}::jsonb, 1) ON CONFLICT (owner_id) DO NOTHING RETURNING version`)
    : await db.execute(sql`UPDATE public.gov_intel_workspaces SET payload = ${payload}::jsonb, version = version + 1, updated_at = now() WHERE owner_id = ${ownerId} AND version = ${version} RETURNING version`);
  const saved = rows(result)[0];
  if (!saved) throw new TRPCError({code: "CONFLICT", message: "Workspace changed. Reload before saving again."});
  return {workspace, version: Number(saved.version)};
}

function classify(line: string, records: boolean): z.infer<typeof category> {
  if (records || /open records|accountability|compliance audit/i.test(line)) return "accountability";
  if (/WIOA|worksource|training|education|HOPE Grant|Career Grant|tuition|school|employment program/i.test(line)) return "education";
  if (/small business|research credit|procurement|SAM\.gov|SBIR|business tax|AI development/i.test(line)) return "business";
  return "housing";
}

export function parsePlan(text: string): Workspace {
  const data = empty();
  let records = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^\d+[.)]\s/.test(line)) records = /open records/i.test(line);
    if (/^Goal:/i.test(line)) data.profile.objective = line.replace(/^Goal:\s*/i, "").slice(0, 4000);
    if (!/^[☐☑□]\s*/u.test(line)) continue;
    const detail = line.replace(/^[☐☑□]\s*/u, "").slice(0, 4000);
    if (!detail) continue;
    const url = (detail.match(/https?:\/\/[^\s<>|;,]+/)?.[0] ?? "").replace(/[.)]+$/, "");
    const title = detail.split(/:\s|\s+https?:\/\/|\s*\|/)[0].slice(0, 240);
    const cat = classify(detail, records);
    const id = createHash("sha256").update(detail).digest("hex").slice(0, 24);
    if (!data.tasks.some(t => t.id === id)) data.tasks.push({
      id, category: cat, title: title || "Research opportunity", detail, url,
      done: line.startsWith("☑"),
    });
  }
  data.profile.goals = categories.filter(c => data.tasks.some(t => t.category === c));
  data.imported = true;
  return workspaceSchema.parse(data);
}

const starter: {category: z.infer<typeof category>; title: string; detail: string; url: string}[] = [
  {category:"housing",title:"Check housing assistance intake",detail:"Confirm local service area, eligibility, funding and application availability.",url:"https://dca.georgia.gov/"},
  {category:"business",title:"Review domestic R&D expense and tax credit rules",detail:"Identify potentially qualifying research activities and expenses; consult a qualified tax professional.",url:"https://www.irs.gov/"},
  {category:"business",title:"Explore federal small-business contracts",detail:"Review solicitation requirements, certifications and deadlines.",url:"https://sam.gov/"},
  {category:"business",title:"Explore competitive research grants",detail:"Verify technical eligibility, current solicitations and submission requirements.",url:"https://seedfund.nsf.gov/"},
  {category:"education",title:"Check workforce training assistance",detail:"Confirm the local office, eligibility and approved training programs.",url:"https://www.worksourcegeorgia.com/"},
  {category:"accountability",title:"Identify the agency's records and review procedures",detail:"Find official contact, records policy and applicable deadlines. No request is sent automatically.",url:"https://law.georgia.gov/"},
];

// Build a fresh, bounded, owner-scoped snapshot. The dashboard and voice
// agree on the same priority calculation. No private details leave the server
// without an explicit voice-start request and the appropriate sharing choice.
function applicationBrief(application:Workspace["tasks"][number]["application"]){
  if(!application)return null;
  const {confirmation,reason,...rest}=application;
  return {...rest,reason:reason?.slice(0,300)};
}
function voiceSnapshot(workspace:Workspace,sharePlan:boolean,query?:string){
  const pending=workspace.tasks.filter(t=>!t.done);
  const today=localDate();
  const focus=workspace.profile.goals[0];
  const plan=buildPlan(workspace.tasks,focus,today);
  const ranked=[...plan.client,...plan.research].filter(t=>t.id!==plan.first?.id);
  const top=plan.first;
  // Keep initial context small. Retrieve particular saved program details only on demand.
  const terms=(query||"").toLowerCase().split(/[^a-z0-9]+/).filter(t=>t.length>=3&&!['the','and','for','what','about','tell','program','show','with'].includes(t));
  const relevant=query?workspace.tasks.map(t=>({t,score:terms.reduce((n,word)=>n+(t.title.toLowerCase().includes(word)?5:0)+(t.category===word?3:0)+(t.detail.toLowerCase().includes(word)?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,4).map(x=>x.t):[];
  return {
    manualVersion:GOVERNMENT_MANUAL_VERSION,asOf:today,focus:focus??null,
    total:workspace.tasks.length,complete:plan.completed,waiting:plan.waiting.length,
    topPriority:top?{id:top.id,title:top.title,category:top.category,reason:plan.reason,
      suggested:plan.suggested,nextStep:plan.nextStep,stage:top.stage??"queued",dueDate:effectiveDueDate(top)??null,
      ...(sharePlan?{detail:top.detail.slice(0,1000),source:top.url,application:applicationBrief(top.application),references:publicProgramReferences(top.title)}:{})
    }:null,
    nextTasks:ranked.slice(0,12).map(t=>({title:t.title,category:t.category,priority:t.priority??"normal",dueDate:effectiveDueDate(t)??null,stage:t.stage??"queued",responsibility:t.responsibility??null})),
    projects:categories.map(category=>({category,open:pending.filter(t=>t.category===category).length})),
    details:sharePlan?{
      profile:{location:workspace.profile.location,goals:workspace.profile.goals,objective:workspace.profile.objective.slice(0,650),intake:workspace.profile.intake},
      ...(query?{lookup:query,matchingTasks:relevant.map(t=>({title:t.title,category:t.category,done:t.done,detail:t.detail.slice(0,650),source:t.url.slice(0,400),application:applicationBrief(t.application),references:publicProgramReferences(t.title)}))}:{}),
      recentUpdates:workspace.notes.slice(0,2).map(n=>({date:n.createdAt,text:n.text.slice(0,220)})),
      limits:"Saved facts and research leads only. Use read_plan with specific program or topic to retrieve up to four matching records (including completed tasks). No live web or mailbox access."
    }:undefined
  };
}
// Public interest requests are separate from the owner workspace and from
// government benefit applications. Never provision an admin or spend AI credits.
const requestSchema=z.object({
  requestId:z.string().uuid(),
  name:z.string().trim().min(2).max(120),
  email:z.string().trim().email().max(254),
  phone:z.string().trim().max(40).optional(),
  location:z.string().trim().min(2).max(150),
  needs:z.array(z.enum(["housing","bills","food","school","work","business","denial","other"])).min(1).max(8),
  situation:z.string().trim().max(1500).optional(),
  deadline:taskDueDate.optional(),
  consent:z.literal(true),
  website:z.string().max(200).optional(),
});
async function ensureRequests(){
  const db=await database();
  await db.execute(sql`CREATE TABLE IF NOT EXISTS public.gov_intel_service_requests (
    id uuid PRIMARY KEY, reference text NOT NULL UNIQUE,
    payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  )`);
  return db;
}
const recentPublicRequests=new Map<string,number[]>();
export const governmentIntelligenceRouter = router({
  submitServiceRequest:publicProcedure.input(requestSchema).mutation(async ({ctx,input})=>{
    ctx.res.setHeader("Cache-Control","private, no-store");
    if(input.website)throw new TRPCError({code:"BAD_REQUEST",message:"Please check your form and try again."});
    // Origin check, bounded input and process-local throttling. No raw IP is stored.
    const origin=ctx.req.headers.origin;
    if(origin&&origin!=="https://turboresponsehq.ai"&&origin!=="https://turbo-response-backend.onrender.com"&&!(process.env.NODE_ENV!=="production"&&/^http:\/\/localhost:\d+$/.test(origin)))throw new TRPCError({code:"FORBIDDEN"});
    const now=Date.now(),key=accessHash(ctx.req.ip||"unknown");
    for(const [k,v] of recentPublicRequests)if(!v.some(t=>now-t<3600000))recentPublicRequests.delete(k);
    const recent=(recentPublicRequests.get(key)||[]).filter(t=>now-t<3600000);
    if(recent.length>=8||recentPublicRequests.size>=10000)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Too many requests. Try again later."});
    recentPublicRequests.set(key,[...recent,now]);
    const db=await ensureRequests();
    const reference="GI-"+randomBytes(8).toString("hex").toUpperCase();
    const {requestId,website,...payload}=input;
    // Duplicate clicks/retries cannot create multiple records. A repeated ID
    // does not disclose the previously saved request or its reference.
    const saved=rows(await db.execute(sql`INSERT INTO public.gov_intel_service_requests (id,reference,payload)
      VALUES (${requestId}::uuid,${reference},${JSON.stringify(payload)}::jsonb)
      ON CONFLICT (id) DO NOTHING RETURNING reference`));
    if(saved.length){
      let outcome:{owner:string;client:string}={owner:"failed",client:"failed"};
      try{outcome=await sendGovernmentIntakeEmails(payload.email,payload.name,reference);}catch{}
      // A delivery problem never changes a successful intake into a failure.
      try{await db.execute(sql`UPDATE public.gov_intel_service_requests SET payload=payload||${JSON.stringify({emailDelivery:outcome})}::jsonb WHERE id=${requestId}::uuid`);}catch{}
    }
    return {received:true,reference:saved[0]?.reference??null};
  }),
  listServiceRequests:ownerAdmin.query(async ({ctx})=>{
    ctx.res.setHeader("Cache-Control","private, no-store");
    const db=await database();
    const exists=rows(await db.execute(sql`SELECT to_regclass('public.gov_intel_service_requests') AS table_name`))[0]?.table_name;
    if(!exists)return [];
    const result=rows(await db.execute(sql`SELECT id,reference,payload,created_at FROM public.gov_intel_service_requests ORDER BY created_at DESC LIMIT 100`));
    const clients=await clientTableExists()?rows(await db.execute(sql`SELECT request_id,status FROM public.gov_intel_clients`)):[];
    return result.map(r=>({id:String(r.id),reference:String(r.reference),createdAt:new Date(r.created_at).toISOString(),request:requestSchema.omit({requestId:true,website:true}).parse(r.payload),portalStatus:String(clients.find(c=>String(c.request_id)===String(r.id))?.status??"not invited"),emailDelivery:r.payload?.emailDelivery??null}));
  }),
  inviteServiceClient:ownerAdmin.input(z.object({id:z.string().uuid(),channel:z.enum(["email","text"])})).mutation(async ({ctx,input})=>{
    ctx.res.setHeader("Cache-Control","private, no-store");
    const db=await database();
    const row=rows(await db.execute(sql`SELECT payload FROM public.gov_intel_service_requests WHERE id=${input.id}::uuid`))[0];
    if(!row)throw new TRPCError({code:"NOT_FOUND"});
    const request=requestSchema.omit({requestId:true,website:true}).parse(row.payload);
    const map={housing:"housing",bills:"housing",food:"housing",school:"education",work:"education",business:"business",denial:"accountability",other:"accountability"} as const;
    const goals=Array.from(new Set(request.needs.map(n=>map[n])));
    const workspace:Workspace={profile:{location:request.location,objective:request.situation||"Find relevant resources and next steps.",goals,intake:request.deadline?{needsBy:request.deadline}:{}},tasks:goals.map(g=>({id:randomUUID(),category:g,title:"Review "+({housing:"housing and assistance",education:"school and jobs",business:"business opportunities",accountability:"government records and review options"}[g]),detail:"Confirm the relevant program, service area, requirements and next step with Turbo Response. No application has been submitted.",url:"",done:false,responsibility:"research",stage:"queued"})),notes:[],imported:true};
    return inviteGovernmentClient(input.id,request.email,workspaceSchema.parse(workspace),input.channel);
  }),
  clientPlanForReview:ownerAdmin.input(z.object({id:z.string().uuid()})).query(async ({input})=>{
    const db=await database();
    if(!await clientTableExists())throw new TRPCError({code:"NOT_FOUND"});
    const r=rows(await db.execute(sql`SELECT id,payload,version,status FROM public.gov_intel_clients WHERE request_id=${input.id}::uuid`))[0];
    if(!r)throw new TRPCError({code:"NOT_FOUND"});
    return {workspace:workspaceSchema.parse(r.payload),version:Number(r.version),status:String(r.status)};
  }),
  addClientPlanTask:ownerAdmin.input(z.object({id:z.string().uuid(),version:z.number().int().positive(),category,title:z.string().trim().min(1).max(240),detail:z.string().max(4000),url:link,responsibility:taskResponsibility,priority:taskPriority,dueDate:taskDueDate.optional()})).mutation(async ({input})=>{
    const db=await database();
    if(!await clientTableExists())throw new TRPCError({code:"NOT_FOUND"});
    const row=rows(await db.execute(sql`SELECT id,payload,version FROM public.gov_intel_clients WHERE request_id=${input.id}::uuid AND status IN ('invited','active')`))[0];
    if(!row)throw new TRPCError({code:"NOT_FOUND"});
    if(Number(row.version)!==input.version)throw new TRPCError({code:"CONFLICT",message:"The client plan changed. Refresh before saving."});
    const workspace=workspaceSchema.parse(row.payload);
    const {id,version,...task}=input;
    workspace.tasks.push({...task,id:randomUUID(),done:false,stage:"queued"});
    const saved=rows(await db.execute(sql`UPDATE public.gov_intel_clients SET payload=${JSON.stringify(workspaceSchema.parse(workspace))}::jsonb,version=version+1,updated_at=now() WHERE id=${row.id} AND version=${version} AND status IN ('invited','active') RETURNING version`))[0];
    if(!saved)throw new TRPCError({code:"CONFLICT",message:"The client plan changed. Refresh before saving."});
    return {saved:true};
  }),
  revokeServiceClient:ownerAdmin.input(z.object({id:z.string().uuid()})).mutation(({input})=>revokeGovernmentClient(input.id)),
  clientClaim:publicProcedure.input(z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password:z.string().min(8).max(72)})).mutation(({ctx,input})=>claimGovernmentClient(ctx,input.token,input.password)),
  clientLogin:publicProcedure.input(z.object({email:z.string().email().max(254),password:z.string().min(1).max(72)})).mutation(({ctx,input})=>loginGovernmentClient(ctx,input.email,input.password)),
  clientLogout:publicProcedure.mutation(({ctx})=>{clearClientSession(ctx);return {success:true};
  }),

  createPrivateLink:ownerAdmin.mutation(async ({ctx})=>{
    ctx.res.setHeader("Cache-Control","private, no-store");
    const db=await database();
    await db.execute(sql`CREATE TABLE IF NOT EXISTS public.gov_intel_access_links (
      owner_id integer PRIMARY KEY, token_hash text NOT NULL, expires_at timestamptz NOT NULL
    )`);
    const token=randomBytes(32).toString("hex");
    await db.execute(sql`INSERT INTO public.gov_intel_access_links (owner_id,token_hash,expires_at)
      VALUES (${ctx.user.id},${accessHash(token)},now()+interval '24 hours')
      ON CONFLICT (owner_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at`);
    return {url:"https://turboresponsehq.ai/government-access#access="+token,hours:24};
  }),
  revokePrivateLink:ownerAdmin.mutation(async ({ctx})=>{
    const db=await database();
    const exists=rows(await db.execute(sql`SELECT to_regclass('public.gov_intel_access_links') AS table_name`))[0]?.table_name;
    if(exists)await db.execute(sql`DELETE FROM public.gov_intel_access_links WHERE owner_id=${ctx.user.id}`);
    return {revoked:true};
  }),

  voiceStart: ownerProcedure.input(z.object({sdp:z.string().min(10).max(50000).refine(s=>s.startsWith("v=0")),sharePlan:z.boolean().default(false)})).mutation(async ({ctx,input})=>{
    const {workspace}=await load(ctx.ownerId);
    if(ctx.ownerId<0)throw new TRPCError({code:"FORBIDDEN",message:"Client voice access is not enabled yet."});
    return startGovernmentVoice(ctx.ownerId,input.sdp,voiceSnapshot(workspace,input.sharePlan),input.sharePlan);
  }),
  voiceReadPlan:ownerProcedure.input(z.object({query:z.string().trim().max(160).optional()}).optional()).query(async ({ctx,input})=>{
    const permission=getGovernmentVoicePermission(ctx.ownerId);
    if(permission===undefined)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Start a voice call first."});
    const {workspace}=await load(ctx.ownerId);
    return voiceSnapshot(workspace,permission,input?.query);
  }),
  saveApplication:ownerProcedure.input(z.object({id:z.string().max(80),version:z.number().int().nonnegative(),application:applicationSchema})).mutation(async ({ctx,input})=>{
    const state=await load(ctx.ownerId);
    if(state.version!==input.version)throw new TRPCError({code:"CONFLICT",message:"Reload before saving."});
    if(!state.workspace.tasks.some(t=>t.id===input.id))throw new TRPCError({code:"NOT_FOUND"});
    state.workspace.tasks=state.workspace.tasks.map(t=>t.id===input.id?{...t,application:input.application,...(input.application.status==="denied"&&input.application.appealDeadline?{done:false}: {})}:t);
    return save(ctx.ownerId,state.version,workspaceSchema.parse(state.workspace));
  }),
  voiceStop: ownerProcedure.mutation(({ctx})=>stopGovernmentVoice(ctx.ownerId)),
  get: ownerProcedure.query(async ({ctx}) => ({
    ...await load(ctx.ownerId),
    sourceConfigured: ctx.ownerId>0 && Boolean(process.env.GOV_INTEL_BOOTSTRAP_JSON || process.env.GOV_INTEL_SOURCE_ID),
  })),
  updateProfile: ownerProcedure.input(z.object({version:z.number().int().nonnegative(), profile:profileSchema})).mutation(async ({ctx,input}) => {
    const state = await load(ctx.ownerId);
    if (state.version !== input.version) throw new TRPCError({code:"CONFLICT",message:"Reload before saving."});
    const workspace = state.workspace;
    workspace.profile = input.profile;
    const existingCategories = new Set(workspace.tasks.map(t=>t.category));
    for (const item of starter.filter(t => input.profile.goals.includes(t.category) && !existingCategories.has(t.category))) {
      const id = createHash("sha256").update(item.title).digest("hex").slice(0,24);
      if (!workspace.tasks.some(t => t.id === id)) workspace.tasks.push({...item,id,done:false});
    }
    return save(ctx.ownerId, state.version, workspaceSchema.parse(workspace));
  }),
  importPlan: ownerProcedure.mutation(async ({ctx}) => {
    if(ctx.linkAccess)throw new TRPCError({code:"FORBIDDEN",message:"Import the plan from your signed-in workspace."});
    const state = await load(ctx.ownerId);
    if (state.workspace.imported) return state;
    const seed = process.env.GOV_INTEL_BOOTSTRAP_JSON;
    let imported: Workspace;
    if (seed) {
      // Private, server-only initialization snapshot. Never returned without owner authorization.
      try {
        if (seed.length > 150000) throw new Error("too_large");
        imported = workspaceSchema.parse(JSON.parse(seed));
      } catch {
        throw new TRPCError({code:"PRECONDITION_FAILED",message:"The configured private plan could not be loaded."});
      }
    } else {
      const source = process.env.GOV_INTEL_SOURCE_ID;
      if (!source || !/^[\w-]{10,150}$/.test(source)) throw new TRPCError({code:"PRECONDITION_FAILED",message:"No approved plan source is configured."});
      let text: string;
      try { text = await exportGoogleDocAsText(source); }
      catch { throw new TRPCError({code:"PRECONDITION_FAILED",message:"The existing Google Drive connection cannot read the approved plan. Reconnect Drive from Mission Control and retry."}); }
      if (typeof text !== "string" || text.length > 150000) throw new TRPCError({code:"BAD_REQUEST",message:"Plan source is not supported."});
      imported = parsePlan(text);
    }
    if (!imported.tasks.length) throw new TRPCError({code:"BAD_REQUEST",message:"No action items found in the approved plan."});
    const current = state.workspace;
    const combined = {...current, imported:true,
      profile: {...current.profile, location:current.profile.location || imported.profile.location, objective:current.profile.objective || imported.profile.objective, goals:categories.filter(c => current.profile.goals.includes(c) || imported.profile.goals.includes(c))},
      tasks:[...current.tasks, ...imported.tasks.filter(t => !current.tasks.some(old => old.id === t.id || old.title.toLowerCase() === t.title.toLowerCase()))],
    };
    return save(ctx.ownerId, state.version, workspaceSchema.parse(combined));
  }),
  toggle: ownerProcedure.input(z.object({id:z.string().max(80),done:z.boolean(),version:z.number().int().nonnegative()})).mutation(async ({ctx,input}) => {
    const state = await load(ctx.ownerId);
    if (state.version !== input.version) throw new TRPCError({code:"CONFLICT",message:"Reload before saving."});
    if (!state.workspace.tasks.some(t => t.id === input.id)) throw new TRPCError({code:"NOT_FOUND"});
    state.workspace.tasks = state.workspace.tasks.map(t => t.id === input.id ? {...t,done:input.done} : t);
    return save(ctx.ownerId,state.version,state.workspace);
  }),
  addNote: ownerProcedure.input(z.object({text:z.string().trim().min(1).max(10000),version:z.number().int().nonnegative()})).mutation(async ({ctx,input}) => {
    const state = await load(ctx.ownerId);
    if (state.version !== input.version) throw new TRPCError({code:"CONFLICT",message:"Reload before saving."});
    state.workspace.notes.unshift({id:randomUUID(),text:input.text,createdAt:new Date().toISOString()});
    return save(ctx.ownerId,state.version,workspaceSchema.parse(state.workspace));
  }),
  setTaskPlan: ownerProcedure.input(z.object({
    id:z.string().max(80),version:z.number().int().nonnegative(),
    responsibility:taskResponsibility,priority:taskPriority,stage:taskStage,
    dueDate:taskDueDate.nullable(),
  })).mutation(async ({ctx,input}) => {
    const state = await load(ctx.ownerId);
    if (state.version !== input.version) throw new TRPCError({code:"CONFLICT",message:"Reload before saving."});
    if (!state.workspace.tasks.some(t => t.id === input.id)) throw new TRPCError({code:"NOT_FOUND"});
    const {id,version,dueDate,...plan}=input;
    state.workspace.tasks=state.workspace.tasks.map(t=>t.id===id?{...t,...plan,dueDate:dueDate??undefined}:t);
    return save(ctx.ownerId,state.version,workspaceSchema.parse(state.workspace));
  }),
  addTask: ownerProcedure.input(z.object({category,title:z.string().trim().min(1).max(240),detail:z.string().max(4000),url:link,responsibility:taskResponsibility.optional(),priority:taskPriority.optional(),version:z.number().int().nonnegative()})).mutation(async ({ctx,input}) => {
    const state = await load(ctx.ownerId);
    if (state.version !== input.version) throw new TRPCError({code:"CONFLICT",message:"Reload before saving."});
    const {version,...task}=input;
    state.workspace.tasks.push({...task,id:randomUUID(),done:false});
    return save(ctx.ownerId,state.version,workspaceSchema.parse(state.workspace));
  }),
});
