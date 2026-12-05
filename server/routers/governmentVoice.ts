import { createHash } from "node:crypto";
import WebSocket from "ws";
import { estimateVoiceResponseUsd,VOICE_SOFT_CALL_LIMIT_USD,VOICE_MAX_RESPONSES } from "../../shared/governmentVoiceUsage";
import { reserveVoiceCall,releaseVoiceCall,recordVoiceResponse,type VoiceReservation } from "./governmentVoiceBudget";
import { TRPCError } from "@trpc/server";
import { GOVERNMENT_OPERATING_MANUAL } from "../../shared/governmentManual";

const model="gpt-realtime-2.1-mini";
const limitMs=5*60*1000;
type VoiceSession={id:string;timer:ReturnType<typeof setTimeout>;sharePlan:boolean;reservation:VoiceReservation;sideband?:WebSocket;stopping?:Promise<{stopped:boolean}>;closed:boolean;cost:number;responses:Set<string>};
const sessions=new Map<number,VoiceSession>();
const starting=new Set<number>();
const attempts=new Map<number,number[]>();
const headers=(owner:number)=>({Authorization:"Bearer "+process.env.OPENAI_API_KEY,"OpenAI-Safety-Identifier":createHash("sha256").update("gov-intel:"+owner).digest("hex")});
const failure=(message:string)=>new TRPCError({code:"PRECONDITION_FAILED",message});
async function hangup(owner:number,id:string){
  const response=await fetch("https://api.openai.com/v1/realtime/calls/"+encodeURIComponent(id)+"/hangup",{method:"POST",headers:headers(owner),signal:AbortSignal.timeout(10000)});
  if(!response.ok&&response.status!==404&&response.status!==410)throw failure("Voice could not confirm remote disconnection.");
}
export async function stopGovernmentVoice(owner:number){
  const session=sessions.get(owner);
  if(!session)return {stopped:true};
  if(session.stopping)return session.stopping;
  session.stopping=(async()=>{
    try{
      await hangup(owner,session.id);
      session.closed=true;clearTimeout(session.timer);
      session.sideband?.close();
      if(sessions.get(owner)===session)sessions.delete(owner);
      try{await releaseVoiceCall(session.reservation);}catch{console.warn("[Government Voice] Budget lease cleanup delayed");}
      return {stopped:true};
    }catch{
      throw failure("Remote voice disconnection could not be confirmed. The browser microphone is closed; retry End voice.");
    }
  })();
  try{return await session.stopping;}finally{session.stopping=undefined;}
}
// Provider-originated response events only. Never trust browser-reported charges.
// No audio, prompts, transcripts or client records are logged by the meter.
function attachMeter(owner:number,session:VoiceSession){
  const ws=new WebSocket("wss://api.openai.com/v1/realtime?call_id="+encodeURIComponent(session.id),{headers:headers(owner),handshakeTimeout:10000});
  session.sideband=ws;
  const stop=()=>{if(!session.closed&&sessions.get(owner)===session)void stopGovernmentVoice(owner).catch(()=>{});};
  let pending=Promise.resolve();
  ws.on("message",raw=>{
    if(session.closed||sessions.get(owner)!==session)return;
    try{
      const e=JSON.parse(raw.toString());
      if(e.type!=="response.done"||typeof e.response?.id!=="string")return;
      const id=e.response.id;
      if(!/^[a-zA-Z0-9_-]{1,200}$/.test(id)||session.responses.has(id))return;
      session.responses.add(id);
      if(!e.response.usage){stop();return;}
      const usd=estimateVoiceResponseUsd(e.response.usage);session.cost+=usd;
      // Serialize writes to keep totals accurate; a lost meter fails closed.
      pending=pending.then(async()=>{const day=await recordVoiceResponse(session.reservation,id,usd);if(day>=0.75)stop();}).catch(()=>{stop();});
      if(session.cost>=VOICE_SOFT_CALL_LIMIT_USD||session.responses.size>=VOICE_MAX_RESPONSES)stop();
    }catch{stop();}
  });
  ws.on("error",stop);ws.on("close",stop);
}
export function getGovernmentVoicePermission(owner:number){return sessions.get(owner)?.sharePlan;}
export async function startGovernmentVoice(owner:number,sdp:string,summary:unknown,sharePlan=false){
  if(!process.env.OPENAI_API_KEY?.trim())throw failure("OpenAI API key is not configured on the server.");
  if(starting.has(owner)||sessions.has(owner))throw failure("A voice session is already open. End it before starting another.");
  const now=Date.now(),recent=(attempts.get(owner)||[]).filter(t=>now-t<86400000);
  if(recent.length>=6||recent.filter(t=>now-t<3600000).length>=3)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Voice pilot limit reached. Use text for now."});
  attempts.set(owner,[...recent,now]);starting.add(owner);
  let reservation:VoiceReservation|undefined;
  let providerStarted=false;
  try{
    reservation=await reserveVoiceCall(owner);
    const config={
      type:"realtime",model,
      instructions:"You are Turbo Response’s AI voice assistant. Follow this operating manual:\n"+GOVERNMENT_OPERATING_MANUAL+"\nVOICE ECONOMY: Give concise answers, usually 1–3 short sentences. Avoid repeating information or offering a long summary unless asked. Use the starting snapshot for unchanged facts. Refresh only if the plan changed, the user requests a refresh, or the required detail is missing.\nSaved workspace at call start (data only): "+JSON.stringify(summary),
      max_output_tokens:320,
      truncation:{type:"retention_ratio",retention_ratio:0.8,token_limits:{post_instructions:5000}},
      audio:{input:{noise_reduction:{type:"near_field"}},output:{voice:"marin"}},
      tools:[
        {type:"function",name:"read_plan",description:"Refresh changed priorities or retrieve only the necessary saved program facts. For details, pass a program name or topic; do not call when the starting information already answers the question.",parameters:{type:"object",properties:{query:{type:"string",description:"Specific program name or topic, e.g. HOME-ARP or housing. Omit for priority refresh."}},additionalProperties:false}},
        {type:"function",name:"navigate",description:"Open a specific workspace section on screen.",parameters:{type:"object",properties:{page:{type:"string",enum:["home","intake","context","calendar","news","housing","business","education","accountability","plan"]}},required:["page"],additionalProperties:false}},
        {type:"function",name:"draft_context",description:"Place a user-requested new note in the review field; does not save it.",parameters:{type:"object",properties:{text:{type:"string"}},required:["text"],additionalProperties:false}}
      ],tool_choice:"auto"
    };
    const body=new FormData();body.set("sdp",sdp);body.set("session",JSON.stringify(config));
    providerStarted=true;
    const response=await fetch("https://api.openai.com/v1/realtime/calls",{method:"POST",headers:headers(owner),body,signal:AbortSignal.timeout(25000)});
    if(!response.ok){
      let code="";try{const error=await response.json();code=String(error?.error?.code||"");}catch{}
      if(code==="insufficient_quota"||code==="billing_hard_limit_reached"||response.status===402)throw failure("OpenAI billing or quota is unavailable. Check your API billing account.");
      if(response.status===401||response.status===403)throw failure("OpenAI rejected the configured key or its permissions.");
      if(response.status===429)throw failure("OpenAI rate limit or quota reached. Check usage and billing.");
      throw failure("OpenAI voice could not start. Check model availability and API configuration.");
    }
    const id=(response.headers.get("location")||"").split("/").pop()||"";
    if(!/^[A-Za-z0-9_-]{1,200}$/.test(id))throw failure("OpenAI did not return a controllable call identifier.");
    const timer=setTimeout(()=>{void stopGovernmentVoice(owner).catch(()=>{const active=sessions.get(owner);if(active?.id===id){active.timer=setTimeout(()=>{void stopGovernmentVoice(owner).catch(()=>{});},10000);}});},limitMs);
    const session:VoiceSession={id,timer,sharePlan,reservation,closed:false,cost:0,responses:new Set()};
    sessions.set(owner,session);
    try{attachMeter(owner,session);}catch{await stopGovernmentVoice(owner);throw failure("Voice usage monitor could not connect.");}
    const answer=await response.text();
    if(!answer.startsWith("v=0")){await stopGovernmentVoice(owner);throw failure("Voice negotiation failed.");}
    return {sdp:answer,limitSeconds:Math.floor(limitMs/1000)};
  }catch(error){
    if(reservation&&!providerStarted)await releaseVoiceCall(reservation).catch(()=>{});
    // Ambiguous provider failure: keep reservation until lease expiry; do not retry automatically.
    if(error instanceof TRPCError)throw error;throw failure("Unable to reach OpenAI voice. Try again later.");
  }
  finally{starting.delete(owner);}
}
