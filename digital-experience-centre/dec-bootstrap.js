/* The ten original programmes keep their own learning logic. This layer
   restores account progress BEFORE their scripts run and checkpoints changes. */
(function(){
"use strict";
const tag=document.currentScript,base=new URL(".",tag.src),id=tag.dataset.program||"menu",key=tag.dataset.storageKey||"",name=tag.dataset.name||"Digital Experience Centre",menu=id==="menu",preview=location.protocol==="file:";
const login=new URL("../index.html",base).href,centre=new URL("index.html",base).href,dashboard=new URL("../dashboard.html",base).href;
let cloud=null,uid=null,revision=0,hook=null,ready=false,blocked=false,dirty=false,saving=null,timer=null,baseline="",conflict=null,localBackupOK=true,hasCloudSave=false,programs={},payload={storage:{},resume:null,summary:{done:0,total:1,unit:"activities"}};
let startupPending=null;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
const gate=el("div");gate.id="ruDecGate";gate.setAttribute("role","status");
const card=el("div");gate.append(card);document.body.append(gate);
const initialInert=[...document.body.children].filter(x=>x!==gate&&!["SCRIPT","STYLE","LINK"].includes(x.tagName)).map(x=>[x,x.inert]);
initialInert.forEach(([x])=>x.inert=true);
function gateMessage(title,text,actions=[]){
 card.replaceChildren(el("h2",title),el("p",text));
 const row=el("div",null,"ru-dec-options");for(const [label,fn] of actions){const b=el("button",label);b.type="button";b.addEventListener("click",fn);row.append(b)}if(actions.length)card.append(row);
}
gateMessage("Preparing your programme",preview?"Opening a local test copy.":"Checking the existing RECONNECT-US login and restoring your saved learning progress.");
function unlock(){initialInert.forEach(([x,inert])=>x.inert=inert);gate.remove();}
const bar=el("div");bar.id="ruDecBar";const status=el("div");status.id="ruDecStatus";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
bar.append(status);const buttons=el("div",null,"ru-dec-controls");bar.append(buttons);
const saveButton=el("button","Save now");saveButton.type="button";const back=el("button",menu?"Back to dashboard":"Save & return to centre");back.type="button";
if(!menu)buttons.append(saveButton);buttons.append(back);
if(!menu)document.body.prepend(bar);else document.querySelector("#ruDecMenuStatus")?.append(bar);
function setStatus(text,state=""){if(status.textContent!==text)status.textContent=text;status.dataset.state=state;}
setStatus(preview?"Local test only – Firebase saving is off":"Checking secure access…");
function backupKey(){return preview?"ru-dec-preview:"+id:uid?"ru-dec-pending:"+uid+":"+id:null;}
function decode(raw){
 try{const p=JSON.parse(raw);if(!p||typeof p!=="object"||!p.storage||typeof p.storage!=="object")return null;
 if(key&&p.storage[key]!==undefined){const v=JSON.parse(p.storage[key]);if(!v||typeof v!=="object")return null;}
 return {storage:key&&typeof p.storage[key]==="string"?{[key]:p.storage[key]}:{},resume:p.resume&&typeof p.resume==="object"?p.resume:null,summary:p.summary&&typeof p.summary==="object"?p.summary:{done:0,total:1,unit:"activities"}};
 }catch{return null}
}
function storedPending(){
 try{const k=backupKey();if(!k)return null;const raw=(preview?sessionStorage:localStorage).getItem(k);const x=JSON.parse(raw||"null");return x&&typeof x.raw==="string"&&decode(x.raw)?x:null}catch{return null}
}
function putPending(raw,rev){
 try{const k=backupKey();if(!k)throw Error();(preview?sessionStorage:localStorage).setItem(k,JSON.stringify({raw,revision:rev}));localBackupOK=true;return true;}catch{localBackupOK=false;return false;}
}
function clearPending(){try{const k=backupKey();if(k)(preview?sessionStorage:localStorage).removeItem(k);}catch{}}
const byteSize=s=>new TextEncoder().encode(s).length;
const allowed=()=>preview||(!blocked&&uid&&cloud&&cloud.currentUid()===uid&&window.ruAccessUser?.uid===uid);
const copy=x=>JSON.parse(JSON.stringify(x));
window.ruDecProgress={
 storage:{getItem(k){return k===key?payload.storage[k]??null:null},setItem(k,v){if(k===key&&allowed()){payload.storage[k]=String(v);if(ready)queueMicrotask(checkpoint);}},removeItem(k){if(k===key&&allowed()){delete payload.storage[k];if(ready)queueMicrotask(checkpoint);}}},
 register(h){if(hook)throw Error("Duplicate programme checkpoint.");hook=h;if(payload.resume){try{h.restore(copy(payload.resume));}catch(e){console.warn("Last view could not be restored; saved scores remain.",e);h.home();}}},
 checkpoint(){if(ready)checkpoint();}
};
function captureRaw(){
 if(!hook)throw Error("Programme progress adapter not ready.");
 const stateJson=JSON.stringify(hook.state());
 const r=hook.resume(),s=hook.summary();
 const total=Math.max(1,Math.floor(Number(s.total)||1)),done=Math.min(total,Math.max(0,Math.floor(Number(s.done)||0)));
 payload={storage:{[key]:stateJson},resume:r,summary:{done,total,unit:String(s.unit||"activities").slice(0,40)}};
 const raw=JSON.stringify(payload);
 if(byteSize(raw)>80000)throw Error("This practice record is too large. Shorten long fictional notes before saving.");
 return raw;
}
function checkpoint(force=false){
 if(!ready||blocked||menu||!allowed())return false;
 let raw;try{raw=captureRaw()}catch(e){setStatus(e.message||"Progress capture failed. Your session is still open.","error");return false;}
 if(preview){if(force||raw!==baseline){putPending(raw,0);baseline=raw;setStatus(localBackupOK?"Local test only – saved in this tab":"Local test only – progress held in memory","");}return true;}
 if(conflict){putPending(raw,revision);return false;}
 if(raw!==baseline){dirty=true;putPending(raw,revision);setStatus(localBackupOK?"Saving to your RECONNECT-US account…":"Saving to account – device recovery unavailable");clearTimeout(timer);timer=setTimeout(()=>flush(),300);}
 else if(!saving){dirty=false;clearPending();setStatus(hasCloudSave?"Saved to your RECONNECT-US account":"Cloud ready – no progress saved yet","saved");}
 return true;
}
async function flush(){
 if(!ready||menu||blocked||!allowed()||conflict)return false;
 if(!checkpoint())return false;
 clearTimeout(timer);timer=null;
 if(preview)return true;
 if(saving){const ok=await saving;if(!ok)return false;return dirty&&!conflict?flush():!dirty&&!conflict;}
 if(!dirty)return true;
 const raw=captureRaw(),expected=revision;
 // Update progress only after the Firestore server acknowledges the transaction.
 const summary=copy(payload.summary);
 saving=(async()=>{
 try{
   const result=await cloud.commit(uid,id,name,expected,raw,summary);
   if(!allowed())return false;
   if(result.conflict){conflict=result.latest||{revision:0};dirty=true;setStatus("Another device has a newer save – choose which to keep","error");showConflict();return false;}
   revision=result.revision;baseline=raw;hasCloudSave=true;
   if(captureRaw()===baseline){dirty=false;clearPending();setStatus("Saved to your RECONNECT-US account","saved");}
   else {dirty=true;putPending(captureRaw(),revision);setStatus("Saving latest changes…");clearTimeout(timer);timer=setTimeout(()=>flush(),80);}
   return true;
 }catch(e){if(allowed()){dirty=true;setStatus(localBackupOK?"Cloud save not confirmed – recovery copy kept on this device. Retry Save now.":"Cloud save not confirmed – keep this page open and retry.","error");console.warn("RECONNECT-US progress save:",e);}return false;}
 finally{saving=null;}
 })();
 return saving;
}
function choose(title,message,options){
 let overlay=document.getElementById("ruDecChoice");if(overlay)return;
 overlay=el("div");overlay.id="ruDecChoice";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");
 const others=[...document.body.children].filter(x=>!["SCRIPT","STYLE","LINK"].includes(x.tagName)).map(x=>[x,x.inert]);
 others.forEach(([x])=>x.inert=true);
 const wrap=el("div"),row=el("div",null,"ru-dec-options");wrap.append(el("h2",title),el("p",message),row);overlay.append(wrap);document.body.append(overlay);
 for(const [label,fn] of options){const b=el("button",label);b.type="button";b.addEventListener("click",()=>{overlay.remove();others.forEach(([x,v])=>x.inert=v);fn()});row.append(b)}
 row.querySelector("button")?.focus();
}
function showConflict(){
 if(!conflict||blocked)return;
 choose("Progress was updated on another device","To avoid losing work, choose whether to open the newer cloud save or explicitly replace it with this device’s current practice session.",[
 ["Open newer cloud save",()=>{clearPending();location.reload();}],
 ["Keep this device’s progress",()=>{revision=cloud.revision(conflict);conflict=null;dirty=true;putPending(captureRaw(),revision);flush();}]
 ]);
}
async function returnToCentre(){
 if(menu){location.href=dashboard;return}
 back.disabled=true;
 if(preview){checkpoint(true);location.href=centre;return}
 try{
  // Wait for acknowledgement. A timeout does not claim the progress was saved.
  const outcome=await Promise.race([flush(),new Promise(r=>setTimeout(()=>r(false),9000))]);
  if(outcome&&!dirty&&!conflict){location.href=centre;return}
  if(conflict){showConflict();return}
  choose("Cloud save not confirmed",localBackupOK?"Your unsynced changes are held for your account on this device. Stay and retry for cross-device progress, or return without a confirmed cloud save.":"Your unsynced changes may be lost if you leave. Stay and retry.",[
   ["Stay and retry",()=>flush()],
   ["Return without confirmed cloud save",()=>{checkpoint();location.href=centre}]
  ]);
 }finally{back.disabled=false;}
}
saveButton.addEventListener("click",async()=>{saveButton.disabled=true;try{if(conflict)showConflict();else await flush();}finally{saveButton.disabled=false;}});
back.addEventListener("click",returnToCentre);
function bootScripts(){
 for(const script of [...document.querySelectorAll('script[type="text/plain"][data-ru-dec-program]')]){
  const run=document.createElement("script");run.text=script.textContent;script.replaceWith(run);
 }
 if(!hook)throw Error("The learning programme could not start.");
 ready=true;
 // Initial rendering does not overwrite the cloud. A restored pending draft
 // remains dirty and will be uploaded after the current revision is checked.
 const current=captureRaw();
 if(startupPending&&!preview){dirty=true;baseline=cloudRaw||"";putPending(current,revision);flush();}
 else{baseline=current;if(preview)setStatus("Local test only – Firebase saving is off");else setStatus(hasCloudSave?"Saved progress restored from your RECONNECT-US account":"Cloud ready – no progress saved yet","saved");}
 unlock();
 for(const event of ["click","change","input","submit"]){document.addEventListener(event,e=>{if(e.target?.closest?.("#ruDecBar,#ruDecChoice,#ruAccessGuard"))return;queueMicrotask(()=>checkpoint());});}
 window.addEventListener("online",()=>flush());
 document.addEventListener("visibilitychange",()=>{if(document.hidden){checkpoint();flush()}});
 window.addEventListener("pagehide",()=>{checkpoint(true);flush();});
}
function showMenu(){
 for(const tile of document.querySelectorAll("[data-dec-id]")){
  const k=tile.dataset.decId,prog=programs[k];
  const p=tile.querySelector(".dec-card-progress"),fill=tile.querySelector(".dec-fill"),link=tile.querySelector(".dec-open");
  if(preview){p.textContent="Local test mode";continue;}
  if(prog){const q=Math.max(0,Math.min(100,Number(prog.percent)||0));p.textContent=prog.summary?String(prog.summary.done)+" / "+String(prog.summary.total)+" "+String(prog.summary.unit):q+"% complete";fill.style.width=q+"%";link.textContent=prog.completed?"Review programme":"Resume programme";}
  else p.textContent="Not started";
 }
 const total=document.getElementById("dec-menu-count");if(total)total.textContent=preview?"Local website preview":Object.keys(programs).filter(k=>programs[k]?.completed).length+" of 10 programmes completed";
 setStatus(preview?"Local test only – Firebase saving is off":"Account progress loaded from Firebase","saved");unlock();
}
let cloudRaw="";
function loadFromCloud(item){
 revision=cloud.revision(item);hasCloudSave=Boolean(item);cloudRaw=typeof item?.data?.json==="string"?item.data.json:"";
 if(cloudRaw){const initial=decode(cloudRaw);if(!initial)throw Error("The saved record needs attention; it was not overwritten.");payload=initial;}
 const pending=storedPending();
 if(pending&&pending.raw!==cloudRaw){
  if(pending.revision===revision){payload=decode(pending.raw);startupPending=pending;bootScripts();}
  else {gateMessage("Unsynced progress found","This device has an older unsynced practice record. A newer cloud save was found. Choose which record to open.",[
   ["Open newer cloud save",()=>{clearPending();bootScripts();}],
   ["Keep this device’s record",()=>{payload=decode(pending.raw);startupPending=pending;bootScripts();}]
  ]);}
 }else{if(pending)clearPending();bootScripts();}
}
async function start(){
 if(preview){
  if(menu){showMenu();return}
  const pending=storedPending();if(pending)payload=decode(pending.raw);
  bootScripts();return;
 }
 const guard=document.createElement("script");guard.type="module";guard.src=new URL("../reconnectus-core/reconnectus-access-guard.js",base).href;guard.dataset.appId="digital-experience-centre";guard.dataset.loginUrl=login;document.body.append(guard);
 cloud=await import(new URL("dec-cloud.js",base).href);
 const user=await cloud.authorisedUser();uid=user.uid;
 cloud.watchAuth(current=>{if(current!==uid){blocked=true;clearTimeout(timer);document.body.style.visibility="hidden";location.replace(login);}});
 programs=await cloud.read(uid);
 if(!allowed())throw Error("The sign-in has changed.");
 if(menu){showMenu();return}
 loadFromCloud(programs[id]);
}
start().catch(e=>{
 console.warn("Digital Experience Centre startup:",e);
 setStatus("Cloud progress unavailable","error");
 gateMessage("Unable to open the saved programme","The existing RECONNECT-US login or Firebase progress could not be verified. No cloud data has been changed. Sign in again or ask your trainer to check permissions.",[
  ["Retry",()=>location.reload()],["Back to sign-in",()=>location.href=login],["Back to dashboard",()=>location.href=dashboard]
 ]);
});
})();
