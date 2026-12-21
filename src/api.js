export class ApiError extends Error {
  constructor(code,status){super(code);this.code=code;this.status=status;}
}
export const ERROR_MESSAGES={
 LOGIN_REQUIRED:"Sua sessão expirou. Entre novamente.",
 ACCESS_DENIED:"Acesso não autorizado. Verifique a permissão da sua conta.",
 MFA_REQUIRED:"Confirme a autenticação em dois fatores para continuar.",
 INVALID_REQUEST:"Confira as informações e tente novamente.",
 CONFLICT:"A operação já foi processada ou o registro não está disponível. Atualize a lista antes de tentar novamente.",
 ORIGIN_DENIED:"Este endereço não está autorizado para acessar o serviço.",
 SERVICE_UNAVAILABLE:"Serviço administrativo indisponível. Tente novamente.",
 NETWORK_ERROR:"Não foi possível confirmar a resposta do servidor. Atualize a lista antes de emitir outra chave."
};
export function createApi(auth,url,publishableKey,request=fetch){
 return async(action,args={})=>{
  const session=await auth.getSession();
  const token=session.data?.session?.access_token;
  if(session.error||!token)throw new ApiError("LOGIN_REQUIRED",401);
  let response;try{response=await request(url,{method:"POST",headers:{"content-type":"application/json","apikey":publishableKey,"authorization":"Bearer "+token},body:JSON.stringify({action,...args}),cache:"no-store",signal:AbortSignal.timeout(15000)});}
  catch{throw new ApiError("NETWORK_ERROR",0);}
  let data;try{data=await response.json();}catch{throw new ApiError(response.status===401?"LOGIN_REQUIRED":"SERVICE_UNAVAILABLE",response.status);}
  if(!response.ok){const code=Object.hasOwn(ERROR_MESSAGES,data?.error)?data.error:response.status===401?"LOGIN_REQUIRED":response.status===403?"ACCESS_DENIED":"SERVICE_UNAVAILABLE";throw new ApiError(code,response.status);}
  return data;
 };
}
