import {ERROR_MESSAGES} from "./api.js";
const esc=(v)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const modules=[["cadastro","Cadastro"],["claimed","Claimed"],["party_finder","Party Finder"]];
const statusLabels={issued:"Disponível",redeemed:"Resgatada",revoked:"Revogada",expired:"Expirada",reserved:"Upgrade/reativação pendente",superseded:"Substituída"};
const contractLabels={pending_install:"Instalação pendente",active:"Ativa",suspended:"Suspensa",cancelled:"Cancelada"};
const roleLabels={owner:"Proprietário",operator:"Operador",viewer:"Consulta"};
const pageTitles={dashboard:"Visão geral",licenses:"Licenças",plans:"Planos"};
const date=(x)=>{if(!x)return "—";const d=new Date(x);return Number.isFinite(d.valueOf())?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(d):"—";};
const n=(x)=>Number.isSafeInteger(x)&&x>=0?String(x):"—";
const brand=()=>'<div class="brand"><img class="brand-mark" src="./assets/apex-emblem.webp" alt="" width="64" height="64"><div><strong>APEX</strong><span>Control Center</span></div></div>';
const errMessage=e=>ERROR_MESSAGES[e?.code]??"Não foi possível concluir a operação. Tente novamente.";
const notice=(text="",type="")=>'<div class="notice '+esc(type)+'" role="status">'+esc(text)+'</div>';
const btn=(label,attrs="",type="secondary")=>'<button class="btn btn-'+type+'" '+attrs+'>'+esc(label)+'</button>';
const field=(id,label,content,help="")=>'<div class="field"><label for="'+id+'">'+esc(label)+'</label>'+content+(help?'<small>'+esc(help)+'</small>':"")+'</div>';
const safePlan=(c)=>["basic","intermediate","pro"].includes(c)?c:"";
const checked=(x)=>Array.isArray(x)&&x.every(p=>p&&typeof p.code==="string"&&typeof p.name==="string"&&Array.isArray(p.modules)&&typeof p.available==="boolean");

