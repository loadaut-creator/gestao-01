import type {CloudEnv} from './auth';
import {importSchema} from './validation';
import {mappingErrors,normalizeIdentifier,findEmployeeForSeller} from '../bi/model';
import {allEmployees} from './site-auth';
import {isSalesRole} from '../team/model';
import {bridgeControl} from './powerbi-monitor';
import {goalSnapshotStatements} from './goal-snapshots';

const reply=(data:unknown,status=200,extra:Record<string,string>={})=>Response.json(data,{status,headers:{
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra,
}});
const encode=new TextEncoder();
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
const day=(value:Date)=>{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value);
  return ['year','month','day'].map(key=>parts.find(part=>part.type===key)!.value).join('-');
};
type Sync={captured_at:string;received_at:string;request_id:string;import_id:string};

export async function handlePowerBIImport(request:Request,env:CloudEnv,readBody:(request:Request)=>Promise<unknown>):Promise<Response> {
  try {
    if(env.POWERBI_BRIDGE_ENABLED!=='1')return reply({error:'Integração desativada.'},503);
    if(request.method!=='POST')return reply({error:'Método não permitido.'},405,{Allow:'POST'});
    const url=new URL(request.url);
    if(!env.DB||!env.STORE_ID?.trim()||!env.POWERBI_IMPORT_HOST||!/^[a-f0-9]{64}$/.test(env.POWERBI_IMPORT_TOKEN_SHA256||''))
      return reply({error:'Configure a integração no servidor.'},503);
    if(url.protocol!=='https:'||url.hostname!==env.POWERBI_IMPORT_HOST||request.headers.has('Origin'))
      return reply({error:'Destino ou origem não permitido.'},403);
    const token=/^Bearer ([A-Za-z0-9_-]{43,128})$/i.exec(request.headers.get('Authorization')||'')?.[1];
    if(!token)return reply({error:'Autenticação de integração necessária.'},401,{'WWW-Authenticate':'Bearer'});
    const actual=await crypto.subtle.digest('SHA-256',encode.encode(token));
    const expected=Uint8Array.from(env.POWERBI_IMPORT_TOKEN_SHA256!.match(/../g)!,byte=>parseInt(byte,16));
    // Workers extension; the shared frontend DOM typings omit this native method.
    const subtle=crypto.subtle as SubtleCrypto & {timingSafeEqual(a:ArrayBuffer,b:Uint8Array):boolean};
    if(!subtle.timingSafeEqual(actual,expected))return reply({error:'Credencial de integração inválida.'},401);
    if((await bridgeControl(env)).paused)return reply({error:'Integração pausada pelo administrador.'},423);
    if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')
      return reply({error:'Envie JSON.'},415);
    if(Number(request.headers.get('Content-Length')||0)>12000000)return reply({error:'Dados maiores que 12 MB.'},413);
    const parsed=importSchema.safeParse(await readBody(request));
    if(!parsed.success)return reply({error:'Estrutura de importação inválida.'},400);
    const record=parsed.data;
    if(!/^powerbi-[a-f0-9]{64}$/.test(record.id)||request.headers.get('Idempotency-Key')!==record.id)
      return reply({error:'Chave de idempotência inválida.'},400);
    const now=new Date(),receivedAt=now.toISOString(),capturedAt=new Date(record.importedAt).toISOString();
    const today=day(now),allowedDate=env.POWERBI_IMPORT_BACKFILL_DATE||'';
    const until=Date.parse(env.POWERBI_IMPORT_BACKFILL_UNTIL||'');
    const allowedTime=Date.parse(allowedDate+'T00:00:00Z');
    // A historical exception names ONE date and expires within one hour.
    // Capture time remains current; report dates are never relabeled as today.
    const backfill=/^\d{4}-\d{2}-\d{2}$/.test(allowedDate)&&Number.isFinite(allowedTime)&&
      new Date(allowedTime).toISOString().slice(0,10)===allowedDate&&allowedDate<today&&record.reference===allowedDate&&
      Number.isFinite(until)&&until>now.getTime()&&until-now.getTime()<=60*60*1000;
    if(record.periodKind!=='day'||record.endDate||(record.reference!==today&&!backfill)||day(new Date(capturedAt))!==today)
      return reply({error:'Referência não autorizada. Use o próprio dia ou uma data histórica explicitamente liberada e ainda válida.'},400);
    if(now.getTime()-Date.parse(capturedAt)>15*60*1000||Date.parse(capturedAt)-now.getTime()>60*1000)
      return reply({error:'A coleta está expirada ou com horário inválido.'},400);
    const required=['seller','sale','clients','ticket','genSim','mp'] as const;
    if(mappingErrors(record.mapping,record.columns).length||required.some(field=>!record.mapping[field])||
       new Set(record.columns.map(normalizeIdentifier)).size!==record.columns.length||record.displayColumns.some(column=>!record.columns.includes(column))||
       new Set(record.records.map(row=>normalizeIdentifier(row.seller))).size!==record.records.length||
       record.records.every(row=>row.saleWasBlank)||record.records.some(row=>(row.date!==null&&row.date!==record.reference)||
         (row.saleWasBlank&&row.sale!==0)||(row.clientPremium!==null&&(row.clientPremium<0||row.clientPremium>100))||
         ['total','total geral','grand total','(em branco)'].includes(normalizeIdentifier(row.seller))))
      return reply({error:'Campos, datas ou registros inválidos.'},400);
    const store=env.STORE_ID,source='daily-sales';
    const team=(await allEmployees(env)).filter(person=>person.status==='ativo'&&isSalesRole(person.role));
    if(team.length&&!record.records.some(row=>!row.sellerUnidentified&&findEmployeeForSeller(row.seller,team)))
      return reply({error:'A coleta não corresponde à equipe da loja. Confira a conta do Power BI usada pelo robô. As vendas salvas foram preservadas.',code:'daily_store_not_confirmed'},422);
    const q=(sql:string,...values:(string|number|null)[])=>env.DB.prepare(sql).bind(...values);
    const state=()=>q('SELECT captured_at,received_at,request_id,import_id FROM powerbi_sync WHERE store_id=? AND source=?',store,source).first<Sync>();
    const receipt=(sync:Sync,duplicate:boolean,status=200)=>reply({id:record.id,storedId:sync.import_id,duplicate,receivedAt:sync.received_at},status);
    const fingerprint=hex(await crypto.subtle.digest('SHA-256',encode.encode(JSON.stringify({kind:record.periodKind,reference:record.reference,columns:record.columns,records:record.records}))));
    const byId=await q('SELECT id,fingerprint FROM imports WHERE store_id=? AND id=?',store,record.id).first<{id:string;fingerprint:string}>();
    if(byId&&byId.fingerprint!==fingerprint)return reply({error:'Identificador já utilizado com outro conteúdo.'},409);
    const previous=await state();
    if(previous&&capturedAt<=previous.captured_at) {
      if(previous.request_id===record.id&&previous.captured_at===capturedAt) {
        const stored=byId||await q('SELECT id,fingerprint FROM imports WHERE store_id=? AND id=?',store,previous.import_id).first<{id:string;fingerprint:string}>();
        if(stored?.fingerprint===fingerprint)return receipt(previous,true);
        return reply({error:'Chave já utilizada com outro conteúdo ou registro removido. Colete novamente.'},409);
      }
      return reply({error:'Há uma sincronização mais recente. Colete novamente.'},409);
    }
    const existing=byId||await q('SELECT id,fingerprint FROM imports WHERE store_id=? AND fingerprint=?',store,fingerprint).first<{id:string;fingerprint:string}>();
    const importId=existing?.id||record.id;
    const statements:D1PreparedStatement[]=[];
    if(existing) {
      // A newer capture may legitimately return to an earlier content snapshot.
      statements.push(q("UPDATE imports SET data=json_set(data,'$.importedAt',?) WHERE store_id=? AND id=?",capturedAt,store,importId));
    } else {
      const {records,...metadata}=record;
      statements.push(q('INSERT INTO imports VALUES(?,?,?,?)',store,importId,fingerprint,JSON.stringify({...metadata,importedAt:capturedAt})),
        ...records.map((row,index)=>q('INSERT INTO sales_rows VALUES(?,?,?,?)',store,importId,index,JSON.stringify(row))));
    }
    statements.push(...await goalSnapshotStatements(env,{...record,id:importId}));
    statements.push(q(`INSERT INTO powerbi_sync VALUES(?,?,?,?,?,?) ON CONFLICT(store_id,source) DO UPDATE SET
      captured_at=excluded.captured_at,received_at=excluded.received_at,request_id=excluded.request_id,import_id=excluded.import_id`,
      store,source,capturedAt,receivedAt,record.id,importId),
      q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,'integration:powerbi','sync',`imports/${importId}`,receivedAt));
    try {
      await env.DB.batch(statements);
    } catch {
      // Unique constraints/monotonic trigger roll back the complete batch.
      if((await bridgeControl(env)).paused)return reply({error:'Integração pausada pelo administrador.'},423);
      const current=await state();
      if(current&&current.request_id===record.id&&current.captured_at===capturedAt) {
        const stored=await q('SELECT fingerprint FROM imports WHERE store_id=? AND id=?',store,current.import_id).first<{fingerprint:string}>();
        if(stored?.fingerprint===fingerprint)return receipt(current,true);
      }
      if(current&&current.captured_at>=capturedAt)return reply({error:'Há uma sincronização mais recente. Colete novamente.'},409);
      return reply({error:'Recebimento não confirmado. Repita com a mesma chave.'},503);
    }
    return receipt({captured_at:capturedAt,received_at:receivedAt,request_id:record.id,import_id:importId},Boolean(existing),existing?200:201);
  } catch(error) {
    if(error instanceof Response)return reply({error:await error.text()},error.status);
    // Never log request bodies, authorization headers or database exception text.
    return reply({error:'Não foi possível confirmar a sincronização.'},503);
  }
}
