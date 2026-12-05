import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, X } from "lucide-react";
import { trpc } from "@/lib/trpc";

const pages=["home","intake","context","calendar","news","housing","business","education","accountability","plan"] as const;
export type VoicePage=typeof pages[number];
type Status="idle"|"connecting"|"live"|"ending";
type Props={onNavigate:(page:VoicePage)=>void;onDraft:(text:string)=>boolean};

export default function GovernmentVoice({onNavigate,onDraft}:Props){
  const [visible,setVisible]=useState(false);
  const [sharePlan,setSharePlan]=useState(false);
  const [status,setStatus]=useState<Status>("idle");
  const [error,setError]=useState("");
  const [muted,setMuted]=useState(false);
  const [caption,setCaption]=useState("");
  const [needsStop,setNeedsStop]=useState(false);
  const utils=trpc.useUtils();
  const start=trpc.governmentIntelligence.voiceStart.useMutation();
  const stop=trpc.governmentIntelligence.voiceStop.useMutation();
  const callbacks=useRef({onNavigate,onDraft,start:start.mutateAsync,stop:stop.mutateAsync,readPlan:()=>utils.governmentIntelligence.voiceReadPlan.fetch(undefined,{staleTime:0,gcTime:0})});
  callbacks.current={onNavigate,onDraft,start:start.mutateAsync,stop:stop.mutateAsync,readPlan:()=>utils.governmentIntelligence.voiceReadPlan.fetch(undefined,{staleTime:0,gcTime:0})};
  const active=useRef<{pc?:RTCPeerConnection;stream?:MediaStream;audio?:HTMLAudioElement;cancelled:boolean;remote:boolean;timer?:number;tick?:number}|null>(null);
  const mounted=useRef(true);
  const closeLocal=(s:NonNullable<typeof active.current>)=>{
    s.cancelled=true;
    if(s.timer)window.clearTimeout(s.timer);
    if(s.tick)window.clearInterval(s.tick);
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
  async function begin(){
    if(active.current||status!=="idle"||needsStop||start.isPending)return;
    setError("");setCaption("");setMuted(false);
    if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==="undefined"){setError("This browser does not support microphone voice. Try Chrome or another modern browser.");return;}
    const s:NonNullable<typeof active.current>={cancelled:false,remote:false};active.current=s;setStatus("connecting");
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
      dc.onopen=()=>{if(s.cancelled)return;setStatus("live");setCaption("Listening. Ask what to do first or what changed.");};
      dc.onmessage=async event=>{
        if(s.cancelled||active.current!==s)return;
        try{
          const data=JSON.parse(event.data);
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
                if(call.name==="read_plan"){try{result={ok:true,plan:await callbacks.current.readPlan()};}catch{result={ok:false,message:"Could not read the latest saved plan. Use the starting information and explain that it may be out of date."};}}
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
      pc.onconnectionstatechange=()=>{if(!s.cancelled&&(pc.connectionState==="failed"||pc.connectionState==="closed")){setError("Voice connection ended.");void end();}};
      const offer=await pc.createOffer();await pc.setLocalDescription(offer);
      if(s.cancelled)return;
      const result=await callbacks.current.start({sdp:offer.sdp??"",sharePlan});s.remote=true;
      if(s.cancelled){await callbacks.current.stop().catch(()=>{});return;}
      s.timer=window.setTimeout(()=>{if(active.current===s){setCaption("Time is up for this call.");void end();}},result.limitSeconds*1000);

      await pc.setRemoteDescription({type:"answer",sdp:result.sdp});
    }catch(e){
      if(!s.cancelled&&mounted.current)setError(e instanceof Error?e.message:"Voice could not connect.");
      if(active.current===s){closeLocal(s);active.current=null;if(s.remote)try{await callbacks.current.stop();}catch{if(mounted.current)setNeedsStop(true);}if(mounted.current)setStatus("idle");}
    }
  }
  function mute(){
    const next=!muted;active.current?.stream?.getAudioTracks().forEach(t=>{t.enabled=!next;});setMuted(next);
  }
  return <div className="gi-voice">
    <button className={"gi-voice-trigger"+(status==="live"?" gi-voice-live":"")} onClick={()=>{if(visible&&(status!=="idle"||needsStop))void end(true);else setVisible(v=>!v);}} aria-expanded={visible} aria-label="Talk to AI"><Mic size={18}/><span>Voice</span>{status==="live"&&<i/>}</button>
    {visible&&<section className="gi-voice-pop" aria-label="AI voice assistant">
      <div className="gi-voice-heading"><div><strong>Turbo Voice</strong><small>Talk to your AI assistant</small></div><button className="gi-voice-close" onClick={()=>{if(status!=="idle"||needsStop)void end(true);else setVisible(false);}} aria-label="Close voice"><X size={19}/></button></div>
      <p className="gi-voice-info">{status==="idle"?"Ask about your plan. Starting shares your voice and task summary with OpenAI. Do not share passwords or private ID numbers.":"Ask what to do next, show our plan, or add an update."}</p>
      {status==="idle"&&<label className="gi-voice-share"><input type="checkbox" checked={sharePlan} onChange={e=>setSharePlan(e.target.checked)}/><span><strong>Let AI read my plan</strong><small>Also share your saved profile, application details, task links and up to 3 recent updates with OpenAI for this call. Only share information you are comfortable sending.</small></span></label>}
      {caption&&<p className="gi-voice-caption" aria-live="polite">{caption}</p>}
      {error&&<p className="gi-voice-error" role="alert">{error}</p>}
      <div className="gi-voice-actions">
        {status==="idle"&&!needsStop?<button className="gi-button" disabled={start.isPending} onClick={()=>void begin()}><Mic size={16}/> Start voice</button>:<button className="gi-secondary" disabled={status==="ending"} onClick={()=>void end()}>{status==="connecting"?"Cancel":status==="ending"?"Ending…":"End voice"}</button>}
        {status==="live"&&<><button className="gi-secondary" onClick={mute}>{muted?<MicOff size={15}/>:<Mic size={15}/>} {muted?"Unmute":"Mute"}</button></>}
      </div>
      {status==="connecting"&&<p className="gi-sub" role="status">Connecting to OpenAI…</p>}
      {status==="live"&&<button className="gi-text-button" onClick={()=>void active.current?.audio?.play().catch(()=>{})}>Enable audio</button>}
      <p className="gi-voice-foot">Calls have a 10-minute safety limit to help control API costs. AI cannot submit applications or save notes without you.</p>
    </section>}
  </div>;
}
