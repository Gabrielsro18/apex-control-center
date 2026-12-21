import {createClient} from "@supabase/supabase-js";
import {mount} from "./app.js";
import {createApi} from "./api.js";
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from "./config.js";
const passwordFlow=/(?:^|[&#])type=(?:recovery|invite)(?:&|$)/.test(location.hash);
const sb=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:true,flowType:"implicit"}});
mount({root:document.getElementById("app"),auth:sb.auth,passwordFlow,api:createApi(sb.auth,SUPABASE_URL+"/functions/v1/apex-license-admin",SUPABASE_PUBLISHABLE_KEY)});
