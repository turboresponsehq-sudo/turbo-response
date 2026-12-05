import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { estimateVoiceResponseUsd, VOICE_SOFT_CALL_LIMIT_USD, VOICE_MAX_RESPONSES } from "../../../../shared/governmentVoiceUsage";

const sharingKey="gi_voice_plan_preference_v1";
function savedSharing():boolean|null{try{const v=localStorage.getItem(sharingKey);return v==="plan"?true:v==="summary"?false:null;}catch{return null;}}
const pages=["home","intake","context","calendar","news","housing","business","education","accountability","plan"] as const;
export type VoicePage=typeof pages[number];
type Status="idle"|"connecting"|"live"|"ending";
type Props={onNavigate:(page:VoicePage)=>void;onDraft:(text:string)=>boolean};

export default function GovernmentVoice({onNavigate,onDraft}:Props){
  const [visible,setVisible]=useState(false);
  const [sharePlan,setSharePlan]=useState<boolean|null>(savedSharing);
  const [status,setStatus]=useState<Status>("idle");
  const [error,setError]=useState("");
  const [muted,setMuted]=useState(false);
  const [caption,setCaption]=useState("");
  const [needsStop,setNeedsStop]=useState(false);
  const [estimatedCost,setEstimatedCost]=useState(0);
  const utils=trpc.useUtils();
  const start=trpc.governmentIntelligence.voiceStart.useMutation();
  const stop=trpc.governmentIntelligence.voiceStop.useMutation();
  const callbacks=useRef({onNavigate,onDraft,start:start.mutateAsync,stop:stop.mutateAsync,readPlan:(query?:string)=>utils.governmentIntelligence.voiceReadPlan.fetch(query?{query}:undefined,{staleTime:0,gcTime:0})});
  callbacks.current={onNavigate,onDraft,start:start.mutateAsync,stop:stop.mutateAsync,readPlan:(query?:string)=>utils.governmentIntelligence.voiceReadPlan.fetch(query?{query}:undefined,{staleTime:0,gcTime:0})};
  const active=useRef<{pc?:RTCPeerConnection;stream?:MediaStream;audio?:HTMLAudioElement;cancelled:boolean;remote:boolean;timer?:number;tick?:number;idle?:number;disconnect?:number;cost:number;responses:number}|null>(null);
  const mounted=useRef(true);
  const closeLocal=(s:NonNullable<typeof active.current>)=>{
    s.cancelled=true;
    if(s.timer)window.clearTimeout(s.timer);
    if(s.tick)window.clearInterval(s.tick);
    if(s.idle)window.clearTimeout(s.idle);
    if(s.disconnect)window.clearTimeout(s.disconnect);
    s.stream?.getTracks().forEach(t=>t.stop());
    if(s.pc){s.pc.onconnectionstatechange=null;s.pc.ontrack=null;s.pc.close();}
    if(s.audio){s.audio.pause();s.audio.srcObject=null;}
  };
  async function end(hide=false){
    const s=active.current;
    if(s){closeLocal(s);active.current=null;}
    if(mounted.current){setMuted(false);setStatus("ending");if(hide)setVisible(false);}
    try{
      if(s?.remote||needsStop){await callbacks.current.stop();if(mounted.current)setNeedsStop(false);}
      if(mounted.current)setStatus("idle");
    }catch(e){if(mounted.current){setNeedsStop(true);setError(e instanceof Error?e.message:"Could not confirm the call ended.");setStatus("idle");setVisible(true);}}
  }
  useEffect(()=>{
    mounted.current=true;
    return()=>{mounted.current=false;const s=active.current;if(s){closeLocal(s);active.current=null;if(s.remote)void callbacks.current.stop().catch(()=>{});}};
  },[]);
  async function begin(usePlan:boolean){
    if(active.current||status!=="idle"||needsStop||start.isPending)return;
    setVisible(true);setError("");setCaption("");setMuted(false);setEstimatedCost(0);
    if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==="undefined"){setError("This browser does not support microphone voice. Try Chrome or another modern browser.");return;}
    const s:NonNullable<typeof active.current>={cancelled:false,remote:false,cost:0,responses:0};active.current=s;setStatus("connecting");
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(s.cancelled){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      const pc=new RTCPeerConnection();s.pc=pc;
      const audio=new Audio();audio.autoplay=true;s.audio=audio;
      pc.ontrack=e=>{audio.srcObject=e.streams[0]??new MediaStream([e.track]);void audio.play().catch(()=>{if(mounted.current)setError("Audio playback blocked. Tap Enable audio.");});};
      stream.getTracks().forEach(track=>pc.addTrack(track,stream));
      const dc=pc.createDataChannel("oai-events");
      const handled=new Set<string>();
      const metered=new Set<string>();
      const armIdle=()=>{if(s.idle)window.clearTimeout(s.idle);s.idle=window.setTimeout(()=>{if(active.current===s){setCaption("Voice ended after inactivity. Tap Voice to resume.");void end();}},60000);};
      dc.onopen=()=>{if(s.cancelled)return;setStatus("live");setCaption("Listening. Ask what to do first or what changed.");armIdle();};
      dc.onmessage=async event=>{
        if(s.cancelled||active.current!==s)return;
        try{
          const data=JSON.parse(event.data);
          if(data.type==="input_audio_buffer.speech_started"||data.type==="input_audio_buffer.speech_stopped"||data.type==="response.created"||data.type==="response.done")armIdle();
          if(data.type==="response.done"&&data.response?.id&&!metered.has(data.response.id)){
            metered.add(data.response.id);s.responses++;
            if(data.response.usage){s.cost+=estimateVoiceResponseUsd(data.response.usage);setEstimatedCost(s.cost);}
            if(s.cost>=VOICE_SOFT_CALL_LIMIT_USD||s.responses>=VOICE_MAX_RESPONSES){setCaption("Voice paused to protect API usage. Tap Voice to start a fresh call.");void end();return;}
          }
          if(data.type==="response.output_audio_transcript.done"&&typeof data.transcript==="string")setCaption(data.transcript.slice(0,1200));
          if(data.type==="input_audio_buffer.speech_started")setCaption("Listening…");
          if(data.type==="error"){setError("Something went wrong with the call. End it and try again.");}
          if(data.type==="response.done"&&data.response?.status==="completed"&&Array.isArray(data.response.output)){
            let count=0;
            for(const call of data.response.output){
              if(call.type!=="function_call"||typeof call.call_id!=="string"||handled.has(call.call_id))continue;
              handled.add(call.call_id);let result:unknown={ok:false,message:"Unsupported action."};
              try{
                const args=JSON.parse(call.arguments);
                if(call.name==="read_plan"){try{result={ok:true,plan:await callbacks.current.readPlan(typeof args.query==="string"?args.query.trim().slice(0,160)||undefined:undefined)};}catch{result={ok:false,message:"Could not read the latest saved plan. Use the starting information and explain that it may be out of date."};}}
                if(call.name==="navigate"&&pages.includes(args.page)){callbacks.current.onNavigate(args.page);result={ok:true,message:"Section opened."};}
                if(call.name==="draft_context"&&typeof args.text==="string"&&args.text.trim()&&args.text.length<=4000){
                  const ok=callbacks.current.onDraft(args.text.trim());result={ok,message:ok?"Note is ready. User must tap Save update.":"Existing draft is full. Ask user to review it first."};
                }
              }catch{}
              if(!s.cancelled&&active.current===s&&dc.readyState==="open"){dc.send(JSON.stringify({type:"conversation.item.create",item:{type:"function_call_output",call_id:call.call_id,output:JSON.stringify(result)}}));count++;}
            }
            if(count&&!s.cancelled&&active.current===s&&dc.readyState==="open")dc.send(JSON.stringify({type:"response.create"}));
          }
        }catch{}
      };
      dc.onclose=()=>{if(!s.cancelled&&active.current===s){setCaption("Voice connection closed.");void end();}};
      pc.onconnectionstatechange=()=>{if(s.cancelled)return;if(s.disconnect)window.clearTimeout(s.disconnect);if(pc.connectionState==="failed"||pc.connectionState==="closed"){setError("Voice connection ended.");void end();}else if(pc.connectionState==="disconnected"){s.disconnect=window.setTimeout(()=>{if(active.current===s&&pc.connectionState==="disconnected")void end();},8000);}};
      const offer=await pc.createOffer();await pc.setLocalDescription(offer);
      if(s.cancelled)return;
      const result=await callbacks.current.start({sdp:offer.sdp??"",sharePlan:usePlan});s.remote=true;
      if(s.cancelled){await callbacks.current.stop().catch(()=>{});return;}
      s.timer=window.setTimeout(()=>{if(active.current===s){setCaption("Time is up for this call.");void end();}},result.limitSeconds*1000);

      await pc.setRemoteDescription({type:"answer",sdp:result.sdp});
    }catch(e){
      if(!s.cancelled&&mounted.current)setError(e instanceof Error?e.message:"Voice could not connect.");
      if(active.current===s){closeLocal(s);active.current=null;if(s.remote)try{await callbacks.current.stop();}catch{if(mounted.current)setNeedsStop(true);}if(mounted.current)setStatus("idle");}
    }
  }
  function rememberAndBegin(usePlan:boolean){
    try{localStorage.setItem(sharingKey,usePlan?"plan":"summary");}catch{}
    setSharePlan(usePlan);void begin(usePlan);
  }
  function changeSharing(){try{localStorage.removeItem(sharingKey);}catch{}setSharePlan(null);setVisible(true);}
  function mute(){
    const next=!muted;active.current?.stream?.getAudioTracks().forEach(t=>{t.enabled=!next;});setMuted(next);
  }
  return <div className="gi-voice">
    <button className={"gi-voice-trigger"+(status==="live"?" gi-voice-live":"")} onClick={()=>{if(status!=="idle"||needsStop){setVisible(true);return;}if(sharePlan===null){setVisible(v=>!v);return;}void begin(sharePlan);}} aria-expanded={visible} aria-label="Talk to AI"><Mic size={18}/><span>Voice</span>{status==="live"&&<i/>}</button>
    {visible&&<section className="gi-voice-pop" aria-label="AI voice assistant">
      <div className="gi-voice-heading"><div><strong>Turbo Voice</strong><small>Talk to your AI assistant</small></div><button className="gi-voice-close" onClick={()=>{if(status!=="idle"||needsStop)void end(true);else setVisible(false);}} aria-label="Close voice"><X size={19}/></button></div>
      <p className="gi-voice-info">{status==="idle"&&sharePlan===null?"Choose once how much information AI can use. Both options send your voice and task summary to OpenAI. Using your plan also shares your saved profile, application details, links and up to 3 recent updates.":"Ask what to do next, show our plan, or add an update."}</p>
      {caption&&<p className="gi-voice-caption" aria-live="polite">{caption}</p>}
      {error&&<p className="gi-voice-error" role="alert">{error}</p>}
      <div className="gi-voice-actions">
        {status==="idle"&&!needsStop?(sharePlan===null?<><button className="gi-button" disabled={start.isPending} onClick={()=>rememberAndBegin(true)}><Mic size={16}/> Talk with my plan</button><button className="gi-secondary" disabled={start.isPending} onClick={()=>rememberAndBegin(false)}>Use task summary only</button></>:<button className="gi-button" disabled={start.isPending} onClick={()=>void begin(sharePlan)}><Mic size={16}/> Talk to AI</button>):<button className="gi-secondary" disabled={status==="ending"} onClick={()=>void end()}>{status==="connecting"?"Cancel":status==="ending"?"Ending…":"End voice"}</button>}
        {status==="live"&&<><button className="gi-secondary" onClick={mute}>{muted?<MicOff size={15}/>:<Mic size={15}/>} {muted?"Unmute":"Mute"}</button></>}
      </div>
      {status==="connecting"&&<p className="gi-sub" role="status">Connecting to OpenAI…</p>}
      {status==="live"&&<button className="gi-text-button" onClick={()=>void active.current?.audio?.play().catch(()=>{})}>Enable audio</button>}
      {sharePlan!==null&&<p className="gi-voice-foot">AI access: {sharePlan?"Saved plan":"Task summary only"}. {status==="idle"&&!needsStop&&<button className="gi-text-button" onClick={changeSharing}>Change</button>}</p>}
      <p className="gi-voice-foot">Estimated call usage: ${estimatedCost.toFixed(3)}. Not an invoice.</p>
      <p className="gi-voice-foot">Voice uses OpenAI. Avoid private ID numbers and passwords. Economy mode: automatic idle disconnect, a 5-minute maximum and an estimated $0.20 per-call stopping threshold.</p>
    </section>}
  </div>;
}
