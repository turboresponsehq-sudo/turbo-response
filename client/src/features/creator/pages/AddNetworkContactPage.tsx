import { FormEvent, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { getAdminSessionAuthorizationHeader } from "@/lib/adminSession";
import "../styles/creatorOperations.css";

const digits = ["1","2","3","4","5","6","7","8","9","+","0"];
type Category={id:number;name:string;slug:string};

export default function AddNetworkContactPage() {
  const [, setLocation] = useLocation();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [syncNotice,setSyncNotice]=useState("");
  const [error, setError] = useState("");
  const [captureText,setCaptureText]=useState("");
  const [imageBusy,setImageBusy]=useState(false);
  const [captureNotice,setCaptureNotice]=useState("");
  const [duplicateId,setDuplicateId]=useState<number|null>(null);
  const [categories,setCategories]=useState<Category[]>([]);
  const [form, setForm] = useState({
    fullName: "", phone: "", email:"", whereMet: "", profession: "", company: "", notes: "", followUpAt: "",
    categoryIds: [] as number[], isFavorite:false, isPriority:false, socialText:"",
  });

  useEffect(()=>{
    fetch("/api/creator/admin/network/categories",{headers:{...getAdminSessionAuthorizationHeader()}})
      .then(async r=>{const b=await r.json(); if(!r.ok) throw new Error(b.error||"Unable to load categories"); setCategories(b.categories||[]);})
      .catch(e=>setError(e.message));
  },[]);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function dial(value: string) {
    update("phone", form.phone + value);
  }


  function importCapture(raw:string){
    setError(""); setCaptureNotice(""); setDuplicateId(null);
    try{
      let data:Record<string,unknown>;
      if (/^BEGIN:VCARD/im.test(raw)){
        const cards=raw.match(/BEGIN:VCARD/gi)||[];
        if(cards.length!==1) throw new Error("Import one contact at a time.");
        const entries:Record<string,string[]>={};
        for(const line of raw.replace(/\r?\n[ \t]/g,"").split(/\r?\n/)){
          const colon=line.indexOf(":"); if(colon<0) continue;
          const key=line.slice(0,colon).split(";")[0].split(".").pop()?.toUpperCase()||"";
          const value=line.slice(colon+1).replace(/\\[nN]/g,"\n").replace(/\\([,;\\])/g,"$1");
          (entries[key] ||= []).push(value);
        }
        data={fullName:entries.FN?.[0],phone:entries.TEL?.[0]?.replace(/^tel:/i,""),email:entries.EMAIL?.[0],profession:entries.TITLE?.[0],company:entries.ORG?.[0]?.split(";")[0],notes:entries.NOTE?.[0],socialLinks:entries.URL||[]};
      }else{
        const parsed=JSON.parse(raw);
        if(!parsed||Array.isArray(parsed)||typeof parsed!=="object") throw new Error("Paste one contact JSON object.");
        data=parsed;
      }
      const values:Partial<typeof form>={};
      const fields=["fullName","phone","email","whereMet","profession","company","notes"] as const;
      for(const key of fields){const v=data[key];if(typeof v==="string"&&v.trim()) values[key]=key==="phone"?v.replace(/[^0-9+]/g,""):v.trim();}
      if(Array.isArray(data.socialLinks)){
        values.socialText=data.socialLinks.map(x=>typeof x==="string"?x:(x&&typeof x==="object"&&"url" in x?String(x.url):"")).filter(x=>/^https?:\/\//i.test(x)).join("\n");
      }
      if(!Object.keys(values).length) throw new Error("No supported contact fields found.");
      setForm(current=>({...current,...values}));setCaptureNotice("Contact imported. Review the fields, add where you met and save.");
    }catch(e){setError(e instanceof Error?e.message:"Could not import contact.");}
  }

  async function captureImage(file:File){
    if(imageBusy)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>1500000){setError("Choose a JPEG, PNG or WebP under 1.5 MB.");return;}
    setImageBusy(true);setError("");setCaptureNotice("");
    try{
      const image=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Could not read image"));reader.readAsDataURL(file);});
      const response=await fetch("/api/creator/admin/network/capture",{method:"POST",headers:{"Content-Type":"application/json",...getAdminSessionAuthorizationHeader()},body:JSON.stringify({image})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Unable to extract contact");
      importCapture(JSON.stringify(result.contact));
    }catch(e){setError(e instanceof Error?e.message:"Unable to extract contact");}
    finally{setImageBusy(false);}
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setSyncNotice("");
    setError(""); setDuplicateId(null);
    try {
      const response = await fetch("/api/creator/admin/network", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAdminSessionAuthorizationHeader() },
        body: JSON.stringify({
          ...form,
          socialLinks:form.socialText.split(/\n+/).map(url=>url.trim()).filter(Boolean).map(url=>({url,platform:"",handle:""})),
          followUpAt: form.followUpAt ? new Date(form.followUpAt).toISOString() : null,
        }),
      });
      const body = await response.json();
      if (!response.ok) {if(response.status===409&&body.existingContactId) setDuplicateId(Number(body.existingContactId)); throw new Error(body.error || "Unable to save contact.");}
      setForm({ fullName:"", phone:"", email:"", whereMet:"", profession:"", company:"", notes:"", followUpAt:"", categoryIds:[], isFavorite:false, isPriority:false, socialText:"" });
      setCaptureText(""); setCaptureNotice("");
      setSaved(true);
      if(body.googleSync==="created")setSyncNotice("Also saved to Google Contacts.");
      else if(body.googleSync==="already_exists")setSyncNotice("Already exists in Google Contacts; not overwritten.");
      else if(body.googleSync==="unconfirmed")setSyncNotice("Saved to My Network. Google sync not confirmed; check Google Contacts before retrying.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save contact.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="zcontact-page">
      <header className="zcontact-topbar">
        <button type="button" onClick={() => setLocation("/admin/zakhy")} aria-label="Back to dashboard">←</button>
        <div>
          <strong>ZAKHY</strong>
          <span>My Network</span>
        </div>
        <span className="zcontact-bolt">⚡</span>
      </header>

      <section className="zcontact-shell">
        <div className="zcontact-intro">
          <p>ADD TO MY NETWORK</p>
          <h1>New Contact</h1>
          <span>Save who they are, where you met, and when to follow up.</span>
        </div>

        {saved && <div className="zcontact-success">✓ Contact saved. Ready for the next person. {syncNotice}</div>}
        {error && <div className="zops-alert">{error}</div>}

        <form className="zcontact-form" onSubmit={submit}>
          <fieldset className="zcontact-fieldset">
            <legend>Quick capture</legend>
            <label>Extract a business card or screenshot (sent to OpenAI for extraction; review before saving)
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={imageBusy} onChange={e=>{const file=e.target.files?.[0];if(file)void captureImage(file);e.target.value="";}}/>
            </label>
            {imageBusy&&<p role="status">Reading contact…</p>}
            <label>Paste contact JSON from your AI assistant or vCard text
              <textarea rows={3} value={captureText} onChange={e=>setCaptureText(e.target.value)} placeholder='{"fullName":"Name","phone":"Number","email":"Email"}'/>
            </label>
            <button type="button" onClick={()=>importCapture(captureText)} disabled={!captureText.trim()}>Fill contact fields</button>
            <label>Or import one .vcf contact
              <input type="file" accept=".vcf,text/vcard,text/x-vcard" onChange={async e=>{const file=e.target.files?.[0];if(file){if(file.size>100000){setError("Contact file is too large.");return;}try{importCapture(await file.text());}catch{setError("Could not read contact file.");}}e.target.value="";}}/>
            </label>
            {captureNotice&&<p role="status">{captureNotice}</p>}
            {duplicateId&&<button type="button" onClick={()=>setLocation("/admin/zakhy/network/"+duplicateId)}>Open existing contact</button>}
          </fieldset>
          <label>Name
            <input autoFocus required value={form.fullName} onChange={(e)=>update("fullName",e.target.value)} placeholder="Full name" />
          </label>

          <div className="zcontact-dialer">
            <label>Phone number
              <div className="zcontact-phone-display">
                <span>☎</span>
                <input required inputMode="tel" value={form.phone} onChange={(e)=>update("phone",e.target.value.replace(/[^0-9+]/g,""))} placeholder="Phone number" />
                <button type="button" onClick={()=>update("phone",form.phone.slice(0,-1))} aria-label="Delete last digit">⌫</button>
              </div>
            </label>
            <div className="zcontact-keypad">
              {digits.map((digit)=><button type="button" key={digit} onClick={()=>dial(digit)}>{digit}</button>)}
              <button type="button" className="zcontact-keypad-delete" onClick={()=>update("phone",form.phone.slice(0,-1))}>⌫</button>
            </div>
          </div>

          <label>Email
            <input type="email" value={form.email} onChange={(e)=>update("email",e.target.value)} placeholder="Optional" />
          </label>

          <label>Where did you meet?
            <input required value={form.whereMet} onChange={(e)=>update("whereMet",e.target.value)} placeholder="Event, restaurant, studio..." />
          </label>

          <label>Profession
            <input required value={form.profession} onChange={(e)=>update("profession",e.target.value)} placeholder="Artist, owner, marketer..." />
          </label>

          <label>Company / Brand
            <input value={form.company} onChange={(e)=>update("company",e.target.value)} placeholder="Optional" />
          </label>

          <fieldset className="zcontact-fieldset"><legend>Categories</legend><div className="zcontact-category-grid">
            {categories.map(cat=><label key={cat.id}><input type="checkbox" checked={form.categoryIds.includes(Number(cat.id))} onChange={e=>setForm({...form,categoryIds:e.target.checked?[...form.categoryIds,Number(cat.id)]:form.categoryIds.filter(id=>id!==Number(cat.id))})}/><span>{cat.name}</span></label>)}
          </div></fieldset>

          <div className="zcontact-toggle-row">
            <label><input type="checkbox" checked={form.isFavorite} onChange={e=>setForm({...form,isFavorite:e.target.checked})}/> Favorite</label>
            <label><input type="checkbox" checked={form.isPriority} onChange={e=>setForm({...form,isPriority:e.target.checked})}/> Priority</label>
          </div>

          <label>What did you talk about?
            <textarea rows={3} value={form.notes} onChange={(e)=>update("notes",e.target.value)} placeholder="Quick note so you remember them" />
          </label>

          <label>Website and social links
            <textarea rows={3} value={form.socialText} onChange={e=>update("socialText",e.target.value)} placeholder="One URL per line" />
          </label>

          <label>Remind me to follow up
            <input type="datetime-local" value={form.followUpAt} onChange={(e)=>update("followUpAt",e.target.value)} />
          </label>

          <button className="zcontact-save" type="submit" disabled={saving||imageBusy}>
            {saving ? "SAVING..." : "SAVE CONTACT"}
          </button>
        </form>
      </section>
    </main>
  );
}