export function mount({root,auth,api,siteUrl=()=>location.href.split(/[?#]/)[0],clipboard=navigator.clipboard,passwordFlow=false}){
 let state={view:"loading",tab:"dashboard",email:"",role:null,plans:[],counts:null,list:null,page:1,filter:"",busy:false,notice:"",factor:null,enrollment:null};
 let generation=0,dialog=null;
 const $=(id)=>root.querySelector("#"+id);
 const authShell=(body)=>`<main id="main" class="auth-layout"><section class="auth-aside">${brand()}<h1>Controle da sua <span>comunidade.</span></h1><p>Gerencie as licenças, os planos e as ativações das comunidades do APEX BOT.</p></section><section class="auth-panel"><div class="auth-card">${body}</div></section></main>`;
 function closeDialog(){if(dialog){const d=dialog;dialog=null;d.querySelector("#key-text")?.replaceChildren();d.close();d.remove();}}
 function showNotice(target,message,kind=""){const box=target?.querySelector(".notice");if(box){box.textContent=message;box.className="notice "+kind;}}
 function setBusy(form,busy){for(const b of form.querySelectorAll("button,input,select"))b.disabled=busy;}
 function change(view,extra={}){state={...state,view,...extra};render();}
 function login(msg=""){generation++;closeDialog();state={...state,view:"login",email:"",role:null,plans:[],counts:null,list:null,page:1,filter:"",busy:false,notice:msg,factor:null,enrollment:null};render();}
 async function logOut(){generation++;closeDialog();try{await auth.signOut({scope:"local"});}catch{}login();}
 async function authSession(session){
  const gen=++generation;if(!session){login();return;}
  state.email=session.user?.email??"Administrador";closeDialog();change("loading");
  try{
   const who=await api("identity");
   if(gen!==generation)return;
   if(!Object.hasOwn(roleLabels,who.role))throw {code:"ACCESS_DENIED"};
   state.role=who.role;
   if(who.mfaVerified===true){state.tab="dashboard";state.page=1;state.filter="";state.view="dashboard";state.notice="";render();await refresh(true);return;}
   const res=await auth.mfa.listFactors();
   if(gen!==generation)return;
   if(res.error)throw Error("MFA");
   const f=(res.data?.totp??[]).find(x=>x.status==="verified");
   change("mfa",{factor:f?.id??null,enrollment:null,notice:""});
  }catch(e){if(gen!==generation)return;try{await auth.signOut({scope:"local"});}catch{}login(errMessage(e));}
 }
 const showLogin=()=>authShell(`<h2>Entrar</h2><p>Use sua conta administrativa autorizada.</p><form id="login-form">${field("email","E-mail",'<input id="email" type="email" name="email" placeholder="seu@email.com" required autocomplete="username" maxlength="254">')}${field("password","Senha",'<input id="password" name="password" type="password" required autocomplete="current-password" placeholder="Sua senha" maxlength="256">')}${notice(state.notice)}<button class="btn btn-primary btn-full" type="submit">Acessar painel</button></form><div class="auth-actions"><button id="recover" class="text-btn">Esqueci minha senha</button></div>`);
 const showRecover=()=>authShell(`<h2>Redefinir senha</h2><p>Enviaremos instruções de redefinição para sua conta administrativa.</p><form id="recover-form">${field("email","E-mail",'<input id="email" type="email" name="email" required autocomplete="username" maxlength="254">')}${notice(state.notice)}<button type="submit" class="btn btn-primary btn-full">Enviar instruções</button></form><button class="text-btn" id="back-login">Voltar ao login</button>`);
 const showPassword=()=>authShell(`<h2>Definir nova senha</h2><p>Use uma senha exclusiva para o Control Center.</p><form id="new-password-form">${field("new-password","Nova senha",'<input id="new-password" type="password" required autocomplete="new-password" minlength="12" maxlength="256">',"Mínimo de 12 caracteres.")}${field("confirm-password","Confirme a senha",'<input id="confirm-password" type="password" required autocomplete="new-password" minlength="12" maxlength="256">')}${notice(state.notice)}<button type="submit" class="btn btn-primary btn-full">Salvar senha</button></form><button class="text-btn" id="logout">Sair</button>`);
 function showMfa(){
  if(!state.factor)return authShell(`<h2>Proteja seu acesso</h2><p>Para acessar as licenças, configure um aplicativo autenticador (TOTP).</p>${notice(state.notice)}<button class="btn btn-primary btn-full" id="enroll">Configurar autenticação</button><button class="text-btn" id="logout">Sair</button>`);
  const e=state.enrollment;
  const qr=e?.qr_code&&/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(e.qr_code)?'<img class="mfa-qr" alt="QR code da autenticação de dois fatores" src="'+esc(e.qr_code)+'">':"";
  return authShell(`<h2>Autenticação em dois fatores</h2><p>${e?"Escaneie o QR code ou adicione a chave ao aplicativo autenticador. Depois informe o código.":"Informe o código de seis dígitos do seu aplicativo autenticador."}</p>${e?qr+'<div class="field"><span class="field-label">Chave de configuração</span><div class="secret-code">'+esc(e.secret)+'</div></div>':""}
   <form id="mfa-form">${field("mfa-code","Código de verificação",'<input id="mfa-code" name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000" required>')}${notice(state.notice)}<button type="submit" class="btn btn-primary btn-full">Verificar e entrar</button></form><button class="text-btn" id="logout">Sair</button>`);
 }
 function metrics(){
  const items=[["issued","Chaves disponíveis","◇"],["redeemed","Chaves resgatadas","✓"],["revoked","Chaves revogadas","×"],["expired","Chaves expiradas","◷"]];
  return '<section class="metrics" aria-label="Resumo das chaves">'+items.map(([k,l,i])=>`<article class="metric ${k}"><div class="metric-title"><span>${l}</span><span aria-hidden="true">${i}</span></div><b>${n(state.counts?.[k])}</b></article>`).join("")+'</section>';
 }
 function planCards(){
  if(!state.plans.length)return '<div class="panel loading">Carregando planos…</div>';
  return '<div class="plans">'+state.plans.map(p=>`<article class="plan ${safePlan(p.code)}"><div class="plan-name"><h3>${esc(p.name)}</h3><span class="badge ${safePlan(p.code)}">${p.available?"Disponível":"Indisponível"}</span></div><ul>${modules.map(([k,l])=>`<li class="${p.modules.includes(k)?"included":""}"><span>${l}</span><strong aria-label="${p.modules.includes(k)?"Incluso":"Não incluso"}">${p.modules.includes(k)?"✓":"—"}</strong></li>`).join("")}</ul>${state.role!=="viewer"&&p.available?btn("Emitir chave",'type="button" data-issue="'+esc(p.code)+'"'):""}</article>`).join("")+'</div>';
 }
 function table(){
  const data=state.list;const rows=Array.isArray(data?.items)?data.items:[];
  const canWrite=state.role!=="viewer";
  const actions=r=>{
   if(!canWrite)return "—";
   const parts=[];
   const current=r.is_current_key===true&&typeof r.license_id==="string";
   if(r.key_state!=="revoked"&&Object.hasOwn(statusLabels,r.key_state))parts.push(btn(current?"Revogar licença":"Revogar",'data-revoke="'+esc(r.id)+'"',"secondary"));
   if(current&&r.license_state==="active"&&r.key_state==="redeemed"&&upgradePlans(r).length)parts.push(btn("Gerar upgrade",'data-replacement="'+esc(r.id)+'" data-kind="upgrade"',"secondary"));
   if(current&&r.license_state==="cancelled"&&r.key_state==="revoked")parts.push(btn("Reativar licença",'data-replacement="'+esc(r.id)+'" data-kind="reactivate"',"secondary"));
   return parts.length?'<div class="row-actions">'+parts.join("")+'</div>':"—";
  };
  return `<section class="panel"><div class="panel-head"><div><h2>${state.tab==="dashboard"?"Ativações recentes":"Chaves de ativação"}</h2><p>${data?n(data.total)+" registros":"Consultando registros…"}</p></div><div class="filter-group"><label for="status-filter">Status</label><select class="filter" id="status-filter"><option value="" ${state.filter===""?"selected":""}>Todos</option>${Object.entries(statusLabels).map(([k,l])=>`<option value="${k}" ${k===state.filter?"selected":""}>${l}</option>`).join("")}</select></div></div>
  ${!data?'<div class="loading">Carregando licenças…</div>':!rows.length?`<div class="empty"><div class="empty-mark" aria-hidden="true">◇</div><h3>${state.filter?"Nenhuma chave neste status":"Nenhuma chave de ativação"}</h3><p>${state.filter?"Altere o filtro para consultar os demais registros.":"Emita a primeira chave para um cliente do APEX BOT."}</p>${!state.filter&&canWrite?btn("Gerar chave",'data-issue=""',"primary"):""}</div>`:
  '<div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Plano</th><th>Chave</th><th>Status</th><th>Validade de ativação</th><th>Ações</th></tr></thead><tbody>'+rows.map(r=>`<tr><td><strong>${esc(r.client_name)}</strong><small>${r.guild_id?"Discord "+esc(r.guild_id):r.target_guild_id?"Reservada: "+esc(r.target_guild_id):"Sem Discord vinculado"}</small></td><td><span class="badge ${safePlan(r.plan_code)}">${esc(state.plans.find(p=>p.code===r.plan_code)?.name??r.plan_code)}</span></td><td><span class="mono">APEX-••••-${esc(r.key_suffix)}</span></td><td><span class="badge ${Object.hasOwn(statusLabels,r.key_state)?r.key_state:""}">${esc(statusLabels[r.key_state]??r.key_state)}</span>${r.is_current_key===true&&r.license_state?'<small>Licença vigente · '+esc(contractLabels[r.license_state]??r.license_state)+'</small>':r.replacement_kind?'<small>'+esc(r.replacement_kind==="upgrade"?"Upgrade":"Reativação")+'</small>':""}</td><td>${esc(date(r.activation_expires_at))}</td><td>${actions(r)}</td></tr>`).join("")+'</tbody></table></div>'}
  ${data?`<div class="panel-foot"><span>Página ${n(data.page)} de ${Math.max(1,Math.ceil(data.total/25))}</span><div class="pagination">${btn("Anterior",'id="previous" '+(state.page<=1?"disabled":""),"secondary")}${btn("Próxima",'id="next" '+(state.page*25>=data.total?"disabled":""),"secondary")}</div></div>`:""}</section>`;
 }
 function dashboard(){
  const title=pageTitles[state.tab],desc=state.tab==="dashboard"?"Acompanhe o estado das chaves e dos planos.":state.tab==="licenses"?"Emita, consulte e revogue chaves de ativação.":"Composição dos planos cadastrados no APEX BOT.";
  const nav=[["dashboard","▦","Visão geral"],["licenses","◇","Licenças"],["plans","≡","Planos"]];
  return `<div class="shell"><aside class="sidebar">${brand()}<nav class="nav" aria-label="Navegação">${nav.map(([k,icon,label])=>`<button type="button" data-tab="${k}" class="${state.tab===k?"active":""}" ${state.tab===k?'aria-current="page"':""}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</button>`).join("")}</nav><div class="sidebar-foot"><div class="account"><div class="avatar" aria-hidden="true">${esc(state.email[0]?.toUpperCase()??"A")}</div><div class="account-meta"><strong>${esc(state.email)}</strong><small>${esc(roleLabels[state.role]??"")}</small></div></div><button id="logout" class="btn btn-secondary btn-sm">Sair da sessão</button></div></aside><div class="main-area"><header class="topbar"><div class="crumb">Control Center / <strong>${esc(title)}</strong></div><div class="connection"><span class="dot" aria-hidden="true"></span> Sessão protegida</div></header><main class="workspace" id="main"><div class="page-head ${state.tab==="dashboard"?"dashboard-hero":""}"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div><div class="head-actions">${btn("Atualizar",'id="refresh" '+(state.busy?"disabled":""))}${state.role!=="viewer"?btn("+ Gerar chave",'data-issue="" '+(!state.plans.length?"disabled":""),"primary"):""}</div></div>${notice(state.notice)}${state.tab==="dashboard"?metrics()+table()+'<div class="plans-intro"><h2>Planos disponíveis</h2><button class="text-btn" data-tab="plans">Ver planos</button></div>'+planCards():state.tab==="licenses"?table():planCards()}</main></div></div>`;
 }
 function render(){
  if(state.view!=="dashboard")closeDialog();
  root.innerHTML=state.view==="login"?showLogin():state.view==="recover"?showRecover():state.view==="password"?showPassword():state.view==="mfa"?showMfa():state.view==="dashboard"?dashboard():'<main class="splash" id="main">'+brand()+'<p>Verificando acesso…</p></main>';
  bind();
 }
 function bind(){
  $("logout")?.addEventListener("click",logOut);
  $("recover")?.addEventListener("click",()=>change("recover",{notice:""}));
  $("back-login")?.addEventListener("click",()=>login());
  $("login-form")?.addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,email=$("email").value.trim(),password=$("password").value;setBusy(form,true);showNotice(form,"");
   try{const r=await auth.signInWithPassword({email,password});if(r.error||!r.data?.session){showNotice(form,"E-mail ou senha inválidos, ou conta não confirmada.");return;}await authSession(r.data.session);}
   catch{showNotice(form,"Não foi possível conectar ao serviço de autenticação.");}finally{if(form.isConnected)setBusy(form,false);}
  });
  $("recover-form")?.addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget;setBusy(form,true);try{const r=await auth.resetPasswordForEmail($("email").value.trim(),{redirectTo:siteUrl()});if(r.error)throw Error();showNotice(form,"Se a conta estiver cadastrada, você receberá as instruções de redefinição.","success");}catch{showNotice(form,"Não foi possível enviar as instruções. Verifique a configuração de recuperação.");}finally{if(form.isConnected)setBusy(form,false);}});
  $("new-password-form")?.addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,p=$("new-password").value;if(p!==$("confirm-password").value){showNotice(form,"As senhas não coincidem.");return;}setBusy(form,true);try{const r=await auth.updateUser({password:p});if(r.error)throw Error();await auth.signOut({scope:"local"});login("Senha atualizada. Entre com sua nova senha.");}catch{showNotice(form,"Não foi possível alterar a senha. O link pode estar vencido ou exigir MFA.");}finally{if(form.isConnected)setBusy(form,false);}});
  $("enroll")?.addEventListener("click",async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await auth.mfa.enroll({factorType:"totp",friendlyName:"APEX Control Center "+new Date().toISOString().slice(0,16)});if(r.error||!r.data?.id||!r.data?.totp?.secret)throw Error();change("mfa",{factor:r.data.id,enrollment:r.data.totp,notice:""});}catch{change("mfa",{notice:"Não foi possível configurar o autenticador. Verifique o MFA no Supabase."});}finally{if(b.isConnected)b.disabled=false;}});
  $("mfa-form")?.addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,code=$("mfa-code").value;if(!/^\d{6}$/.test(code))return;setBusy(form,true);try{const r=await auth.mfa.challengeAndVerify({factorId:state.factor,code});if(r.error){showNotice(form,"Código inválido ou expirado. Tente novamente.");return;}state.enrollment=null;const s=await auth.getSession();await authSession(s.data?.session);}catch{showNotice(form,"Não foi possível verificar o código.");}finally{if(form.isConnected)setBusy(form,false);}});
  $("refresh")?.addEventListener("click",()=>refresh(true));
  root.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{state.tab=b.dataset.tab;state.page=1;state.filter="";state.list=null;render();refresh(state.tab==="dashboard");}));
  $("status-filter")?.addEventListener("change",e=>{state.filter=e.currentTarget.value;state.page=1;state.list=null;render();refresh(false);});
  $("previous")?.addEventListener("click",()=>{state.page--;state.list=null;render();refresh(false);});
  $("next")?.addEventListener("click",()=>{state.page++;state.list=null;render();refresh(false);});
  root.querySelectorAll("[data-issue]").forEach(b=>b.addEventListener("click",()=>issueDialog(b.dataset.issue)));
  root.querySelectorAll("[data-revoke]").forEach(b=>b.addEventListener("click",()=>{const row=state.list?.items?.find(r=>r.id===b.dataset.revoke);if(row)revokeDialog(row);}));
  root.querySelectorAll("[data-replacement]").forEach(b=>b.addEventListener("click",()=>{const row=state.list?.items?.find(r=>r.id===b.dataset.replacement);if(row)replacementDialog(row,b.dataset.kind);}));
 }
 async function refresh(full){
  const gen=++generation,tab=state.tab,page=state.page,filter=state.filter;
  state.busy=true;state.notice="";render();
  try{
   const tasks=[api("catalog"),tab!=="plans"?api("list",{page,state:filter||null}):Promise.resolve(null),full||!state.counts?api("overview"):Promise.resolve(null)];
   const [catalog,list,overview]=await Promise.all(tasks);
   if(gen!==generation||state.view!=="dashboard")return;
   if(!checked(catalog?.plans)||!Object.hasOwn(roleLabels,catalog.admin_role)||list&&(!Array.isArray(list.items)||!Number.isSafeInteger(list.total)))throw {code:"SERVICE_UNAVAILABLE"};
   state.plans=catalog.plans;state.role=catalog.admin_role;if(list)state.list=list;if(overview)state.counts=overview.counts;
  }catch(e){if(gen!==generation)return;if(e.code==="LOGIN_REQUIRED"||e.code==="ACCESS_DENIED"){await logOut();login(errMessage(e));return;}if(e.code==="MFA_REQUIRED"){const s=await auth.getSession();await authSession(s.data?.session);return;}state.notice=errMessage(e);}
  finally{if(gen===generation&&state.view==="dashboard"){state.busy=false;render();}}
 }
 function openDialog(title,body,footer){
  closeDialog();const d=document.createElement("dialog");d.className="modal";d.setAttribute("aria-labelledby","dialog-title");d.innerHTML=`<div class="modal-head"><h2 id="dialog-title">${esc(title)}</h2><button type="button" class="modal-close" data-close aria-label="Fechar">×</button></div><div class="modal-body">${body}</div><div class="modal-foot">${footer}</div>`;
  document.body.append(d);dialog=d;d.addEventListener("close",()=>{if(dialog===d)dialog=null;d.querySelector("#key-text")?.replaceChildren();d.remove();});d.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>{if(dialog===d)closeDialog();}));d.showModal();return d;
 }
 function issueDialog(selected){
  if(state.role==="viewer"||!state.plans.some(p=>p.available))return;
  const requestId=crypto.randomUUID();const options=state.plans.filter(p=>p.available).map(p=>`<option value="${esc(p.code)}" ${p.code===selected?"selected":""}>${esc(p.name)}</option>`).join("");
  const d=openDialog("Gerar chave de ativação",`<form id="issue-form">${field("client-name","Nome do cliente",'<input id="client-name" name="clientName" required maxlength="100" placeholder="Nome da comunidade">')}${field("plan-select","Plano",'<select id="plan-select" name="plan" required>'+options+'</select>')}<div class="plan-note" id="plan-note"></div>${field("guild-id","ID do Discord (opcional)",'<input id="guild-id" name="guildId" maxlength="20" pattern="[0-9]{17,20}" inputmode="numeric" placeholder="17 a 20 dígitos">',"Se informado, apenas este servidor poderá resgatar a chave.")}${field("activation-days","Validade da chave (dias)",'<input id="activation-days" name="days" type="number" min="1" max="90" step="1" value="7" required>',"Prazo para resgate; não representa vigência da licença.")}${notice()}</form>`,btn("Cancelar",'type="button" data-close')+btn("Gerar chave",'type="submit" form="issue-form"',"primary"));
  const form=d.querySelector("#issue-form"),plan=d.querySelector("#plan-select"),hint=d.querySelector("#plan-note"),showPlan=()=>{const p=state.plans.find(x=>x.code===plan.value);hint.textContent=p?("Módulos: "+modules.filter(([k])=>p.modules.includes(k)).map(([,l])=>l).join(" + ")):"";};showPlan();plan.addEventListener("change",showPlan);
  let submitting=false;d.addEventListener("cancel",e=>{if(submitting)e.preventDefault();});
  form.addEventListener("submit",async e=>{e.preventDefault();if(submitting)return;const values={plan:plan.value,clientName:form.querySelector("#client-name").value.trim(),requestId,activationDays:Number(form.querySelector("#activation-days").value),targetGuild:form.querySelector("#guild-id").value.trim()||null};if(!values.clientName){showNotice(d,"Informe o nome do cliente.");return;}
   submitting=true;setBusy(d,true);showNotice(d,"");
   try{const r=await api("issue",values);if(!/^APEX-[0-9A-F]{48}$/.test(r?.activation_key??""))throw {code:"CONFLICT"};if(dialog!==d||state.view!=="dashboard")return;reveal(r);refresh(true);}
   catch(e){if(d.isConnected)showNotice(d,errMessage(e));}
   finally{submitting=false;if(d.isConnected)setBusy(d,false);}
  });
 }
 function reveal(r){
  const d=openDialog("Chave gerada com sucesso",`<p>${esc(r.client_name)} · ${esc(state.plans.find(p=>p.code===r.plan_code)?.name??r.plan_code)}</p><div class="key-display" id="key-text">${esc(r.activation_key)}</div><div class="notice info">Copie a chave agora. Ela não será exibida novamente após fechar esta janela.</div><p>Validade de ativação: ${esc(date(r.activation_expires_at))}</p><div class="notice" id="copy-status" role="status"></div>`,btn("Fechar",'type="button" data-close')+btn("Copiar chave",'id="copy-key" type="button"',"primary"));
  d.addEventListener("cancel",e=>{e.preventDefault();if(dialog===d)closeDialog();});
  d.querySelector("#copy-key").addEventListener("click",async()=>{const b=d.querySelector("#copy-status");try{await clipboard.writeText(d.querySelector("#key-text").textContent);b.textContent="Chave copiada.";b.className="notice success";}catch{b.textContent="Selecione a chave e copie manualmente.";b.className="notice info";}});
 }
 function upgradePlans(row){
  if(!Array.isArray(row.modules))return [];
  return state.plans.filter(p=>p.available&&p.modules.length>row.modules.length&&row.modules.every(m=>p.modules.includes(m)));
 }
 function replacementDialog(row,kind){
  if(state.role==="viewer"||row.is_current_key!==true||!row.license_id)return;
  const upgrade=kind==="upgrade";
  if(upgrade&&(row.license_state!=="active"||row.key_state!=="redeemed")||!upgrade&&(kind!=="reactivate"||row.license_state!=="cancelled"||row.key_state!=="revoked"))return;
  const plans=upgrade?upgradePlans(row):state.plans.filter(p=>p.code===row.plan_code);
  if(!plans.length)return;
  const requestId=crypto.randomUUID(),opts=plans.map(p=>'<option value="'+esc(p.code)+'">'+esc(p.name)+'</option>').join("");
  const d=openDialog(upgrade?"Gerar chave de upgrade":"Gerar chave de reativação",`<p><strong>${esc(row.client_name)}</strong> · Discord ${esc(row.guild_id)}</p><p>${upgrade?"O plano atual continuará vigente até a conclusão da instalação.":"A licença permanecerá bloqueada até a conclusão da reativação."}</p><form id="replacement-form">${field("replacement-plan","Plano de destino",'<select id="replacement-plan" required>'+opts+'</select>')}${field("replacement-days","Validade para resgate (dias)",'<input id="replacement-days" type="number" min="1" max="90" step="1" value="7" required>')}${notice()}</form>`,btn("Cancelar",'data-close type="button"')+btn("Gerar chave",'type="submit" form="replacement-form"',"primary"));
  const form=d.querySelector("#replacement-form");let submitting=false;d.addEventListener("cancel",e=>{if(submitting)e.preventDefault();});
  form.addEventListener("submit",async e=>{e.preventDefault();if(submitting)return;submitting=true;const args={licenseId:row.license_id,plan:d.querySelector("#replacement-plan").value,kind,requestId,activationDays:Number(d.querySelector("#replacement-days").value)};setBusy(d,true);
   try{const r=await api("replacement",args);if(!/^APEX-[0-9A-F]{48}$/.test(r?.activation_key??""))throw {code:"CONFLICT"};if(dialog!==d||state.view!=="dashboard")return;reveal(r);refresh(true);}
   catch(e){if(d.isConnected)showNotice(d,errMessage(e));}
   finally{submitting=false;if(d.isConnected)setBusy(d,false);}
  });
 }
 function revokeDialog(row){
  if(state.role==="viewer")return;
  const current=row.is_current_key===true;const title=current?"Revogar licença":"Revogar chave";
  const d=openDialog(title,`<p>Revogar a chave APEX-••••-${esc(row.key_suffix)} de <strong>${esc(row.client_name)}</strong>?</p><p>${current?"A licença vigente será cancelada, bloqueando o acesso e cancelando upgrades pendentes. Os dados e as configurações permanecerão preservados.":"Apenas esta chave ficará indisponível. A licença atual não será afetada."}</p>${notice()}`,btn("Cancelar",'data-close')+btn(title,'id="confirm-revoke"',"danger"));
  let submitting=false;d.addEventListener("cancel",e=>{if(submitting)e.preventDefault();});
  d.querySelector("#confirm-revoke").addEventListener("click",async()=>{if(submitting)return;submitting=true;setBusy(d,true);try{await api("revoke",{keyId:row.id});closeDialog();refresh(true);}catch(e){showNotice(d,errMessage(e));}finally{submitting=false;if(d.isConnected)setBusy(d,false);}});
 }
 // SDK is the source of session tokens; only backend grants dashboard access.
 // Use only in-memory sessions; never persist JWTs, MFA seeds or keys locally.
 auth.onAuthStateChange((event,session)=>{if(event==="PASSWORD_RECOVERY"){setTimeout(()=>{generation++;change("password",{notice:""});},0);}else if(event==="SIGNED_OUT"){setTimeout(()=>{if(state.view!=="login")login();},0);}});
 async function start(){try{const r=await auth.getSession();if(state.view==="password")return;if(r.error||!r.data?.session)login();else if(passwordFlow||location.hash.includes("type=recovery")||location.hash.includes("type=invite"))change("password");else await authSession(r.data.session);}catch{login("Não foi possível iniciar a sessão.");}}
 render();void start();
 return {destroy(){generation++;closeDialog();root.replaceChildren();}};
}
