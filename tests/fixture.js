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
if(new URL(location.href).searchParams.has("lifecycle")){
 rows.push({id:"11111111-1111-4111-8111-111111111111",license_id:"22222222-2222-4222-8222-222222222222",is_current_key:true,license_state:"active",guild_id:"999999999999996703",client_name:"Cliente ativo",plan_code:"basic",modules:["cadastro"],key_suffix:"12345678",key_state:"redeemed",activation_expires_at:"2027-01-01T10:00:00Z"});
 rows.push({id:"33333333-3333-4333-8333-333333333333",license_id:"44444444-4444-4444-8444-444444444444",is_current_key:true,license_state:"cancelled",guild_id:"999999999999996704",client_name:"Cliente revogado",plan_code:"intermediate",modules:["cadastro","claimed"],key_suffix:"87654321",key_state:"revoked",activation_expires_at:"2027-01-01T10:00:00Z"});
}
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
 if(action==="overview")return {counts:Object.fromEntries(["issued","redeemed","revoked","expired","reserved","superseded"].map(k=>[k,rows.filter(r=>r.key_state===k).length]))};
 if(action==="list"){const items=rows.filter(r=>!args.state||r.key_state===args.state);return {items,total:items.length,page:args.page};}
 if(role==="viewer")throw {code:"ACCESS_DENIED"};
 if(action==="issue"){const row={id:args.requestId,client_name:args.clientName,plan_code:args.plan,key_suffix:key.slice(-4),key_state:"issued",activation_expires_at:"2027-01-01T10:00:00Z",target_guild_id:args.targetGuild};rows.push(row);return {...row,activation_key:key};}
 if(action==="replacement"){
  const current=rows.find(r=>r.license_id===args.licenseId&&r.is_current_key);
  if(!current)throw {code:"CONFLICT"};
  const row={id:args.requestId,license_id:current.license_id,client_name:current.client_name,plan_code:args.plan,modules:plans.find(p=>p.code===args.plan).modules,key_suffix:"AAAAAAAA",key_state:"issued",replacement_kind:args.kind,is_current_key:false,guild_id:current.guild_id,activation_expires_at:"2027-01-01T10:00:00Z"};rows.push(row);return {...row,activation_key:key};
 }
 if(action==="revoke"){const row=rows.find(r=>r.id===args.keyId);row.key_state="revoked";if(row.is_current_key)row.license_state="cancelled";return {};}
 throw {code:"INVALID_REQUEST"};
}
mount({root:document.getElementById("app"),auth,api,clipboard:{writeText:async(v)=>{if(v!==key)throw Error("unexpected clipboard contents");}}});
