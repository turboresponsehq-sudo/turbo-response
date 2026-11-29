type Contact = { full_name: string; phone: string; email?: string | null; profession?: string | null; company?: string | null };
type Person = { resourceName?: string; phoneNumbers?: {value?: string}[]; emailAddresses?: {value?: string}[] };
const phoneKey = (value: string) => value.replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");
const emailKey = (value: string) => value.trim().toLowerCase();
export const googleNetworkSyncEnabled = () => process.env.NETWORK_GOOGLE_SYNC_ENABLED === "true" &&
  !!process.env.NETWORK_GOOGLE_CLIENT_ID && !!process.env.NETWORK_GOOGLE_CLIENT_SECRET && !!process.env.NETWORK_GOOGLE_REFRESH_TOKEN;

async function syncOne(contact: Contact) {
  if (!googleNetworkSyncEnabled()) throw new Error("Google Contacts write access is not configured");
  const phone = phoneKey(contact.phone || ""), email = emailKey(contact.email || "");
  if (!phone && !email) throw new Error("Contact requires a phone or email");
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method:"POST", signal:AbortSignal.timeout(10000),
    headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({client_id:process.env.NETWORK_GOOGLE_CLIENT_ID!, client_secret:process.env.NETWORK_GOOGLE_CLIENT_SECRET!, refresh_token:process.env.NETWORK_GOOGLE_REFRESH_TOKEN!, grant_type:"refresh_token"})
  });
  if(!tokenRes.ok)throw new Error("Google authorization failed");
  const token=(await tokenRes.json() as {access_token?:string}).access_token;
  if(!token)throw new Error("Google authorization failed");
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
  const matches=new Set<string>();
  let pageToken="";
  for(let page=0;page<20;page++){
    const params=new URLSearchParams({personFields:"phoneNumbers,emailAddresses",pageSize:"1000",sources:"READ_SOURCE_TYPE_CONTACT"});
    if(pageToken)params.set("pageToken",pageToken);
    const r=await fetch("https://people.googleapis.com/v1/people/me/connections?"+params,{headers,signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw new Error("Google contact lookup failed; no write attempted");
    const result=await r.json() as {connections?:Person[];nextPageToken?:string};
    for(const person of result.connections||[]){
      if((phone&&person.phoneNumbers?.some(p=>phoneKey(p.value||"")===phone))||(email&&person.emailAddresses?.some(e=>emailKey(e.value||"")===email))){
        if(!person.resourceName)throw new Error("Could not safely identify existing contact");
        matches.add(person.resourceName);
      }
    }
    pageToken=result.nextPageToken||"";
    if(!pageToken)break;
  }
  if(pageToken)throw new Error("Google contact list exceeds safe lookup limit; no write attempted");
  if(matches.size>1)throw new Error("Multiple Google contacts match; review manually");
  if(matches.size===1)return {status:"already_exists" as const};
  // Create only: never overwrite Google-side data or export private relationship notes.
  const result=await fetch("https://people.googleapis.com/v1/people:createContact",{
    method:"POST",headers,signal:AbortSignal.timeout(15000),body:JSON.stringify({
      names:[{givenName:contact.full_name}],
      ...(contact.phone?{phoneNumbers:[{value:contact.phone,type:"mobile"}]}:{}),
      ...(contact.email?{emailAddresses:[{value:contact.email}]}:{}),
      ...(contact.company||contact.profession?{organizations:[{name:contact.company||undefined,title:contact.profession||undefined}]}:{})
    })
  });
  if(!result.ok)throw new Error("Google contact creation failed");
  return {status:"created" as const};
}
// Serialize writes within this server process; do not blindly retry ambiguous failures.
let tail:Promise<unknown>=Promise.resolve();
export function syncNetworkContactToGoogle(contact:Contact){
  const job=tail.then(()=>syncOne(contact));
  tail=job.catch(()=>undefined);
  return job;
}
