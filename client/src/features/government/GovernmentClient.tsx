import { useState } from "react";
import { trpc } from "@/lib/trpc";
import GovernmentIntelligence from "./GovernmentIntelligence";
import "./GovernmentPublic.css";

function takeInvite(){
  const token=new URLSearchParams(window.location.hash.slice(1)).get("invite");
  if(token)window.history.replaceState(window.history.state,"",window.location.pathname);
  return token&&/^[a-f0-9]{64}$/.test(token)?token:"";
}
export default function GovernmentClient(){
  const [token,setToken]=useState(takeInvite);
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [message,setMessage]=useState("");
  const utils=trpc.useUtils();
  const q=trpc.governmentIntelligence.get.useQuery(undefined,{retry:false,staleTime:0,gcTime:0,refetchOnMount:"always",enabled:!token});
  const signedIn=()=>{setPassword("");setToken("");setMessage("");void utils.governmentIntelligence.get.invalidate();};
  const claim=trpc.governmentIntelligence.clientClaim.useMutation({onSuccess:signedIn,onError:e=>setMessage(e.message)});
  const login=trpc.governmentIntelligence.clientLogin.useMutation({onSuccess:signedIn,onError:()=>setMessage("Could not sign in. Check your email and password or request a new invitation.")});
  const logout=trpc.governmentIntelligence.clientLogout.useMutation({onSuccess:()=>{utils.governmentIntelligence.get.setData(undefined,undefined);window.location.replace("/government/client");}});
  if(!token&&q.isSuccess&&q.isFetchedAfterMount)return <GovernmentIntelligence privateAccess clientAccess onLeave={()=>logout.mutate()}/>;
  if(!token&&q.isLoading)return <div className="gp-root"><main className="gp-wrap gp-intake">Opening your plan…</main></div>;
  return <div className="gp-root"><main className="gp-wrap gp-intake"><a className="gp-back" href="/government">Government Intelligence home</a><section className="gp-form-card">
  <h1>{token?"Create your password":"Your private workspace"}</h1><p>{token?"Your invitation is one-use and expires in 24 hours.":"Use the email and password you set up from your invitation."}</p>
  <form onSubmit={e=>{e.preventDefault();setMessage("");if(token)claim.mutate({token,password});else login.mutate({email,password});}}>
  {!token&&<label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>}
  <label>Password<input type="password" autoComplete={token?"new-password":"current-password"} required minLength={token?8:1} maxLength={72} value={password} onChange={e=>setPassword(e.target.value)}/></label>
  {message&&<p className="gp-error" role="alert">{message}</p>}
  <button className="gp-button" disabled={claim.isPending||login.isPending}>{token?"Create password and open my plan":"Sign in"}</button>
  </form><p className="gp-form-hint">Need a new invitation? Contact Turbo Response. Do not share your invitation or password.</p>
  </section></main></div>
}
