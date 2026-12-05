// GPT-Live migration pilot. Not wired to production routes.
// References verified December 5, 2026:
// https://developers.openai.com/api/reference/resources/live/methods/create
// https://developers.openai.com/api/docs/guides/live-migration
// https://developers.openai.com/api/docs/guides/voice-latency-cost

export const LIVE_MODEL="gpt-live-1.1";
export const LIVE_SESSION_ENDPOINT="https://api.openai.com/v1/live/sessions";
export const LIVE_SIDE_BAND_BASE="wss://api.openai.com/v1/live/sessions/";
export const LIVE_ACTIVE_PER_MINUTE=.05;
export const LIVE_STANDBY_PER_MINUTE=.02;
export const LIVE_PILOT_MAX_SECONDS=240;
export const LIVE_PILOT_BACKEND_ALLOWANCE_USD=.05;

export function estimateLiveVoiceUsd(activeSeconds:number,standbySeconds:number){
  if(!Number.isFinite(activeSeconds)||activeSeconds<0||!Number.isFinite(standbySeconds)||standbySeconds<0)throw new Error("Invalid voice duration");
  return (activeSeconds*LIVE_ACTIVE_PER_MINUTE+standbySeconds*LIVE_STANDBY_PER_MINUTE)/60;
}

// Client delegation is deliberate: Turbo Response controls database reads,
// model routing, backend budgets and confirmations. No paid hosted tools,
// no automatic recording storage, and no arbitrary browser control messages.
export function buildGovernmentLiveSession(sdp:string){
  if(!sdp.startsWith("v=0")||sdp.length>50000)throw new Error("Invalid WebRTC offer");
  return {
    session:{
      model:LIVE_MODEL,store:false,audio:{output:{voice:"marin"}},
      instructions:[
        "You are Turbo Voice, the spoken interface to Government Intelligence.",
        "Speak in short, clear sentences. Let the caller interrupt. Do not repeat the whole plan.",
        "Delegate case-specific questions, current priorities, deadlines, program eligibility, funding, legal rules, and requests to change or navigate the workspace to the authorized backend.",
        "Do not delegate greetings, simple clarifications, or repeating still-current backend facts.",
        "Wait for verified backend results before stating a fact about the case. Distinguish a research lead from a confirmed requirement.",
        "Never claim that an application, appeal, note or complaint was submitted or saved unless the backend confirms it. Do not provide legal representation or promise benefits.",
        "Do not ask for passwords, account numbers or Social Security numbers."
      ].join("\n"),
      delegation:{type:"client",acknowledgement_delay_ms:400},
      client:{data_channel:{allowed_client_events:[],allowed_server_events:[
        {type:"session.started"},{type:"session.closed"},{type:"session.output_transcript.delta"},{type:"session.usage.updated"},{type:"error"}
      ]}}
    },
    transport:{type:"webrtc",sdp}
  };
}
export function parseGovernmentLiveAnswer(value:unknown){
 const v=value as {session?:{id?:unknown};transport?:{type?:unknown;sdp?:unknown}}|null;
 const id=v?.session?.id,sdp=v?.transport?.sdp;
 if(typeof id!=="string"||!/^live_[a-zA-Z0-9_-]{1,200}$/.test(id)||v?.transport?.type!=="webrtc"||typeof sdp!=="string"||!sdp.startsWith("v=0"))throw new Error("Unrecognized Live WebRTC answer");
 return {id,sdp,sideband:LIVE_SIDE_BAND_BASE+encodeURIComponent(id)+"/attach"};
}
// Required integration before enabling: attach the authenticated backend socket,
// collect input/output transcripts only for the current task, execute scoped
// delegation, account for cumulative voice seconds and backend usage separately,
// request session.close and wait for session.closed. No paid startup in this module.
