import test from "node:test";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {build} from "esbuild";
import {createServer} from "node:http";
import {readFile,mkdtemp,rm,copyFile,cp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
const key="APEX-"+"A".repeat(48);
async function setup(t){
 const folder=await mkdtemp(join(tmpdir(),"apex-portal-test-"));
 await build({entryPoints:["tests/fixture.js"],bundle:true,format:"esm",outfile:join(folder,"app.js")});
 for(const f of ["index.html","app.css","favicon.png"])await copyFile("src/"+f,join(folder,f));
 await cp("src/assets",join(folder,"assets"),{recursive:true});
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;const file=p==="/"?"index.html":p.slice(1);const type={"index.html":"text/html","app.js":"text/javascript","app.css":"text/css","favicon.png":"image/png","assets/apex-emblem.webp":"image/webp","assets/apex-banner.webp":"image/webp","assets/apex-guardian.webp":"image/webp"}[file];if(!type){res.writeHead(404).end();return;}res.writeHead(200,{"content-type":type});res.end(await readFile(join(folder,file)));}catch{res.writeHead(500).end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 t.after(async()=>{await browser?.close();await new Promise(r=>server.close(r));await rm(folder,{recursive:true,force:true});});
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 return {page,url:"http://127.0.0.1:"+server.address().port,errors};
}
async function login(page,url){
 await page.goto(url);await page.locator("#email").fill("fixture@example.invalid");await page.locator("#password").fill("fixture-password");await page.getByRole("button",{name:"Acessar painel"}).click();
 await page.locator("#mfa-code").fill("000000");await page.getByRole("button",{name:"Verificar e entrar"}).click();await page.getByText("Código inválido ou expirado. Tente novamente.").waitFor();
 await page.locator("#mfa-code").fill("123456");await page.getByRole("button",{name:"Verificar e entrar"}).click();await page.getByRole("heading",{name:"Visão geral",exact:true}).waitFor();await page.getByRole("heading",{name:"Básico",exact:true}).waitFor();
}
test("portal proprietário: MFA, emissão, cópia, mascaramento, filtro, revogação e mobile",async t=>{
 const {page,url,errors}=await setup(t);await login(page,url);
 await page.getByRole("button",{name:"+ Gerar chave",exact:true}).click();
 await page.locator("#client-name").fill("Guild Fixture");await page.locator("#plan-select").selectOption("pro");assert.match(await page.locator("#plan-note").textContent(),/Cadastro \+ Claimed \+ Party Finder/);
 assert.equal(await page.locator("#activation-days").inputValue(),"7");await page.locator("dialog").getByRole("button",{name:"Gerar chave",exact:true}).click();
 await page.getByText("Chave gerada com sucesso").waitFor();assert.equal(await page.locator("#key-text").textContent(),key);
 await page.getByRole("button",{name:"Copiar chave"}).click();await page.getByText("Chave copiada.").waitFor();await page.locator("dialog").getByRole("button",{name:"Fechar",exact:true}).last().click();
 await page.locator("#key-text").waitFor({state:"detached"});
 await page.locator("tbody").getByText("Guild Fixture",{exact:true}).waitFor();assert.ok(!(await page.locator("body").textContent()).includes(key));await page.getByText("APEX-••••-AAAA").waitFor();
 await page.locator("#status-filter").selectOption("redeemed");await page.getByText("Nenhuma chave neste status").waitFor();
 await page.locator("#status-filter").selectOption("issued");await page.locator("tbody").getByText("Guild Fixture",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Revogar",exact:true}).click();await page.getByRole("button",{name:"Revogar chave",exact:true}).click();await page.getByText("Nenhuma chave neste status").waitFor();
 await page.locator("#status-filter").selectOption("revoked");await page.locator("tbody").getByText("Guild Fixture",{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));await page.getByRole("button",{name:"Planos",exact:true}).click();await page.getByRole("heading",{name:"Pro",exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 assert.deepEqual(errors,[]);
});
test("portal consulta: leitura permitida e ações de alteração ausentes",async t=>{
 const {page,url,errors}=await setup(t);await login(page,url+"?role=viewer");assert.equal(await page.locator("[data-issue]").count(),0);assert.equal(await page.locator("[data-revoke]").count(),0);assert.deepEqual(errors,[]);
});

test("portal lifecycle: upgrade plans, preserved current plan, current revocation confirmation and reactivation",async t=>{
 const {page,url,errors}=await setup(t);await login(page,url+"?lifecycle=1");
 const current=page.locator("tbody tr").filter({hasText:"Cliente ativo"});
 await current.getByRole("button",{name:"Gerar upgrade"}).click();
 assert.deepEqual(await page.locator("#replacement-plan option").evaluateAll(els=>els.map(e=>e.value)),["intermediate","pro"]);
 await page.locator("#replacement-plan").selectOption("pro");
 await page.locator("dialog").getByRole("button",{name:"Gerar chave",exact:true}).click();
 await page.getByText("Chave gerada com sucesso").waitFor();
 await page.locator("dialog").getByRole("button",{name:"Fechar",exact:true}).last().click();
 assert.ok(!(await page.locator("body").textContent()).includes(key));
 const active=page.locator("tbody tr").filter({hasText:"Cliente ativo"}).filter({hasText:"Licença vigente · Ativa"});
 await active.getByText("Básico").waitFor();
 await active.getByRole("button",{name:"Revogar licença"}).click();
 await page.getByText("A licença vigente será cancelada", {exact:false}).waitFor();
 await page.locator("dialog").getByRole("button",{name:"Revogar licença"}).click();
 const cancelled=page.locator("tbody tr").filter({hasText:"Cliente revogado"});
 await cancelled.getByRole("button",{name:"Reativar licença"}).click();
 assert.deepEqual(await page.locator("#replacement-plan option").evaluateAll(els=>els.map(e=>e.value)),["intermediate"]);
 await page.locator("dialog").getByRole("button",{name:"Gerar chave",exact:true}).click();
 await page.getByText("Chave gerada com sucesso").waitFor();
 await page.keyboard.press("Escape");
 assert.equal(await page.locator("#key-text").count(),0);assert.ok(!(await page.locator("body").textContent()).includes(key));assert.deepEqual(errors,[]);
});
