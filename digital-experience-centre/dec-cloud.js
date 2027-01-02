import {initializeApp,getApps,getApp} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import {getFirestore,doc,getDocFromServer,runTransaction,serverTimestamp} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
const firebaseConfig = {
  apiKey: "AIzaSyCCzSiaYBDdpFNqUlsNtyvyLxRBu6SIJnQ",
  authDomain: "reconnect-us-hub.firebaseapp.com",
  projectId: "reconnect-us-hub",
  storageBucket: "reconnect-us-hub.firebasestorage.app",
  messagingSenderId: "891220836369",
  appId: "1:891220836369:web:6f2b4a09350b8d9fe0b1b0"
};
const app=getApps().length?getApp():initializeApp(firebaseConfig);
const auth=getAuth(app),db=getFirestore(app);
const CENTRE="digital-experience-centre";
export const IDS=Object.freeze(["digital-crime-investigation-centre","virtual-banking-academy","digital-britain-simulator","ai-discovery-laboratory","digital-emergency-response-centre","virtual-technology-repair-centre","virtual-high-street","digital-employment-agency","truth-behind-the-headlines","digital-escape-room"]);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function currentUid(){return auth.currentUser?.uid||null}
export function watchAuth(fn){return onAuthStateChanged(auth,u=>fn(u?.uid||null));}
export async function authorisedUser(){
  // Gate playback and storage on the existing Core guard's successful decision,
  // not merely the existence of an authenticated Firebase account.
  for(let n=0;n<200;n++){
    const u=auth.currentUser,allowed=window.ruAccessUser,profile=window.ruAccessProfile;
    if(u&&allowed?.uid===u.uid&&profile?.status==="active")return {uid:u.uid};
    const guard=document.getElementById("ruAccessGuard");
    if(guard&&guard.querySelector("#ruLogin"))throw Error("Core access is required.");
    await sleep(100);
  }
  throw Error("The secure login could not be verified. Return to the dashboard and sign in.");
}
export function revision(p){return Number.isSafeInteger(p?.revision)&&p.revision>=0?p.revision:0;}
function checkUid(uid){if(!uid||uid!==currentUid()||window.ruAccessUser?.uid!==uid)throw Error("Sign-in changed. Reopen the programme.");}
const ref=uid=>doc(db,"users",uid,"appProgress",CENTRE);
export async function read(uid){
  checkUid(uid);
  const snap=await getDocFromServer(ref(uid));
  checkUid(uid);
  return snap.exists()?(snap.data()?.programs||{}):{};
}
export async function commit(uid,id,name,expected,raw,summary){
  checkUid(uid);
  if(!IDS.includes(id))throw Error("Unknown programme.");
  // Read and write in one transaction. Updates to one programme never erase
  // another programme; a stale same-programme revision cannot overwrite progress.
  return runTransaction(db,async tx=>{
    checkUid(uid);
    const target=ref(uid),snap=await tx.get(target);
    checkUid(uid);
    const programs=snap.exists()?(snap.data()?.programs||{}):{};
    const previous=programs[id];
    if(revision(previous)!==expected)return {conflict:true,latest:previous||null};
    const n=expected+1,now=new Date().toISOString();
    const total=Math.max(1,Number(summary.total)||1);
    const done=Math.min(total,Math.max(0,Number(summary.done)||0));
    const percent=Math.round(100*done/total);
    const item={name,revision:n,status:percent===100?"completed":"in-progress",percent,
      completed:percent===100,summary:{done,total,unit:String(summary.unit||"activities").slice(0,40)},
      lastActivityAt:now,data:{format:1,json:raw}};
    const all={...programs,[id]:item};
    const completedCount=IDS.filter(k=>all[k]?.completed===true).length;
    const startedCount=IDS.filter(k=>Boolean(all[k])).length;
    const overall=Math.round(IDS.reduce((sum,k)=>sum+Math.min(100,Math.max(0,Number(all[k]?.percent)||0)),0)/IDS.length);
    tx.set(target,{appId:CENTRE,appName:"Digital Experience Centre",lastProgramId:id,lastProgramName:name,
      lastActivityAt:now,updatedAt:serverTimestamp(),status:completedCount===IDS.length?"completed":"in-progress",
      percent:overall,completed:completedCount===IDS.length,summary:{programmesCompleted:completedCount,programmesStarted:startedCount,programmesTotal:IDS.length,percent:overall},
      programs:{[id]:item}},{merge:true});
    return {conflict:false,revision:n,item};
  });
}
