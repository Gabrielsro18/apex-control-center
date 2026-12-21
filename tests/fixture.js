import {mount} from "../src/app.js";
let session=null,mfa=false;
const role=new URL(location.href).searchParams.get("role")==="viewer"?"viewer":"owner";
const key="APEX-"+"A".repeat(48);
const plans=[
 {code:"basic",name:"Básico",modules:["cadastro"],available:true},
 {code:"intermediate",name:"Intermediário",modules:["cadastro","claimed"],available:true},
 {code:"pro",name:"Pro",modules:["cadastro","claimed","party_finder"],available:true}
];
const rows=[];
const auth={
 getSession:async()=>({data:{session}}),
 signInWithPassword:async({email})=>{session={user:{email},access_token:"fixture"};return {data:{session}};},
 signOut:async()=>{session=null;mfa=false;return {};},
 onAuthStateChange:()=>{},
 mfa:{listFactors:async()=>({data:{totp:[{id:"factor",status:"verified"}]}}),challengeAndVerify:async({code})=>{if(code!=="123456")return {error:true};mfa=true;return {};}}
};
async function api(action,args={}){
 if(action==="identity")return {role,mfaVerified:mfa};
 if(!mfa)throw {code:"MFA_REQUIRED"};
 if(action==="catalog")return {plans,admin_role:role};
 if(action==="overview")return {counts:Object.fromEntries(["issued","redeemed","revoked","expired"].map(k=>[k,rows.filter(r=>r.key_state===k).length]))};
 if(action==="list"){const items=rows.filter(r=>!args.state||r.key_state===args.state);return {items,total:items.length,page:args.page};}
 if(role==="viewer")throw {code:"ACCESS_DENIED"};
 if(action==="issue"){const row={id:args.requestId,client_name:args.clientName,plan_code:args.plan,key_suffix:key.slice(-4),key_state:"issued",activation_expires_at:"2027-01-01T10:00:00Z",target_guild_id:args.targetGuild};rows.push(row);return {...row,activation_key:key};}
 if(action==="revoke"){rows.find(r=>r.id===args.keyId).key_state="revoked";return {};}
 throw {code:"INVALID_REQUEST"};
}
mount({root:document.getElementById("app"),auth,api,clipboard:{writeText:async(v)=>{if(v!==key)throw Error("unexpected clipboard contents");}}});
