import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { governmentAccessToken, clearGovernmentAccess } from "@/lib/governmentAccess";
import GovernmentIntelligence from "./GovernmentIntelligence";
import "./GovernmentIntelligence.css";

export default function GovernmentPrivateAccess(){
  const [allowed,setAllowed]=useState(()=>Boolean(governmentAccessToken()));
  if(!allowed)return <main className="gi-root" style={{display:"block",padding:24}}><section className="gi-panel" style={{maxWidth:460,margin:"48px auto"}}><LockKeyhole size={28}/><h2 style={{marginTop:12}}>Open your private link</h2><p className="gi-sub">Use the complete link created from your signed-in Government Intelligence workspace. It expires after 24 hours.</p><a className="gi-button" style={{marginTop:18}} href="/admin/government-intelligence">Open signed-in workspace</a></section></main>;
  return <GovernmentIntelligence privateAccess onLeave={()=>{clearGovernmentAccess();setAllowed(false);}}/>;
}
