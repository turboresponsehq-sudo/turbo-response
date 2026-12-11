import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "../db";

// Reserve whole call slots atomically before contacting a paid provider.
// Reservations are NOT billing amounts: Realtime is token-based, not time-based.
const DAILY_CALL_SLOTS=4;
const LEASE_SECONDS=360;
const rows=(r:unknown):any[]=>Array.isArray(r)?r:(r as {rows?:any[]})?.rows??[];
async function db(){const d=await getDb();if(!d)throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Voice budget storage is unavailable."});return d;}
async function ensure(){
 const d=await db();
 await d.execute(sql`CREATE TABLE IF NOT EXISTS public.gov_voice_budget_days (
 owner_id integer NOT NULL, day date NOT NULL, reserved_calls integer NOT NULL DEFAULT 0,
 estimated_usd numeric(12,6) NOT NULL DEFAULT 0, lease_id uuid, lease_until timestamptz,
 PRIMARY KEY(owner_id,day))`);
 await d.execute(sql`CREATE TABLE IF NOT EXISTS public.gov_voice_usage_events (
 owner_id integer NOT NULL, day date NOT NULL, reservation_id uuid NOT NULL,
 response_id text NOT NULL, estimated_usd numeric(12,6) NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(reservation_id,response_id))`);
 return d;
}
export type VoiceReservation={id:string;day:string;owner:number};
export async function reserveVoiceCall(owner:number):Promise<VoiceReservation>{
 const d=await ensure(),id=randomUUID();
 // Lock the daily row in the same statement as admission. No read-then-write race.
 const r=rows(await d.execute(sql`INSERT INTO public.gov_voice_budget_days(owner_id,day,reserved_calls,lease_id,lease_until)
 VALUES(${owner},(now() AT TIME ZONE 'America/New_York')::date,1,${id}::uuid,now()+make_interval(secs=>${LEASE_SECONDS}))
 ON CONFLICT(owner_id,day) DO UPDATE SET reserved_calls=gov_voice_budget_days.reserved_calls+1,lease_id=excluded.lease_id,lease_until=excluded.lease_until
 WHERE gov_voice_budget_days.reserved_calls<${DAILY_CALL_SLOTS} AND gov_voice_budget_days.estimated_usd<0.75
 AND (gov_voice_budget_days.lease_until IS NULL OR gov_voice_budget_days.lease_until<=now())
 RETURNING day::text AS day`))[0];
 if(!r)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Daily voice allowance reached or another call is still open. Your saved plan remains available."});
 return {id,day:String(r.day),owner};
}
export async function releaseVoiceCall(r:VoiceReservation){
 const d=await db();
 await d.execute(sql`UPDATE public.gov_voice_budget_days SET lease_id=NULL,lease_until=NULL
 WHERE owner_id=${r.owner} AND day=${r.day}::date AND lease_id=${r.id}::uuid`);
 // Deliberately do not refund slots for ambiguous failures or retries.
}
export async function recordVoiceResponse(r:VoiceReservation,responseId:string,usd:number):Promise<number>{
 if(!/^[a-zA-Z0-9_-]{1,200}$/.test(responseId)||!Number.isFinite(usd)||usd<0)throw new Error("Invalid usage event");
 const d=await db();
 const result=rows(await d.execute(sql`WITH event AS (
 INSERT INTO public.gov_voice_usage_events(owner_id,day,reservation_id,response_id,estimated_usd)
 VALUES(${r.owner},${r.day}::date,${r.id}::uuid,${responseId},${usd}::numeric)
 ON CONFLICT(reservation_id,response_id) DO NOTHING RETURNING estimated_usd
 )
 UPDATE public.gov_voice_budget_days SET estimated_usd=gov_voice_budget_days.estimated_usd+COALESCE((SELECT sum(estimated_usd) FROM event),0)
 WHERE owner_id=${r.owner} AND day=${r.day}::date RETURNING estimated_usd`))[0];
 if(!result)throw new Error("Voice budget row missing");
 return Number(result.estimated_usd);
}
