import test from "node:test";
import assert from "node:assert/strict";
import {createApi} from "../src/api.js";
const auth={getSession:async()=>({data:{session:{access_token:"test-session"}}})};
test("API autentica a sessão e transmite somente ação e parâmetros",async()=>{
 const api=createApi(auth,"https://example.invalid/api","publishable",async(url,options)=>{
  assert.equal(url,"https://example.invalid/api");assert.equal(options.method,"POST");
  assert.equal(options.headers.authorization,"Bearer test-session");assert.equal(options.headers.apikey,"publishable");
  assert.equal(options.cache,"no-store");assert.deepEqual(JSON.parse(options.body),{action:"list",page:1,state:null});
  return Response.json({items:[],total:0});
 });
 assert.deepEqual(await api("list",{page:1,state:null}),{items:[],total:0});
});
test("API rejeita sessão ausente e sanitiza falhas do serviço",async()=>{
 const api=createApi({getSession:async()=>({data:{session:null}})},"x","y",()=>assert.fail());
 await assert.rejects(api("identity"),{code:"LOGIN_REQUIRED"});
 const unknown=createApi(auth,"x","y",async()=>Response.json({error:"private SQL diagnostic"},{status:503}));
 await assert.rejects(unknown("identity"),{code:"SERVICE_UNAVAILABLE"});
 const timeout=createApi(auth,"x","y",async()=>{throw Error("network");});
 await assert.rejects(timeout("identity"),{code:"NETWORK_ERROR"});
});
