import {z} from 'zod';
import type {CloudEnv} from './auth';
import {validPowerBiReportUrl} from '../bi/report-link';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const validDailyReportUrl=validPowerBiReportUrl;
export async function dailyReportSource(env:CloudEnv) {
 return await env.DB.prepare('SELECT url,version,updated_at AS updatedAt FROM powerbi_source WHERE store_id=?').bind(env.STORE_ID||'visao-308').first<{url:string;version:number;updatedAt:string}>()||{url:'',version:0,updatedAt:null};
}
export async function handleDailySourceAdmin(request:Request,env:CloudEnv,email:string,readBody:(r:Request)=>Promise<unknown>) {
 if(new URL(request.url).searchParams.has('kind'))return json({error:'A origem de períodos foi desativada.'},410);
 if(request.method==='GET')return json(await dailyReportSource(env));
 if(request.method!=='PUT')return json({error:'Método não permitido.'},405);
 const result=z.object({url:z.string().trim().refine(validDailyReportUrl),version:z.number().int().nonnegative()}).strict().safeParse(await readBody(request));
 if(!result.success)return json({error:'Informe um link HTTPS de relatório do app.powerbi.com.'},400);
 const {url,version}=result.data,store=env.STORE_ID||'visao-308',now=new Date().toISOString();
 const q=(sql:string,...values:(string|number)[])=>env.DB.prepare(sql).bind(...values);
 await env.DB.batch([
  q('INSERT OR IGNORE INTO powerbi_source VALUES(?,?,0,?,?)',store,'',now,email),
  q('UPDATE powerbi_source SET url=?,version=?,updated_at=?,updated_by=? WHERE store_id=?',url,version+1,now,email,store),
  q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,email,'update','integrations/powerbi/source',now),
 ]);
 return json({url,version:version+1,updatedAt:now});
}
