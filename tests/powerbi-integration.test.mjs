import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {webcrypto,timingSafeEqual,createHash,randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url),ts=require('typescript'),cache=new Map();
const crypto={randomUUID,getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:webcrypto.subtle.digest.bind(webcrypto.subtle),importKey:webcrypto.subtle.importKey.bind(webcrypto.subtle),encrypt:webcrypto.subtle.encrypt.bind(webcrypto.subtle),decrypt:webcrypto.subtle.decrypt.bind(webcrypto.subtle),
  timingSafeEqual:(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b))}};
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);
 const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const localRequire=id=>id.startsWith('.')?load(path.resolve(path.dirname(file),id+'.ts')):id.startsWith('@/')?load(id.slice(2)+'.ts'):require(id);
 vm.runInNewContext(source,{exports,require:localRequire,crypto,Request,Response,TextEncoder,TextDecoder,atob,btoa,console,URL,Error,fetch,AbortSignal});return exports;}
const handler=load('functions/api/[[path]].ts').onRequest;
const TOKEN='synthetic_test_'+ 'x'.repeat(40);
function fixture(){
 const db=new DatabaseSync(':memory:');for(const name of ['0001_cloud.sql','0003_powerbi_bridge.sql','0004_powerbi_monitor.sql','0006_goal_snapshots.sql','0007_campaign_sync.sql','0008_powerbi_credentials.sql','0009_powerbi_source.sql','0013_github_dispatch_token.sql','0015_remove_period_source.sql'])db.exec(fs.readFileSync('migrations/'+name,'utf8'));
 const result={db,failBatch:false};
 const DB={prepare(sql){return{bind(...args){return{async first(){return db.prepare(sql).get(...args)||null},async all(){return{results:db.prepare(sql).all(...args)}},async run(){return db.prepare(sql).run(...args)},execute(){return db.prepare(sql).run(...args)}}}}},
 async batch(statements){result.beforeBatch?.();db.exec('BEGIN');try{for(let i=0;i<statements.length;i++){if(result.failBatch&&i===statements.length-1)throw Error('synthetic failure');statements[i].execute();}db.exec('COMMIT');return []}catch(error){db.exec('ROLLBACK');throw error}}};
 result.env={DB,CLOUD_ENABLED:'1',SITE_LOGIN_ENABLED:'1',STORE_ID:'bridge-tests',POWERBI_BRIDGE_ENABLED:'1',POWERBI_IMPORT_HOST:'bridge.example',POWERBI_IMPORT_TOKEN_SHA256:createHash('sha256').update(TOKEN).digest('hex')};
 result.request=(record,options={})=>handler({env:{...result.env,...options.env},params:{path:(options.route||'integrations/powerbi/import').split('/')},request:new Request(options.url||'https://bridge.example/api/'+(options.route||'integrations/powerbi/import'),{method:options.method||'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+TOKEN,'Idempotency-Key':record?.id||'',...options.headers},...((options.method||'POST')==='GET'?{}:{body:options.raw??JSON.stringify(record)})})});
 result.count=table=>db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
 return result;
}
function record(index=1,offset=-3000){
 const reference=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const columns=['Vendedor','Venda','Clientes','Ticket Médio','Gen/Sim','MP'];
 return{id:'powerbi-'+String(index).padStart(64,'0'),importedAt:new Date(Date.now()+offset).toISOString(),fileName:'synthetic.csv',fileType:'csv',periodKind:'day',reference,rowCount:1,totalSale:index,
 mapping:{seller:'Vendedor',sale:'Venda',clients:'Clientes',ticket:'Ticket Médio',genSim:'Gen/Sim',mp:'MP',date:'',sector:'',clientPremium:''},displayColumns:columns,columns,
 records:[{sourceRow:2,seller:'Pessoa fictícia',sale:index,saleWasBlank:false,clients:1,ticket:index,genSim:0,mp:0,date:null,sector:null,clientPremium:null,raw:{Vendedor:'Pessoa fictícia',Venda:String(index),Clientes:'1','Ticket Médio':String(index),'Gen/Sim':'0',MP:'0'}}]};
}

const campaignAdmin=load('lib/cloud/campaign-sync.ts').handleCampaignSyncAdmin;
const dailyDispatch=load('lib/cloud/powerbi-daily-dispatch.ts').handleDailyDispatch;
const scheduledDispatch=load('lib/cloud/powerbi-scheduler.ts').handleScheduledDispatch;

test('agendamento autentica, respeita horário e evita coleta duplicada na mesma hora',async()=>{
 const f=fixture();
 try{
  f.db.exec(fs.readFileSync('migrations/0011_powerbi_daily_dispatch.sql','utf8'));
  const secret='s'.repeat(48);
  f.env.POWERBI_SCHEDULER_TOKEN_SHA256=createHash('sha256').update(secret).digest('hex');
  f.env.POWERBI_CAMPAIGN_DISPATCH_TOKEN='synthetic-dispatch';
  const at=new Date('2026-12-11T15:42:00Z');
  const request=(token=secret)=>new Request('https://bridge.example/api/integrations/powerbi/schedule',{method:'POST',headers:{Authorization:'Bearer '+token}});
  let calls=0;
  const send=async()=>{calls++;return Response.json({workflow_run_id:77})};
  assert.equal((await scheduledDispatch(request('x'.repeat(48)),f.env,send,at)).status,401);
  assert.equal((await scheduledDispatch(request(),f.env,send,new Date('2026-12-11T09:42:00Z'))).status,200);
  assert.equal(calls,0);
  const first=await scheduledDispatch(request(),f.env,send,at);
  assert.equal(first.status,202);
  assert.equal(calls,1);
  f.db.prepare('INSERT INTO powerbi_runs VALUES(?,?,?,?,?,?,?,?,?,?)').run('bridge-tests','77',1,'workflow_dispatch','upload','success',at.toISOString(),at.toISOString(),1,null);
  assert.equal((await scheduledDispatch(request(),f.env,send,at)).status,200);
  assert.equal(calls,1);
 }finally{f.db.close()}
});

test('campanha por quantidade prioriza Venda Un e não exibe moeda',()=>{
 const campaign=load('lib/campaigns/model.ts');
 const columns=['Vendedor','Venda','Venda Un','cargo'];
 assert.equal(campaign.suggestRankingMapping(columns,'quantity').value,'Venda Un');
 assert.equal(campaign.suggestRankingMapping(columns,'money').value,'Venda');
 assert.equal(campaign.formatCampaignValue(5050,'quantity'),'5.050');
 assert.match(campaign.formatCampaignValue(5050,'money'),/R\$/);
});

test('disparo diário é único por loja e acompanha somente a execução solicitada',async()=>{
 const f=fixture();
 try {
  f.db.exec(fs.readFileSync('migrations/0011_powerbi_daily_dispatch.sql','utf8'));
  f.env.POWERBI_CAMPAIGN_DISPATCH_TOKEN='synthetic-dispatch';
  const request=method=>new Request('https://bridge.example/api/integrations/powerbi/daily-dispatch',{method});
  let calls=0;
  const send=async(url,options)=>{
   calls++;
   assert.equal(new URL(url).pathname.split('/').at(-2),'sync.yml');
   assert.deepEqual(JSON.parse(options.body),{ref:'main',inputs:{mode:'upload'},return_run_details:true});
   return Response.json({workflow_run_id:42});
  };
  const results=await Promise.all([dailyDispatch(request('POST'),f.env,send),dailyDispatch(request('POST'),f.env,send)]);
  assert.deepEqual(results.map(result=>result.status).sort(),[202,409]);
  assert.equal(calls,1);
  const insert=f.db.prepare('INSERT INTO powerbi_runs VALUES(?,?,?,?,?,?,?,?,?,?)');
  const now=new Date().toISOString();
  insert.run('bridge-tests','41',1,'schedule','upload','success',now,now,1,null);
  const pending=await (await dailyDispatch(request('GET'),f.env)).json();
  assert.equal(pending.active,true);
  assert.equal(pending.run,null);
  insert.run('bridge-tests','42',1,'workflow_dispatch','upload','failed',now,now,1,'authentication_required');
  const finished=await (await dailyDispatch(request('GET'),f.env)).json();
  assert.equal(finished.active,false);
  assert.equal(finished.run.code,'authentication_required');
  f.db.prepare('INSERT INTO powerbi_control VALUES(?,?,?,?,?)').run('bridge-tests',1,1,now,'synthetic-admin');
  assert.equal((await dailyDispatch(request('POST'),f.env,send)).status,423);
  assert.equal(calls,1);
 } finally {f.db.close();}
});
function credentialsFixture(){
 const f=fixture();f.db.exec(fs.readFileSync('migrations/0002_site_login.sql','utf8'));
 Object.assign(f.env,{POWERBI_CREDENTIALS_KEY:Buffer.alloc(32,7).toString('base64'),ADMIN_USERNAME:'synthetic-admin'});
 const cookie='a'.repeat(64);
 f.db.prepare('INSERT INTO site_sessions VALUES(?,?,?,?,?,?)').run(createHash('sha256').update(cookie).digest('hex'),'bridge-tests','synthetic-admin','admin',Date.now()+3600000,Date.now());
 f.access={username:'reader@example.invalid',password:'Synthetic-only pass & spaces !',version:0};
 f.adminAccess=(body,method='PUT',headers={})=>f.request(body,{route:'integrations/powerbi/credentials',method,headers:{Cookie:'__Host-visao_session='+cookie,Origin:'https://bridge.example',...headers}});
 f.workerAccess=body=>f.request(body,{route:'integrations/powerbi/access'});
 return f;
}

test('token do GitHub é renovado só por administrador e nunca retorna ao navegador',async()=>{
 const f=credentialsFixture();
 const {handleGitHubDispatchToken,getGitHubDispatchToken}=load('lib/cloud/github-dispatch-token.ts');
 const route='integrations/powerbi/github-token';
 const valid='github_pat_'+'A'.repeat(70);
 const next='github_pat_'+'B'.repeat(70);
 const request=(body,method='PUT',headers={})=>f.request(body,{route,method,headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example',...headers}});
 const direct=(body,send)=>handleGitHubDispatchToken(new Request('https://bridge.example/api/'+route,{method:'PUT'}),f.env,'synthetic-admin',async()=>body,send);
 try{
  assert.equal((await f.request(null,{route,method:'GET'})).status,401);
  assert.equal((await request({token:valid,version:0},'PUT',{Origin:'https://evil.example'})).status,403);
  assert.equal((await direct({token:valid,version:0},async()=>new Response(null,{status:403}))).status,422);
  assert.equal(f.count('github_dispatch_token'),0);
  const accepted=async(url,options)=>{
   assert.equal(url,'https://api.github.com/repos/loadaut-creator/powerbi-bridge/actions/workflows/sync.yml');
   assert.equal(options.headers.Authorization,'Bearer '+valid);
   return new Response(null,{status:200,headers:{'github-authentication-token-expiration':'Wed, 30 Dec 2026 00:00:00 GMT'}});
  };
  const saved=await direct({token:valid,version:0},accepted);
  assert.equal(saved.status,200);
  assert.equal((await saved.text()).includes(valid),false);
  const row=f.db.prepare('SELECT * FROM github_dispatch_token').get();
  assert.equal(row.ciphertext.includes(valid),false);
  assert.equal(row.version,1);
  assert.equal(row.expires_at,'2026-12-30T00:00:00.000Z');
  assert.equal(await getGitHubDispatchToken(f.env),valid);
  f.db.exec(fs.readFileSync('migrations/0011_powerbi_daily_dispatch.sql','utf8'));
  f.env.POWERBI_CAMPAIGN_DISPATCH_TOKEN='old-server-token';
  const dispatchResult=await dailyDispatch(new Request('https://bridge.example/api/integrations/powerbi/daily-dispatch',{method:'POST'}),f.env,async(_url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer '+valid);
   return Response.json({workflow_run_id:42});
  });
  assert.equal(dispatchResult.status,202);
  assert.equal((await direct({token:next,version:0},accepted)).status,409);
  assert.equal((await direct({token:next,version:1},async()=>{throw Error('network') })).status,503);
  assert.equal(await getGitHubDispatchToken(f.env),valid);
  const metadata=await (await request(null,'GET')).json();
  assert.equal(metadata.configured,true);
  assert.equal(metadata.source,'panel');
  assert.equal(JSON.stringify(metadata).includes(valid),false);
 }finally{f.db.close();}
});

test('venda diária de outra equipe é recusada antes de gravar ou substituir vendas',async()=>{
 const f=fixture();try{
  const now=new Date().toISOString(),person={id:'synthetic-person',name:'Pessoa da loja',registration:'001',role:'Caixa',sector:'Caixa',status:'ativo',biIdentifier:'Pessoa da loja',hiredAt:'2020-01-01',createdAt:now,updatedAt:now};
  f.db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('bridge-tests','employees',person.id,JSON.stringify(person));
  assert.equal((await f.request(record())).status,422);assert.equal(f.count('imports'),0);
  const correct=record();correct.records[0].seller='Pessoa da loja';
  assert.equal((await f.request(correct)).status,201);
  const wrong=record(2,-1000);assert.equal((await f.request(wrong)).status,422);assert.equal(f.count('imports'),1);
 }finally{f.db.close();}
});

test('origem de período desativada e link diário validado',async()=>{
 const f=credentialsFixture(),url='https://app.powerbi.com/groups/me/reports/00000000-0000-0000-0000-000000000001/ReportSectionTest';
 try{
  const call=(route,body,method='PUT')=>f.request(body,{route:route.split('?')[0],url:'https://bridge.example/api/'+route,method,headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example'}});
  assert.equal((await call('integrations/powerbi/source',{url,version:0})).status,200);
  assert.equal((await call('integrations/powerbi/source?kind=range',{url:url+'?bookmarkGuid=period',version:0})).status,410);
  assert.equal((await (await call('integrations/powerbi/source',null,'GET')).json()).url,url);
  assert.equal((await call('integrations/powerbi/source?kind=range',null,'GET')).status,410);
  const schema=load('lib/cloud/validation.ts').importSchema;
  assert.equal(schema.safeParse({...record(),powerBiUrl:'javascript:alert(1)'}).success,false);
  assert.equal(schema.safeParse({...record(),powerBiUrl:url}).success,true);
 }finally{f.db.close();}
});

test('fonte diária: administrador salva, robô recebe; revisão e origem protegem mudanças',async()=>{
 const f=credentialsFixture(),route='integrations/powerbi/source',url='https://app.powerbi.com/groups/me/reports/00000000-0000-0000-0000-000000000001/ReportSectionTest';
 const call=(body,method='PUT',headers={})=>f.request(body,{route,method,headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example',...headers}});
 try {
  assert.equal((await f.request(null,{route,method:'GET'})).status,401);
  assert.equal((await call({url,version:0},'PUT',{Origin:'https://evil.example'})).status,403);
  assert.equal((await call({url:'https://evil.example/view',version:0})).status,400);
  assert.equal((await call({url:'https://user:pass@app.powerbi.com/view',version:0})).status,400);
  assert.equal((await call({url:'https://app.powerbi.com/home',version:0})).status,400);
  assert.equal((await call({url,version:0})).status,200);
  assert.equal((await (await call(null,'GET')).json()).url,url);
  const updated=url+'?bookmarkGuid=synthetic';
  assert.equal((await call({url:updated,version:1})).status,200);
  assert.equal((await call({url,version:1})).status,409);
  const state=await (await f.request(null,{route:'integrations/powerbi/control',method:'GET'})).json();
  assert.equal(state.dailyReportUrl,updated);
  assert.equal((await f.request(null,{route:'integrations/powerbi/control',method:'GET',headers:{Authorization:''}})).status,401);
  assert.equal(f.db.prepare("SELECT count(*) n FROM audit_log WHERE resource='integrations/powerbi/source'").get().n,2);
  f.failBatch=true;
  assert.equal((await call({url,version:2})).status,500);
  assert.equal((await (await call(null,'GET')).json()).url,updated);
 } finally {f.db.close();}
});

test('acesso do robô: somente administrador salva e consulta metadados; senha nunca retorna ao navegador',async()=>{
 const f=credentialsFixture();try{
  assert.equal((await f.request(null,{route:'integrations/powerbi/credentials',method:'GET'})).status,401);
  assert.equal((await f.adminAccess(f.access,'PUT',{Origin:'https://other.example'})).status,403);
  const save=await f.adminAccess(f.access);assert.equal(save.status,200);
  const metadata=await save.json();assert.equal(metadata.configured,true);assert.equal(metadata.version,1);
  const stored=f.db.prepare('SELECT * FROM powerbi_credentials').get();
  for(const text of [JSON.stringify(metadata),JSON.stringify(stored),JSON.stringify(f.db.prepare('SELECT * FROM audit_log').all())]){
   assert.equal(text.includes(f.access.password),false);assert.equal(text.includes(f.access.username),false);
  }
  assert.ok(stored.ciphertext.length>30);assert.equal(Buffer.from(stored.nonce,'base64').length,12);
  const read=await (await f.adminAccess(null,'GET')).json();assert.equal('password' in read,false);assert.equal('username' in read,false);
 }finally{f.db.close();}
});

test('acesso do robô: descriptografia restrita ao runner, origem, pausa e repetição protegidas',async()=>{
 const f=credentialsFixture();try{
  await f.adminAccess(f.access);
  assert.equal((await f.request({action:'claim'},{route:'integrations/powerbi/access',headers:{Authorization:''}})).status,401);
  assert.equal((await f.request({action:'claim'},{route:'integrations/powerbi/access',headers:{Origin:'https://bridge.example'}})).status,403);
  const response=await f.workerAccess({action:'claim'});assert.equal(response.status,200);
  const access=await response.json();assert.equal(access.username,f.access.username);assert.equal(access.password,f.access.password);
  assert.equal((await f.workerAccess({action:'claim'})).status,429);
  assert.equal((await f.workerAccess({attemptId:access.attemptId,outcome:'success'})).status,200);
  const state=await (await f.adminAccess(null,'GET')).json();assert.equal(state.lastResult,'success');assert.equal('password' in state,false);
  f.db.prepare('INSERT INTO powerbi_control VALUES(?,1,0,?,?)').run('bridge-tests',new Date().toISOString(),'synthetic-admin');
  assert.equal((await f.workerAccess({action:'claim'})).status,423);
 }finally{f.db.close();}
});

test('acesso do robô: senha recusada ou MFA interrompem novas tentativas até revisão do administrador',async()=>{
 for(const outcome of ['verification_required','invalid_credentials']){
  const f=credentialsFixture();try{
   await f.adminAccess(f.access);const {attemptId}=await (await f.workerAccess({action:'claim'})).json();
   await f.workerAccess({attemptId,outcome});
   f.db.prepare('UPDATE powerbi_credentials SET last_attempt_at=?').run(new Date(Date.now()-3600000).toISOString());
   assert.equal((await f.workerAccess({action:'claim'})).status,423);
   assert.equal((await f.adminAccess({...f.access,version:1,password:'Changed synthetic password'})).status,200);
   assert.equal((await f.workerAccess({action:'claim'})).status,200);
   // An old runner cannot overwrite the outcome of a replacement credential.
   await f.workerAccess({attemptId,outcome:'invalid_credentials'});
   assert.equal((await (await f.adminAccess(null,'GET')).json()).lastResult,'pending');
  }finally{f.db.close();}
 }
});

test('acesso do robô: revisão impede sobrescrita e remoção apaga o conteúdo cifrado',async()=>{
 const f=credentialsFixture();try{
  assert.equal((await f.adminAccess({...f.access,version:99})).status,409);
  await f.adminAccess(f.access);assert.equal((await f.adminAccess(f.access)).status,409);
  assert.equal((await f.adminAccess({version:0},'DELETE')).status,409);
  assert.equal((await f.adminAccess({version:1},'DELETE')).status,200);
  const row=f.db.prepare('SELECT * FROM powerbi_credentials').get();assert.equal(row.ciphertext,'');assert.equal(row.nonce,'');assert.equal(row.version,2);
  assert.equal((await f.workerAccess({action:'claim'})).status,404);
 }finally{f.db.close();}
});

test('acesso do robô: chave ausente, conteúdo adulterado e falha transacional não expõem credenciais',async()=>{
 const f=credentialsFixture();try{
  f.env.POWERBI_CREDENTIALS_KEY=undefined;assert.equal((await f.adminAccess(f.access)).status,503);
  f.env.POWERBI_CREDENTIALS_KEY=Buffer.alloc(32,7).toString('base64');f.failBatch=true;
  assert.equal((await f.adminAccess(f.access)).status,409);assert.equal(f.count('powerbi_credentials'),0);f.failBatch=false;
  await f.adminAccess(f.access);
  f.env.POWERBI_CREDENTIALS_KEY=Buffer.alloc(32,8).toString('base64');
  const denied=await f.workerAccess({action:'claim'});assert.equal(denied.status,503);assert.equal((await denied.text()).includes(f.access.password),false);
 }finally{f.db.close();}
});

function campaignFixture(){
 const f=fixture();Object.assign(f.env,{POWERBI_CAMPAIGNS_ENABLED:'1',POWERBI_CAMPAIGN_DISPATCH_TOKEN:'synthetic-dispatch-only'});
 const c={id:'synthetic-campaign',name:'Campanha de teste',sector:'Balcão',metric:'money',startsAt:'2026-10-15',endsAt:'2026-11-30',status:'published',powerBiUrl:'https://app.powerbi.com/groups/test',rules:'',prize:'',order:0,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),ranking:{fileName:'original.csv',importedAt:new Date().toISOString(),rows:[{seller:'Pessoa original',value:1}]}};
 f.db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('bridge-tests','campaigns',c.id,JSON.stringify(c));
 f.db.prepare('INSERT INTO revisions VALUES(?,?,0)').run('bridge-tests','campaigns');
 f.campaign=c;
 f.admin=(send=async()=>new Response(null,{status:204}))=>campaignAdmin(new Request('https://bridge.example/api/campaign-sync',{method:'POST'}),f.env,'synthetic-admin',async()=>({campaignId:c.id}),send);
 f.jobRequest=(id)=>f.request(null,{route:'integrations/powerbi/campaign',method:'GET',url:'https://bridge.example/api/integrations/powerbi/campaign?id='+id});
 f.result=(id)=>({id,capturedAt:new Date().toISOString(),rows:[{seller:'Pessoa A',value:100},{seller:'Pessoa B',value:25}]});
 f.sendRank=(body)=>f.request(body,{route:'integrations/powerbi/campaign'});
 return f;
}

test('campanhas: exclusão isolada, revisão, auditoria e cancelamento de coleta sem apagar vendas',async()=>{
 const f=credentialsFixture(),route='campaigns/synthetic-delete';
 const call=(version,headers={})=>f.request({version},{route,method:'DELETE',headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example',...headers}});
 try {
  f.db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('bridge-tests','campaigns','synthetic-delete',JSON.stringify({name:'Excluir teste'}));
  f.db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('bridge-tests','campaigns','keep',JSON.stringify({name:'Manter teste'}));
  f.db.prepare('INSERT INTO revisions VALUES(?,?,0)').run('bridge-tests','campaigns');
  const job=randomUUID();f.db.prepare("INSERT INTO campaign_sync_jobs VALUES(?,?,?,'running',?,?,NULL,NULL,NULL)").run('bridge-tests',job,'synthetic-delete','{}',new Date().toISOString());
  assert.equal((await f.request(record())).status,201);
  assert.equal((await f.request({version:0},{route,method:'DELETE'})).status,401);
  assert.equal((await call(0,{Origin:'https://evil.example'})).status,403);
  assert.equal((await call(9)).status,409);
  assert.equal(f.db.prepare("SELECT count(*) n FROM documents WHERE resource='campaigns'").get().n,2);
  assert.equal((await call(0)).status,200);
  assert.equal(f.db.prepare("SELECT count(*) n FROM documents WHERE resource='campaigns'").get().n,1);
  assert.equal(f.db.prepare('SELECT status,code FROM campaign_sync_jobs WHERE id=?').get(job).code,'campaign_removed');
  assert.equal(f.count('imports'),1);assert.equal(f.count('sales_rows'),1);
  assert.equal(f.db.prepare("SELECT count(*) n FROM audit_log WHERE action='delete' AND resource=?").get(route).n,1);
  assert.equal((await call(1)).status,404);
 } finally{f.db.close();}
});

test('campanhas: falha na exclusão desfaz documento, revisão e cancelamento da coleta',async()=>{
 const f=credentialsFixture();try{
  f.db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('bridge-tests','campaigns','rollback',JSON.stringify({name:'Preservar'}));
  f.db.prepare('INSERT INTO revisions VALUES(?,?,0)').run('bridge-tests','campaigns');
  f.failBatch=true;
  assert.equal((await f.request({version:0},{route:'campaigns/rollback',method:'DELETE',headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example'}})).status,500);
  assert.ok(f.db.prepare("SELECT id FROM documents WHERE id='rollback'").get());
  assert.equal(f.db.prepare("SELECT version FROM revisions WHERE resource='campaigns'").get().version,0);
 }finally{f.db.close();}
});

test('campanhas: cada falha conhecida apresenta motivo e caminhos de recuperação seguros',()=>{
 const feedback=load('lib/campaigns/sync-feedback.ts').campaignSyncFeedback;
 for(const code of ['authentication_required','export_unavailable','campaign_period_mismatch','campaign_columns_missing','campaign_totals_mismatch','campaign_sector_missing','campaign_empty','validation_failed','dispatch_http_403','request_expired','download_timeout','unexpected_error']){
  const info=feedback(code);assert.ok(info.title.length>10);assert.ok(info.steps.length);assert.ok(info.actions.length);
  assert.ok(info.actions.every(action=>['edit','import','report','settings'].includes(action)));
 }
 assert.equal(JSON.stringify(feedback('private_url_or_secret')).includes('private_url_or_secret'),false);
});

test('campanha: diagnóstico detalhado é aceito sem texto livre e preserva ranking',async()=>{
 const f=campaignFixture();try{const {id}=await (await f.admin()).json();await f.jobRequest(id);
  assert.equal((await f.sendRank({id,code:'campaign_period_mismatch'})).status,200);
  assert.equal(f.db.prepare('SELECT code FROM campaign_sync_jobs WHERE id=?').get(id).code,'campaign_period_mismatch');
  assert.deepEqual(JSON.parse(f.db.prepare("SELECT data FROM documents WHERE resource='campaigns'").get().data).ranking,f.campaign.ranking);
  assert.equal((await f.sendRank({id,code:'private_diagnostic_text'})).status,400);
 }finally{f.db.close();}
});

test('campanha: disparo fixo não expõe token, clique duplo não inicia outra coleta',async()=>{
 const f=campaignFixture();try{
  let count=0;const dispatch=async(url,options)=>{count++;assert.equal(url,'https://api.github.com/repos/loadaut-creator/powerbi-bridge/actions/workflows/campaign.yml/dispatches');assert.equal(options.redirect,'manual');assert.deepEqual(Object.keys(JSON.parse(options.body).inputs),['job_id']);return new Response(null,{status:204});};
  const response=await f.admin(dispatch);assert.equal(response.status,202);const body=await response.json();assert.ok(body.id);assert.equal(JSON.stringify(body).includes('synthetic-dispatch-only'),false);
  assert.equal((await f.admin(dispatch)).status,202);assert.equal(count,1);
  assert.equal(f.count('imports'),0);assert.equal(f.count('sales_rows'),0);
 }finally{f.db.close();}
});

test('campanha: só confirma ranking escolhido, recibo idempotente, sem alterar venda diária',async()=>{
 const f=campaignFixture();try{
  const {id}=await (await f.admin()).json();assert.equal((await f.jobRequest(id)).status,200);
  const result=f.result(id);assert.equal((await f.sendRank(result)).status,201);
  const c=JSON.parse(f.db.prepare("SELECT data FROM documents WHERE resource='campaigns'").get().data);
  assert.deepEqual(c.ranking.rows,result.rows);assert.equal(c.name,f.campaign.name);
  assert.equal(f.db.prepare("SELECT version FROM revisions WHERE resource='campaigns'").get().version,1);
  assert.equal((await (await f.sendRank(result)).json()).duplicate,true);
  assert.equal((await f.sendRank({...result,rows:[{seller:'Pessoa C',value:50}]})).status,409);
  assert.equal(f.count('imports'),0);assert.equal(f.count('sales_rows'),0);
 }finally{f.db.close();}
});

test('campanha: falha de disparo, login, pausa e dados inválidos preservam ranking',async()=>{
 for(const kind of ['dispatch','login','pause','empty','duplicate']){
  const f=campaignFixture();try{
   if(kind==='dispatch'){assert.equal((await f.admin(async()=>new Response(null,{status:403}))).status,503);}
   else{
    const {id}=await (await f.admin()).json();await f.jobRequest(id);
    if(kind==='pause'){f.db.prepare('INSERT INTO powerbi_control VALUES(?,1,0,?,?)').run('bridge-tests',new Date().toISOString(),'synthetic-admin');assert.equal((await f.sendRank(f.result(id))).status,423);}
    if(kind==='login')assert.equal((await f.sendRank({id,code:'authentication_required'})).status,200);
    if(kind==='empty')assert.equal((await f.sendRank({...f.result(id),rows:[]})).status,400);
    if(kind==='duplicate')assert.equal((await f.sendRank({...f.result(id),rows:[{seller:'Pessoa A',value:1},{seller:'pessoa a',value:2}]})).status,400);
   }
   assert.deepEqual(JSON.parse(f.db.prepare("SELECT data FROM documents WHERE resource='campaigns'").get().data).ranking,f.campaign.ranking);
   assert.equal(f.db.prepare("SELECT version FROM revisions WHERE resource='campaigns'").get().version,0);
  }finally{f.db.close();}
 }
});

test('campanha: edição concorrente e erro transacional não perdem dados',async()=>{
 for(const kind of ['edit','transaction','pause-race']){
  const f=campaignFixture();try{
   const {id}=await (await f.admin()).json();await f.jobRequest(id);
   if(kind==='edit')f.db.prepare("UPDATE documents SET data=json_set(data,'$.name','Nome corrigido','$.updatedAt',?) WHERE resource='campaigns'").run(new Date(Date.now()+1).toISOString());
   if(kind==='transaction')f.failBatch=true;
   if(kind==='pause-race')f.beforeBatch=()=>f.db.prepare('INSERT INTO powerbi_control VALUES(?,1,0,?,?)').run('bridge-tests',new Date().toISOString(),'synthetic-admin');
   assert.equal((await f.sendRank(f.result(id))).status,409);
   assert.deepEqual(JSON.parse(f.db.prepare("SELECT data FROM documents WHERE resource='campaigns'").get().data).ranking,f.campaign.ranking);
   assert.equal(f.db.prepare('SELECT status FROM campaign_sync_jobs').get().status,'running');
  }finally{f.db.close();}
 }
});

test('campanha: integração não configurada, acesso sem login e Origin alheio são bloqueados',async()=>{
 const f=campaignFixture();try{
  f.env.POWERBI_CAMPAIGNS_ENABLED=undefined;assert.equal((await f.admin()).status,503);
  assert.equal((await f.request(null,{route:'campaign-sync',method:'GET'})).status,401);
  const id='00000000-0000-4000-8000-000000000001';
  assert.equal((await f.request(null,{route:'integrations/powerbi/campaign',method:'GET',url:'https://bridge.example/api/integrations/powerbi/campaign?id='+id,headers:{Origin:'https://bridge.example'}})).status,403);
  assert.equal(f.count('campaign_sync_jobs'),0);
 }finally{f.db.close();}
});

test('controle do robô é autenticado, não aceita Origin e pausa bloqueia importação',async()=>{
 const f=fixture();try{
  const route='integrations/powerbi/control';
  assert.equal((await f.request(null,{route,method:'GET',headers:{Authorization:''}})).status,401);
  assert.equal((await f.request(null,{route,method:'GET',headers:{Origin:'https://bridge.example'}})).status,403);
  const state=await (await f.request(null,{route,method:'GET'})).json();assert.equal(state.paused,false);
  f.db.prepare('INSERT INTO powerbi_control VALUES(?,1,0,?,?)').run('bridge-tests',new Date().toISOString(),'synthetic-admin');
  assert.equal((await f.request(null,{route,method:'GET'})).status,200);
  assert.equal((await f.request(record())).status,423);assert.equal(f.count('imports'),0);
  const start={runId:'123',attempt:1,event:'schedule',mode:'upload',status:'running'};
  assert.equal((await f.request(start,{route})).status,423);
  assert.equal((await f.request({...start,status:'paused'},{route})).status,200);
  assert.equal(f.count('powerbi_runs'),1);
 }finally{f.db.close();}
});

test('pausa concorrente impede gravação atomicamente, preservando o histórico',async()=>{
 const f=fixture();try{
  f.beforeBatch=()=>f.db.prepare('INSERT OR IGNORE INTO powerbi_control VALUES(?,1,0,?,?)').run('bridge-tests',new Date().toISOString(),'synthetic-admin');
  assert.equal((await f.request(record())).status,423);
  for(const table of ['imports','sales_rows','powerbi_sync','audit_log','goal_snapshots'])assert.equal(f.count(table),0);
 }finally{f.db.close();}
});

test('telemetria não aceita falso sucesso, dados livres ou reversão de estado final',async()=>{
 const f=fixture(),route='integrations/powerbi/control';try{
  const start={runId:'124',attempt:1,event:'workflow_dispatch',mode:'upload',status:'running'};
  assert.equal((await f.request({...start,status:'success'},{route})).status,409);
  assert.equal((await f.request(start,{route})).status,200);
  assert.equal((await f.request({...start,status:'success'},{route})).status,409);
  assert.equal((await f.request({...start,status:'failed',code:'sensitive free text'},{route})).status,400);
  assert.equal((await f.request({...start,status:'failed',code:'authentication_required',elapsedSeconds:1},{route})).status,200);
  assert.equal((await f.request(start,{route})).status,200);
  assert.equal(f.db.prepare('SELECT status,code FROM powerbi_runs').get().status,'failed');
  assert.equal((await f.request({...start,runId:'125',status:'running',secret:'must not be saved'},{route})).status,400);
  const next={...start,runId:'126'};await f.request(next,{route});
  assert.equal((await f.request(record(5,-1000))).status,201);
  assert.equal((await f.request({...next,status:'success',elapsedSeconds:1.5},{route})).status,200);
  assert.equal(f.db.prepare("SELECT status FROM powerbi_runs WHERE run_id='126'").get().status,'success');
 }finally{f.db.close();}
});

test('integração desativada por padrão; token exclusivo não dá acesso às outras rotas',async()=>{
 const f=fixture();try{
  assert.equal((await f.request(record(),{env:{POWERBI_BRIDGE_ENABLED:undefined}})).status,503);
  assert.equal((await f.request(record(),{headers:{Authorization:''}})).status,401);
  assert.equal((await f.request(record(),{headers:{Authorization:'Bearer '+'z'.repeat(43)}})).status,401);
  for(const route of ['imports','state','employees'])assert.equal((await f.request(null,{route,method:'GET'})).status,401);
  assert.equal(f.count('imports'),0);
 }finally{f.db.close()}
});
test('integração exige HTTPS, host exato, método, JSON, chave e ausência de Origin de navegador',async()=>{
 const f=fixture();try{
  for(const options of [{url:'http://bridge.example/api/integrations/powerbi/import'},{url:'https://other.example/api/integrations/powerbi/import'},{headers:{Origin:'https://bridge.example'}}])assert.equal((await f.request(record(),options)).status,403);
  assert.equal((await f.request(null,{method:'GET'})).status,405);
  assert.equal((await f.request(record(),{headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await f.request(record(),{headers:{'Idempotency-Key':'different'}})).status,400);
  assert.equal((await f.request(record(),{raw:'not-json'})).status,400);
  assert.equal((await f.request(record(),{headers:{'Content-Length':'12000001'}})).status,413);
  assert.equal(f.count('imports'),0);
 }finally{f.db.close()}
});
test('recebe atomicamente, confirma persistência e registra data técnica da sincronização',async()=>{
 const f=fixture(),body=record();try{
  const response=await f.request(body),ack=await response.json();
  assert.equal(response.status,201);assert.equal(ack.id,body.id);assert.equal(ack.storedId,body.id);assert.equal(ack.duplicate,false);
  assert.ok(Number.isFinite(Date.parse(ack.receivedAt)));assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.equal(f.count('imports'),1);assert.equal(f.count('sales_rows'),1);assert.equal(f.count('powerbi_sync'),1);assert.equal(f.count('audit_log'),1);
  const audit=f.db.prepare('SELECT actor,action FROM audit_log').get();assert.equal(audit.actor,'integration:powerbi');assert.equal(audit.action,'sync');
  assert.equal(JSON.parse(f.db.prepare('SELECT data FROM imports').get().data).importedAt,body.importedAt);
 }finally{f.db.close()}
});
test('repetição da mesma coleta confirma sem duplicar; mesma chave com outro conteúdo é rejeitada',async()=>{
 const f=fixture(),body=record();try{
  await f.request(body);const again=await f.request(body);assert.equal(again.status,200);assert.equal((await again.json()).duplicate,true);
  assert.equal(f.count('imports'),1);assert.equal(f.count('audit_log'),1);
  const changed=record(2);changed.id=body.id;assert.equal((await f.request(changed)).status,409);assert.equal(f.count('sales_rows'),1);
 }finally{f.db.close()}
});
test('deduplica conteúdo de importação anterior e confirma o ID recebido separadamente do armazenado',async()=>{
 const f=fixture(),body=record();try{
  await f.request(body);const next={...body,id:'powerbi-'+'f'.repeat(64),importedAt:new Date(Date.parse(body.importedAt)+500).toISOString()};
  const response=await f.request(next),ack=await response.json();assert.equal(response.status,200);assert.equal(ack.id,next.id);assert.equal(ack.storedId,body.id);assert.equal(ack.duplicate,true);
  assert.equal(f.count('imports'),1);assert.equal(f.count('audit_log'),2);
  const conflict=record(2);conflict.id=next.id;conflict.importedAt=next.importedAt;
  assert.equal((await f.request(conflict)).status,409);
 }finally{f.db.close()}
});
test('snapshot corrigido pode voltar a conteúdo anterior; coleta atrasada não substitui a atual',async()=>{
 const f=fixture(),first=record(1,-4000),second=record(2,-3000),back={...first,importedAt:new Date(Date.now()-2000).toISOString()};try{
  assert.equal((await f.request(first)).status,201);assert.equal((await f.request(second)).status,201);
  assert.equal((await f.request(back)).status,200);assert.equal(f.count('imports'),2);
  assert.equal(f.db.prepare('SELECT import_id FROM powerbi_sync').get().import_id,first.id);
  assert.equal(JSON.parse(f.db.prepare('SELECT data FROM imports WHERE id=?').get(first.id).data).importedAt,back.importedAt);
  assert.equal((await f.request(second)).status,409);
 }finally{f.db.close()}
});
test('período, relógio, total, linhas e metadados inválidos não gravam nada',async()=>{
 const f=fixture();try{
  for(const change of [{periodKind:'month',reference:'2026-10'},{reference:'2020-01-01'}, {importedAt:new Date(Date.now()-16*60*1000).toISOString()},
    {importedAt:new Date(Date.now()+120000).toISOString()},{totalSale:999},{rowCount:2},{displayColumns:['missing']}])assert.equal((await f.request({...record(),...change})).status,400);
  const blank=record();blank.records[0].saleWasBlank=true;assert.equal((await f.request(blank)).status,400);
  assert.equal(f.count('imports'),0);assert.equal(f.count('audit_log'),0);
 }finally{f.db.close()}
});
test('erro na última etapa da transação desfaz dados, linhas e cursor; tentativa pode ser retomada',async()=>{
 const f=fixture(),body=record();try{
  f.failBatch=true;assert.equal((await f.request(body)).status,503);
  for(const table of ['imports','sales_rows','powerbi_sync','audit_log','goal_snapshots'])assert.equal(f.count(table),0);
  f.failBatch=false;assert.equal((await f.request(body)).status,201);
 }finally{f.db.close()}
});
test('duas requisições simultâneas idênticas mantêm somente um snapshot e uma auditoria',async()=>{
 const f=fixture(),body=record();try{
  const responses=await Promise.all([f.request(body),f.request(body)]);
  assert.deepEqual(responses.map(response=>response.status).sort(),[200,201]);assert.equal(f.count('imports'),1);assert.equal(f.count('audit_log'),1);assert.equal(f.count('goal_snapshots'),1);
 }finally{f.db.close()}
});

test('robô fixa metas na primeira coleta e preserva a fotografia nas seguintes e na virada de dia',async()=>{
 const f=fixture(),first=record(1,-4000),next=record(2,-2000);try{
  const employee={id:'person',name:'Pessoa fictícia',registration:'001',biIdentifier:'Pessoa fictícia',sector:'Balcão',role:'Balconista',status:'ativo',hiredAt:'2020-01-01',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  const goal={month:first.reference.slice(0,7),sector:'Balcão',metric:'sale',target:3000,days:30};
  f.db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('bridge-tests','employees','person',JSON.stringify(employee));
  f.db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('bridge-tests','goals','sale',JSON.stringify(goal));
  assert.equal((await f.request(first)).status,201);
  const saved=f.db.prepare('SELECT data FROM goal_snapshots').get().data;
  assert.equal(JSON.parse(saved).rows[0].targets.sale,100);
  f.db.prepare("UPDATE documents SET data=? WHERE resource='goals'").run(JSON.stringify({...goal,target:9000}));
  f.db.prepare("UPDATE documents SET data=? WHERE resource='employees'").run(JSON.stringify({...employee,status:'inativo',sector:'Caixa'}));
  assert.equal((await f.request(next)).status,201);assert.equal(f.db.prepare('SELECT data FROM goal_snapshots').get().data,saved);
  // A historical backfill does not fabricate the past day's configuration.
  const past=new Date(Date.parse(first.reference+'T12:00:00Z')-86400000).toISOString().slice(0,10);
  const historical={...record(3,-1000),reference:past};
  assert.equal((await f.request(historical,{env:{POWERBI_IMPORT_BACKFILL_DATE:past,POWERBI_IMPORT_BACKFILL_UNTIL:new Date(Date.now()+60000).toISOString()}})).status,201);
  assert.equal(f.count('goal_snapshots'),1);
  const snapshots=load('lib/goals/snapshot.ts');
  const tomorrow=new Date(Date.parse(first.reference+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  const newDay=snapshots.createGoalSnapshot(tomorrow,[{...goal,month:tomorrow.slice(0,7),target:9000}],[employee],[],'next-day',new Date().toISOString());
  assert.equal(newDay.rows[0].targets.sale,300);assert.notEqual(newDay.date,JSON.parse(saved).date);
 }finally{f.db.close();}
});
test('concorrência com capturas diferentes preserva o cursor mais recente',async()=>{
 const f=fixture(),older=record(1,-3000),newer=record(2,-2000);try{
  await Promise.all([f.request(newer),f.request(older)]);
  assert.equal(f.db.prepare('SELECT request_id FROM powerbi_sync').get().request_id,newer.id);
  assert.equal(f.count('imports'),1);assert.equal(f.count('audit_log'),1);
 }finally{f.db.close()}
});
test('exclusão concorrente não permite confirmar um snapshot que deixou de existir',async()=>{
 const f=fixture(),body=record();try{
  await f.request(body);
  f.beforeBatch=()=>{f.db.prepare('DELETE FROM imports WHERE id=?').run(body.id);f.beforeBatch=null;};
  const next={...body,importedAt:new Date(Date.parse(body.importedAt)+500).toISOString()};
  assert.equal((await f.request(next)).status,503);assert.equal(f.count('imports'),0);assert.equal(f.count('powerbi_sync'),0);
  assert.equal((await f.request(next)).status,201);assert.equal(f.count('imports'),1);
 }finally{f.db.close()}
});

test('histórico exige data exata, janela curta e captura atual; preserva a referência original',async()=>{
 const today=record().reference;
 const previous=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const beforePrevious=new Date(Date.parse(today+'T00:00:00Z')-2*86400000).toISOString().slice(0,10);
 const body={...record(),reference:previous};body.records[0].date=previous;
 const env={POWERBI_IMPORT_BACKFILL_DATE:previous,POWERBI_IMPORT_BACKFILL_UNTIL:new Date(Date.now()+30*60*1000).toISOString()};
 const f=fixture();try{
  assert.equal((await f.request(body)).status,400);
  for(const change of [
   {POWERBI_IMPORT_BACKFILL_DATE:beforePrevious},
   {POWERBI_IMPORT_BACKFILL_DATE:'2026-02-30'},
   {POWERBI_IMPORT_BACKFILL_UNTIL:new Date(Date.now()-1000).toISOString()},
   {POWERBI_IMPORT_BACKFILL_UNTIL:new Date(Date.now()+2*60*60*1000).toISOString()},
   {POWERBI_IMPORT_BACKFILL_UNTIL:'invalid'},
  ])assert.equal((await f.request(body,{env:{...env,...change}})).status,400);
  assert.equal((await f.request({...body,importedAt:previous+'T12:00:00Z'},{env})).status,400);
  assert.equal(f.count('imports'),0);
  assert.equal((await f.request(body,{env})).status,201);
  const stored=JSON.parse(f.db.prepare('SELECT data FROM imports').get().data);
  assert.equal(stored.reference,previous);assert.equal(stored.importedAt,body.importedAt);
  const current=record(2,0);
  assert.equal((await f.request(current,{env})).status,201);
  assert.equal(JSON.parse(f.db.prepare('SELECT data FROM imports WHERE id=?').get(current.id).data).reference,today);
 }finally{f.db.close()}
});

test('venda não identificada preserva valor e origem vazia sem se passar por funcionário',async()=>{
 const f=fixture(),body=record();try{
  body.records[0].sellerUnidentified=true;
  assert.equal((await f.request(body)).status,400);
  body.records[0].seller='Não identificado no Power BI (linha 2)';
  assert.equal((await f.request(body)).status,400);
  body.records[0].raw.Vendedor='';
  assert.equal((await f.request(body)).status,201);
  const stored=JSON.parse(f.db.prepare('SELECT data FROM sales_rows').get().data);
  assert.equal(stored.sale,body.records[0].sale);assert.equal(stored.raw.Vendedor,'');assert.equal(stored.sellerUnidentified,true);
  const sales=load('lib/sales/dashboard.ts');
  const employees=[{id:'fiction',name:stored.seller,registration:'fiction',biIdentifier:stored.seller,role:'Balconista',status:'ativo'}];
  assert.equal(sales.validSalesEntries([{records:[stored]}],employees).length,0);
 }finally{f.db.close()}
});


test('retenção diária limpa parciais existentes, mantém datas, lojas, períodos e metas',async()=>{
 const f=fixture();try{
  const first=record(301,-6000),last=record(302,-4000);
  assert.equal((await f.request(first)).status,201);
  assert.equal((await f.request(last)).status,201);
  const snapshot=f.db.prepare('SELECT data FROM goal_snapshots').get().data;
  const insert=(store,id,metadata)=>{
   const {records,...data}=metadata;
   f.db.prepare('INSERT INTO imports VALUES(?,?,?,?)').run(store,id,id,JSON.stringify({...data,id}));
   f.db.prepare('INSERT INTO sales_rows VALUES(?,?,?,?)').run(store,id,0,JSON.stringify(metadata.records[0]));
  };
  insert('bridge-tests','yesterday',{...first,reference:'2020-01-01'});
  insert('another-store','other-store',first);
  insert('bridge-tests','range',{...first,periodKind:'range',endDate:first.reference});
  // A manual update can be newer than the robot receipt; repair its pointer before pruning.
  insert('bridge-tests','manual',{...last,importedAt:new Date(Date.now()-1000).toISOString()});
  f.db.exec(fs.readFileSync('migrations/0012_daily_import_retention.sql','utf8'));
  assert.equal(f.count('imports'),4);assert.equal(f.count('sales_rows'),4);
  assert.equal(f.db.prepare('SELECT import_id FROM powerbi_sync').get().import_id,'manual');
  assert.equal(f.db.prepare('SELECT data FROM goal_snapshots').get().data,snapshot);
  assert.equal(f.db.prepare('PRAGMA foreign_key_check').all().length,0);
  f.db.exec(fs.readFileSync('migrations/0012_daily_import_retention.sql','utf8'));
  assert.equal(f.count('imports'),4);
 }finally{f.db.close();}
});

test('retenção mantém somente a última coleta, aceita queda de valor e preserva falhas e idempotência',async()=>{
 const f=fixture();try{
  f.db.exec(fs.readFileSync('migrations/0012_daily_import_retention.sql','utf8'));
  const first=record(310,-6000),next=record(311,-4000);
  assert.equal((await f.request(first)).status,201);
  const goals=f.db.prepare('SELECT data FROM goal_snapshots').get().data;
  assert.equal((await f.request(next)).status,201);
  assert.equal(f.count('imports'),1);assert.equal(f.count('sales_rows'),1);
  assert.equal(f.db.prepare('SELECT import_id FROM powerbi_sync').get().import_id,next.id);
  assert.equal((await f.request(next)).status,200);
  const lower={...first,importedAt:new Date(Date.now()-2000).toISOString()};
  assert.equal((await f.request(lower)).status,201);
  assert.equal(f.count('imports'),1);assert.equal(f.db.prepare('SELECT id FROM imports').get().id,first.id);
  assert.equal((await f.request(next)).status,409);
  f.failBatch=true;
  assert.equal((await f.request(record(312,-500))).status,503);
  assert.equal(f.count('imports'),1);assert.equal(f.count('sales_rows'),1);
  assert.equal(f.db.prepare('SELECT import_id FROM powerbi_sync').get().import_id,first.id);
  assert.equal(f.db.prepare('SELECT data FROM goal_snapshots').get().data,goals);
  assert.equal(f.db.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{f.db.close();}
});

test('importação manual substitui diária; exclusão individual e lote misto protegem o resultado',async()=>{
 const f=credentialsFixture();try{
  f.db.exec(fs.readFileSync('migrations/0012_daily_import_retention.sql','utf8'));
  const call=(route,body,method='POST')=>f.request(body,{route,method,headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example'}});
  const first=record(320,-6000),next=record(321,-4000);
  assert.equal((await f.request(first)).status,201);
  assert.equal((await call('imports',next)).status,201);
  assert.equal(f.count('imports'),1);assert.equal(f.count('sales_rows'),1);
  assert.equal(f.db.prepare('SELECT import_id FROM powerbi_sync').get().import_id,next.id);
  const period={...record(322),periodKind:'range',reference:'2020-01-01',endDate:'2020-01-02'};
  assert.equal((await call('imports',period)).status,201);
  assert.equal((await call('imports/'+next.id,null,'DELETE')).status,409);
  assert.equal((await call('imports/bulk-delete',{ids:[period.id,next.id]})).status,409);
  assert.equal(f.count('imports'),2);assert.equal(f.count('sales_rows'),2);
  assert.equal((await call('imports/bulk-delete',{ids:[period.id]})).status,200);
  assert.equal(f.count('imports'),1);
  assert.equal((await call('imports',first)).status,409);
  assert.equal(f.count('imports'),1);
 }finally{f.db.close();}
});

test('limpeza do mês anterior exige administrador e preserva outros meses e períodos cruzados',async()=>{
 const f=credentialsFixture();
 try{
  f.db.exec(fs.readFileSync('migrations/0012_daily_import_retention.sql','utf8'));
  f.db.exec(fs.readFileSync('migrations/0014_previous_month_purge.sql','utf8'));
  const {previousMonthKey}=load('lib/bi/retention.ts');
  const month=previousMonthKey(),[year,number]=month.split('-').map(Number);
  const next=new Date(Date.UTC(year,number,1)).toISOString().slice(0,10);
  const insert=(id,reference,endDate,periodKind)=>{
   const original=record(400+id.length);
   const {records,...metadata}=original;
   f.db.prepare('INSERT INTO imports VALUES(?,?,?,?)').run('bridge-tests',id,id,JSON.stringify({...metadata,id,reference,...(endDate?{endDate,periodKind:'range'}:{}),...(periodKind?{periodKind}:{})}));
   f.db.prepare('INSERT INTO sales_rows VALUES(?,?,?,?)').run('bridge-tests',id,0,JSON.stringify(records[0]));
  };
  insert('previous-day',month+'-05');
  insert('previous-range',month+'-10',month+'-12');
  insert('previous-month',month,undefined,'month');
  insert('cross-month',month+'-28',next);
  insert('current-day',next);
  const call=(body,headers={})=>f.request(body,{route:'imports/previous-month',headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example',...headers}});
  assert.equal((await f.request(null,{route:'imports/previous-month',method:'GET'})).status,401);
  assert.equal((await f.request(null,{route:'imports/previous-day',method:'DELETE',headers:{Cookie:'__Host-visao_session='+'a'.repeat(64),Origin:'https://bridge.example'}})).status,409);
  const body={month,ids:['previous-day','previous-range','previous-month'],confirmation:`APAGAR ${month}`};
  assert.equal((await call(body,{Origin:'https://evil.example'})).status,403);
  assert.equal((await call({...body,confirmation:'APAGAR'})).status,400);
  assert.equal((await call({...body,ids:['previous-day']})).status,409);
  assert.equal(f.count('imports'),5);
  const response=await call(body);
  assert.equal(response.status,200);
  assert.equal((await response.json()).deleted,3);
  assert.deepEqual(f.db.prepare('SELECT id FROM imports ORDER BY id').all().map(row=>row.id),['cross-month','current-day']);
  assert.equal(f.count('sales_rows'),2);
  assert.equal(f.count('import_purge_grants'),0);
  assert.equal(f.db.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{f.db.close();}
});


test('robô recebe o padrão específico da campanha e preserva essa configuração ao salvar ranking',async()=>{
 const f=campaignFixture();try{
  const rankingImport={columns:['Pessoa','Unidades','Setor'],mapping:{seller:'Pessoa',value:'Unidades',group:'Setor'}};
  f.db.prepare("UPDATE documents SET data=? WHERE resource='campaigns'").run(JSON.stringify({...f.campaign,metric:'quantity',rankingImport}));
  const response=await f.admin();assert.equal(response.status,202);
  const {id}=await response.json(),job=await(await f.jobRequest(id)).json();
  assert.deepEqual(job.mapping,rankingImport.mapping);assert.equal(job.metric,'quantity');
  assert.equal((await f.sendRank(f.result(id))).status,409);
  assert.deepEqual(JSON.parse(f.db.prepare("SELECT data FROM documents WHERE resource='campaigns'").get().data).ranking,f.campaign.ranking);
  assert.equal((await f.sendRank({...f.result(id),mapping:rankingImport.mapping})).status,201);
  const saved=JSON.parse(f.db.prepare("SELECT data FROM documents WHERE resource='campaigns'").get().data);
  assert.deepEqual(saved.rankingImport,rankingImport);
 }finally{f.db.close();}
});

test('mudança das colunas padrão durante coleta impede publicar o resultado anterior',async()=>{
 const f=campaignFixture();try{
  const rankingImport={columns:['Pessoa','Venda','Unidades'],mapping:{seller:'Pessoa',value:'Venda',group:''}};
  f.db.prepare("UPDATE documents SET data=? WHERE resource='campaigns'").run(JSON.stringify({...f.campaign,rankingImport}));
  const {id}=await(await f.admin()).json();await f.jobRequest(id);
  f.db.prepare("UPDATE documents SET data=json_set(data,'$.rankingImport.mapping.value','Unidades') WHERE resource='campaigns'").run();
  assert.equal((await f.sendRank(f.result(id))).status,409);
  const saved=JSON.parse(f.db.prepare("SELECT data FROM documents WHERE resource='campaigns'").get().data);
  assert.deepEqual(saved.ranking,f.campaign.ranking);
 }finally{f.db.close();}
});

