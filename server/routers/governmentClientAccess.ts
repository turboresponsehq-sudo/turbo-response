import { randomBytes,createHash } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "../db";
import { validCreatorPassword } from "../modules/creator/creatorPortalCredentials";
import { sendRawEmail } from "../services/auditEmailService";
import type { TrpcContext } from "../_core/context";
const cookie="gi_client_session";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const version=()=>randomBytes(24).toString("hex");
const base="https://turboresponsehq.ai";
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));
export function rows(r:unknown):any[]{return Array.isArray(r)?r:(r as {rows?:any[]})?.rows??[];}
async function database(){const db=await getDb();if(!db)throw new TRPCError({code:"SERVICE_UNAVAILABLE"});return db;}
export async function ensureClientSchema(){
 const db=await database();
 await db.execute(sql`CREATE TABLE IF NOT EXISTS public.gov_intel_clients (
 id serial PRIMARY KEY, request_id uuid NOT NULL UNIQUE REFERENCES public.gov_intel_service_requests(id),
 email text NOT NULL UNIQUE, status text NOT NULL DEFAULT 'invited',
 invite_hash text, invite_expires timestamptz, password_hash text,
 session_version text NOT NULL, failed_attempts integer NOT NULL DEFAULT 0,
 locked_until timestamptz, payload jsonb NOT NULL, version integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now())`);
 return db;
}
export async function clientTableExists(){const db=await database();return Boolean(rows(await db.execute(sql`SELECT to_regclass('public.gov_intel_clients') AS name`))[0]?.name);}
function requireSecret(){if(!process.env.JWT_SECRET)throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Client sign-in is unavailable."});return process.env.JWT_SECRET;}
function session(ctx:TrpcContext,id:number,v:string){
 const token=jwt.sign({purpose:"government_client",clientId:id,version:v},requireSecret(),{expiresIn:"7d",algorithm:"HS256"});
 ctx.res.cookie(cookie,token,{httpOnly:true,secure:true,sameSite:"strict",path:"/api/trpc",maxAge:7*86400000});
}
export function clearClientSession(ctx:TrpcContext){ctx.res.clearCookie(cookie,{httpOnly:true,secure:true,sameSite:"strict",path:"/api/trpc"});}
const authAttempts=new Map<string,number[]>();
function limitAuth(ctx:TrpcContext){const now=Date.now(),key=hash(ctx.req.ip||"unknown");for(const [k,v] of authAttempts)if(!v.some(t=>now-t<900000))authAttempts.delete(k);const recent=(authAttempts.get(key)||[]).filter(t=>now-t<900000);if(recent.length>=20||authAttempts.size>=10000)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Too many attempts. Try again later."});authAttempts.set(key,[...recent,now]);}
const denied=()=>new TRPCError({code:"UNAUTHORIZED",message:"Please sign in with your client account."});
export async function authenticateGovernmentClient(ctx:TrpcContext):Promise<number>{
 const raw=(ctx.req.headers.cookie||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookie+"="))?.slice(cookie.length+1);
 if(!raw)throw denied();
 let claims:any;try{claims=jwt.verify(decodeURIComponent(raw),requireSecret(),{algorithms:["HS256"]});}catch{throw denied();}
 if(claims.purpose!=="government_client"||!Number.isInteger(claims.clientId)||claims.clientId<1||typeof claims.version!=="string")throw denied();
 if(!await clientTableExists())throw denied();
 const db=await database();
 const r=rows(await db.execute(sql`SELECT id FROM public.gov_intel_clients WHERE id=${claims.clientId} AND status='active' AND session_version=${claims.version} LIMIT 1`))[0];
 if(!r)throw denied();return Number(r.id);
}
export async function inviteGovernmentClient(requestId:string,email:string,payload:unknown,channel:"email"|"text"){
 requireSecret();
 const db=await ensureClientSchema();const token=randomBytes(32).toString("hex");const normalized=email.trim().toLowerCase();
 const result=rows(await db.execute(sql`INSERT INTO public.gov_intel_clients(request_id,email,status,invite_hash,invite_expires,session_version,payload)
 VALUES(${requestId}::uuid,${normalized},'invited',${hash(token)},now()+interval '24 hours',${version()},${JSON.stringify(payload)}::jsonb)
 ON CONFLICT(request_id) DO UPDATE SET status='invited',invite_hash=excluded.invite_hash,invite_expires=excluded.invite_expires,password_hash=NULL,session_version=excluded.session_version,failed_attempts=0,locked_until=NULL,updated_at=now()
 RETURNING id`));
 if(!result.length)throw new TRPCError({code:"CONFLICT"});
 const url=base+"/government/client#invite="+token;
 let emailSent=false;
 if(channel==="email")try{emailSent=await sendRawEmail({to:normalized,fromName:"Turbo Response | Government Intelligence",subject:"Your private Government Intelligence workspace",html:`<p>Your workspace is ready.</p><p><a href="${url}">Create your password</a></p><p>This one-time link expires in 24 hours. After setting your password, sign in with your email address at <a href="${base}/government/client">your portal</a>.</p>`});}catch{}
 return {url,emailSent,hours:24};
}
export async function claimGovernmentClient(ctx:TrpcContext,token:string,password:string){
 limitAuth(ctx);requireSecret();if(!/^[a-f0-9]{64}$/.test(token)||!validCreatorPassword(password))throw new TRPCError({code:"BAD_REQUEST",message:"Use a valid invitation and a strong password of at least 8 characters."});
 if(!await clientTableExists())throw denied();
 const db=await database();const passwordHash=await bcrypt.hash(password,12);const v=version();
 const r=rows(await db.execute(sql`UPDATE public.gov_intel_clients SET status='active',invite_hash=NULL,invite_expires=NULL,password_hash=${passwordHash},session_version=${v},failed_attempts=0,locked_until=NULL,updated_at=now()
 WHERE status='invited' AND invite_hash=${hash(token)} AND invite_expires>now() RETURNING id`))[0];
 if(!r)throw new TRPCError({code:"UNAUTHORIZED",message:"Invitation expired or already used. Ask Turbo Response for a new link."});
 session(ctx,Number(r.id),v);return {success:true};
}
export async function loginGovernmentClient(ctx:TrpcContext,email:string,password:string){
 limitAuth(ctx);requireSecret();if(!await clientTableExists())throw denied();
 const db=await database();
 const r=rows(await db.execute(sql`SELECT id,password_hash,session_version,locked_until FROM public.gov_intel_clients WHERE email=${email.trim().toLowerCase()} AND status='active' LIMIT 1`))[0];
 if(!r?.password_hash||r.locked_until&&new Date(r.locked_until).getTime()>Date.now())throw denied();
 if(!await bcrypt.compare(password,r.password_hash)){
 await db.execute(sql`UPDATE public.gov_intel_clients SET failed_attempts=failed_attempts+1,locked_until=CASE WHEN failed_attempts+1>=5 THEN now()+interval '15 minutes' ELSE locked_until END WHERE id=${r.id} AND session_version=${r.session_version}`);throw denied();
 }
 const updated=rows(await db.execute(sql`UPDATE public.gov_intel_clients SET failed_attempts=0,locked_until=NULL WHERE id=${r.id} AND status='active' AND session_version=${r.session_version} RETURNING id`));
 if(!updated.length)throw denied();session(ctx,Number(r.id),r.session_version);return {success:true};
}
export async function revokeGovernmentClient(requestId:string){
 if(!await clientTableExists())return {revoked:true};
 const db=await database();await db.execute(sql`UPDATE public.gov_intel_clients SET status='disabled',invite_hash=NULL,invite_expires=NULL,password_hash=NULL,session_version=${version()} WHERE request_id=${requestId}::uuid`);return {revoked:true};
}
export async function sendGovernmentIntakeEmails(email:string,name:string,reference:string){
 // Separate product branding; use the existing shared mail transport.
 if(process.env.GOV_INTEL_EMAIL_ENABLED!=="true")return {owner:"suppressed",client:"suppressed"};
 const sender="Turbo Response | Government Intelligence";
 const owner=process.env.GOV_INTEL_ADMIN_EMAIL||"turboresponsehq@gmail.com";
 const send=async(to:string,subject:string,html:string)=>{try{return await sendRawEmail({to,subject,html,fromName:sender})?"sent":"failed";}catch{return "failed";}};
 const admin=await send(owner,"New Government Intelligence request",`<p>New intake received. Reference: ${escape(reference)}</p><p><a href="${base}/admin/government-requests">Review request</a></p>`);
 const client=await send(email,"We received your request",`<p>Hi ${escape(name.split(" ")[0])},</p><p>We received your Government Intelligence request. Your reference is ${escape(reference)}. We'll review your information before giving you access to a private workspace. This is not a government application or benefit approval.</p>`);
 return {owner:admin,client};
}
