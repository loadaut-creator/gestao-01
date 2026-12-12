import type {CloudEnv} from './auth';
import {bridgeControl} from './powerbi-monitor';
import {handleDailyDispatch} from './powerbi-daily-dispatch';

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const hourKey=(date:Date)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).format(date);
const localHour=(date:Date)=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',hour:'2-digit',hourCycle:'h23'}).format(date));

export async function handleScheduledDispatch(request:Request,env:CloudEnv,send:typeof fetch=fetch,now=new Date()){
 if(request.method!=='POST')return json({error:'Método não permitido.'},405);
 if(new URL(request.url).hostname!==(env.POWERBI_IMPORT_HOST||'muralindiana.online')||request.headers.has('Origin'))return json({error:'Origem inválida.'},403);
 const token=/^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(request.headers.get('Authorization')||'')?.[1];
 const expected=env.POWERBI_SCHEDULER_TOKEN_SHA256;
 if(!token||!expected||!(/^[a-f0-9]{64}$/.test(expected)))return json({error:'Autenticação necessária.'},401);
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
 const hex=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
 let mismatch=0;
 for(let i=0;i<64;i++)mismatch|=hex.charCodeAt(i)^expected.charCodeAt(i);
 if(mismatch!==0)return json({error:'Autenticação necessária.'},401);
 if(env.POWERBI_BRIDGE_ENABLED!=='1')return json({skipped:'bridge_disabled'});
 const hour=localHour(now);
 if(hour<8||hour>23)return json({skipped:'outside_hours'});
 if((await bridgeControl(env)).paused)return json({skipped:'paused'});
 const store=env.STORE_ID||'visao-308';
 const runs=(await env.DB.prepare("SELECT started_at,status FROM powerbi_runs WHERE store_id=? AND mode='upload' ORDER BY started_at DESC LIMIT 50").bind(store).all<{started_at:string;status:string}>()).results;
 if(runs.some(run=>['running','success'].includes(run.status)&&hourKey(new Date(run.started_at))===hourKey(now)))return json({skipped:'already_collected_this_hour'});
 return handleDailyDispatch(new Request(request.url,{method:'POST'}),env,send);
}
