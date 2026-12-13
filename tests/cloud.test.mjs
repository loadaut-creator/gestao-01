import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {webcrypto} from 'node:crypto';
const require=createRequire(import.meta.url);const ts=require('typescript');
const cache=new Map();let publicJwk;
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);
 const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const localRequire=id=>id.startsWith('.')?load(path.resolve(path.dirname(file),id+'.ts')):id.startsWith('@/')?load(id.slice(2)+'.ts'):require(id);
 vm.runInNewContext(source,{exports,require:localRequire,crypto:webcrypto,Request,Response,TextEncoder,TextDecoder,atob,console,URL,Error,fetch:async()=>Response.json({keys:[publicJwk]})});return exports;
}
const handler=load('functions/api/[[path]].ts').onRequest;
const biNumbers=load('lib/bi/numbers.ts');
const biModel=load('lib/bi/model.ts');
const biPresentation=load('lib/bi/presentation.ts');
const campaigns=load('lib/campaigns/model.ts');
const campaignGroups=load('lib/campaigns/rankings.ts');
const dailyGoalsModel=load('lib/goals/daily.ts');
const campaign={id:'campaign-test',name:'Teste MP',sector:'Balcão',metric:'money',startsAt:'2020-01-01',endsAt:'2099-12-31',status:'published',powerBiUrl:'https://app.powerbi.com/report/test',rules:'',prize:'',order:0,createdAt:'2026-10-22T12:00:00.000Z',updatedAt:'2026-10-22T12:00:00.000Z',ranking:{fileName:'teste.csv',importedAt:'2026-10-22T12:00:00.000Z',rows:[{seller:'Pessoa externa',value:31146}]}};

test('percentual do Excel preserva unidade e a apresentação usa 60%, inclusive zero e ausência',()=>{
 assert.equal(biNumbers.excelStyledNumericText('0.6','0.00%'),'60%');
 assert.equal(biNumbers.excelStyledNumericText('60','General'),'60');
 assert.equal(biNumbers.excelStyledNumericText('0.6','0.00"%"'),'0,6');
 assert.equal(biNumbers.percentageText(60),'60%');assert.equal(biNumbers.percentageText(68.29),'68,29%');
 assert.equal(biNumbers.percentageText(0),'0%');assert.equal(biNumbers.percentageText(null),'—');
 const columns=['Vendedor','Venda','Venda MP','% Cupons Identificados'];const mapping=biModel.suggestMapping(columns);
 assert.equal(mapping.mp,'Venda MP');assert.equal(mapping.clientPremium,'% Cupons Identificados');
 const row=biModel.validateRows({columns,rows:[['Pessoa fictícia','100','10','60%']]},mapping,new Set(),new Set(['pessoa ficticia']))[0].record;
 assert.ok(row);assert.equal(row.clientPremium,60);assert.equal(row.mp,10);
 assert.equal(biPresentation.dailySalesValue(row,'clientPremium'),'60%');
 const fractional=biModel.validateRows({columns,rows:[['Pessoa fictícia','100','10','0,6']]},mapping,new Set(),new Set())[0].record;
 assert.equal(fractional.clientPremium,60);assert.equal(biPresentation.dailySalesValue(fractional,'clientPremium'),'60%');
 assert.equal(biModel.validateRows({columns,rows:[['Pessoa fictícia','100','10','101%']]},mapping,new Set(),new Set())[0].record,null);
});
test('consulta do colaborador conserva um período e acompanha a última parcial sem somar snapshots',()=>{
 const record={id:'test',periodKind:'day',reference:'2026-11-05',importedAt:'2026-11-05T12:00:00Z',records:[{seller:'Ana',sale:0}],totalSale:0};
 const periods=load('lib/bi/periods.ts'),scope=load('lib/cloud/employee-scope.ts');
 const day=(id,reference,importedAt,sale,seller='Ana')=>({...record,id,reference,importedAt,totalSale:sale,records:[{...record.records[0],seller,sale}]});
 const old=day('old','2026-11-05','2026-11-05T12:00:00Z',100),latest=day('new','2026-11-05','2026-11-05T15:00:00Z',150),yesterday=day('yesterday','2026-11-04','2026-11-04T15:00:00Z',300);
 const selection=periods.importPeriodKey(old);
 assert.equal(periods.latestPeriodImports([old,latest,yesterday]).length,2);
 assert.equal(periods.selectedPeriodImport([old,latest,yesterday],selection).totalSale,150);
 assert.equal(periods.selectedPeriodImport([old,latest,yesterday],periods.importPeriodKey(yesterday)).totalSale,300);
 const employee={id:'employee',name:'Ana',registration:'100',status:'ativo'};
 const visible=scope.scopeEmployeeImports([old,latest,yesterday],employee.id,[employee]);
 assert.equal(visible.length,2);assert.equal(visible[0].totalSale,150);
 // A missing seller in the latest snapshot must not resurrect an older partial.
 assert.equal(scope.scopeEmployeeImports([old,{...latest,records:[{...latest.records[0],seller:'Outra pessoa'}]}],employee.id,[employee]).length,0);
 const range={...old,id:'range',periodKind:'range',endDate:'2026-11-10'},otherRange={...range,id:'other-range',endDate:'2026-11-15'};
 assert.equal(periods.latestPeriodImports([old,range,otherRange]).length,3);
});
test('painel do colaborador mostra falta de todos indicadores definidos sem inventar dados',()=>{
 const record={id:'test',periodKind:'day',reference:'2026-11-05',importedAt:'2026-11-05T12:00:00Z',records:[{seller:'Pessoa fictícia',sale:0}],totalSale:0};
 const progress=load('lib/goals/employee-progress.ts');
 const sample={...record,reference:'2026-11-05',records:[{...record.records[0],sale:150,ticket:50,mp:20,clients:3,genSim:10,clientPremium:60}]};
 const targets={sale:200,ticket:75,mp:15,clients:5,genSim:50,clientPremium:70};
 const cells=progress.employeeGoalProgress([sample],'2026-11-05',targets);
 assert.equal(cells.length,6);
 assert.equal(cells.map(c=>c.remaining).join(','),'50,0,25,40,2,10');
 assert.equal(progress.employeeGoalProgress([sample],'2026-11-06',targets).every(c=>c.remaining===null),true);
 assert.equal(progress.employeeGoalProgress([sample],'2026-11-05',{sale:200,mp:null}).length,1);
 const older={...sample,id:'older',importedAt:'2020-01-01T00:00:00Z',records:[{...sample.records[0],sale:1}]};
 assert.equal(progress.employeeGoalProgress([sample,older],'2026-11-05',targets)[0].actual,150);
 const current={sale:300,mp:20,clientPremium:70},registered={sale:200,mp:null};
 const today=progress.employeeMetricTargets(registered,current,true);
 assert.equal(today.sale,200);assert.equal(today.mp,20);assert.equal(today.clientPremium,70);
 const historical=progress.employeeMetricTargets(registered,current,false);
 assert.equal(historical.sale,200);assert.equal(historical.mp,undefined);assert.equal(historical.clientPremium,undefined);
 const performance=load('lib/goals/performance.ts');
 const employee={id:'p',sector:'Balcão',status:'ativo',role:'Balconista'};
 const bases=performance.employeeDailyMetricBases([{month:'2026-11',sector:'Balcão',metric:'mp',target:600,days:30},{month:'2026-11',sector:'Balcão',metric:'ticket',target:75},{month:'2026-11',sector:'Balcão',metric:'clientPremium',target:70}],[employee],employee);
 assert.equal(bases[0].targets.mp,20);assert.equal(bases[0].targets.ticket,75);assert.equal(bases[0].targets.clientPremium,70);
});
test('rankings agrupam linhas e setores, mantendo somente campanhas vigentes',()=>{
 const records=[{...campaign,id:'c1',name:'CAMPANHA CIMED',sector:'Balcão'}, {...campaign,id:'c2',name:'CIMED — PERFUMISTA',sector:'Perfumaria',order:1}, {...campaign,id:'c3',name:'Cimed - Caixa',sector:'Caixa',order:2}, {...campaign,id:'mp',name:'MP - BALCAO',order:3}, {...campaign,id:'draft',name:'Cimed',status:'draft'}, {...campaign,id:'closed',name:'Cimed',status:'closed'}, {...campaign,id:'future',name:'Cimed',startsAt:'2027-01-01'}, {...campaign,id:'past',name:'Cimed',endsAt:'2026-10-21'}];
 const groups=campaignGroups.groupActiveRankings(records,'2026-10-22');
 assert.equal(groups.length,2);assert.equal(groups[0].name,'CIMED');assert.equal(groups[0].campaigns.map(c=>c.sector).join(','),'Balcão,Perfumaria,Caixa');assert.equal(groups[1].campaigns.length,1);
 assert.equal(groups[0].campaigns[0].ranking.rows[0].seller,'Pessoa externa');
 assert.equal(campaignGroups.campaignLine({...campaign,name:'EMS & Culturelle'}),'EMS & Culturelle');
 assert.equal(campaignGroups.campaignLine({...campaign,line:'Linha especial'}),'Linha especial');
 assert.equal(campaignGroups.groupActiveRankings([{...campaign,name:'Nome A',line:'CIMED'},{...campaign,id:'b',name:'Nome B',line:'cimed'}],'2026-10-22').length,1);
 assert.equal(campaignGroups.groupActiveRankings([]).length,0);
});
test('importação manual de campanhas prioriza Venda independente da posição e mantém alternativas por métrica',()=>{
 const columns=['Nome','Venda','Venda Un','Valor Vlr Geral','Vendedor','cargo'];
 const mapping=campaigns.suggestRankingMapping(columns,'money');
 assert.equal(mapping.value,'Venda');assert.equal(mapping.seller,'Vendedor');
 for(const metric of ['money','quantity']){
  assert.equal(campaigns.suggestRankingMapping([...columns].reverse(),metric).value,'Venda');
  assert.equal(campaigns.suggestRankingMapping(['Venda Un','  VENDA  ','Valor Vlr Geral'],metric).value,'  VENDA  ');
 }
 assert.equal(campaigns.suggestRankingMapping(['Venda Un','Valor Vlr Geral','Vlr Geral'],'money').value,'Valor Vlr Geral');
 assert.equal(campaigns.suggestRankingMapping(['Venda Un','Valor Vlr Geral'],'quantity').value,'Venda Un');
 assert.equal(campaigns.suggestRankingMapping(['Valor Vlr Geral'],'quantity').value,'');
 assert.equal(campaigns.suggestRankingMapping(['Venda Un'],'money').value,'');
 const result=campaigns.inspectCampaignRanking({columns,rows:[['Alternativo','999','200','10','Pessoa','BALC. MEDICAMENTO']]},mapping,'Balcão');
 assert.equal(result.rows[0].value,999);
 const manual=campaigns.inspectCampaignRanking({columns,rows:[['Alternativo','999','200','10','Pessoa','BALC. MEDICAMENTO']]},{...mapping,value:'Valor Vlr Geral'},'Balcão');
 assert.equal(manual.rows[0].value,10);
});
test('campanhas: planilha agrupada, células vazias, totais e lista sem cadastro',()=>{
 const columns=['Cargo | Vendedor | Filial','Vendedor','Venda'];
 const table={columns,rows:[['BALC. MEDICAMENTO','Total','1254641,77'],['','Renata','31146'],['','Anna','4581,56'],['','Homônimo','0'],['','Devolução','-2'],['','Sem valor',''],['PERFUMARIA','Total','90'],['','Outra pessoa','90']]};
 const mapping=campaigns.suggestRankingMapping(columns,'money');
 const result=campaigns.inspectCampaignRanking(table,mapping,'Balcão');
 assert.equal(result.errors.length,0);assert.equal(result.rows.length,3);assert.equal(result.rows[0].value,31146);assert.equal(result.rows[1].value,4581.56);assert.equal(result.ignored,5);
 assert.equal(campaigns.inspectCampaignRanking(table,mapping,'Todos').rows.length,4);
 assert.equal(campaigns.inspectCampaignRanking(table,{seller:'Venda',value:'Venda'}).errors.length,1);
 const ranked=campaigns.campaignRanking({...campaign,ranking:{...campaign.ranking,rows:[{seller:'Bia',value:10},{seller:'Ana',value:10},{seller:'Caio',value:5}]}});
 assert.equal(ranked.map(row=>row.rank).join(','),'1,1,3');assert.equal(ranked[0].seller,'Ana');
 assert.equal(campaigns.normalizeSearch('João'),'joao');
 assert.equal(campaigns.campaignSchema.safeParse({...campaign,endsAt:'2019-01-01'}).success,false);
 assert.equal(campaigns.campaignSchema.safeParse({...campaign,powerBiUrl:'https://other.example/'}).success,false);
});
const salesDashboard=load('lib/sales/dashboard.ts');

test('Outros exige escolha explícita, ignora totais e não duplica colaborador reconhecido',()=>{
 const employee={id:'person',name:'Pessoa A',registration:'001',biIdentifier:'Pessoa A',role:'Balconista',status:'ativo',biAliases:['Nome alternativo']};
 const records=[{records:[{seller:'Pessoa A',sale:100},{seller:'Canal exemplo',sale:20},{seller:'Não selecionado',sale:80},{seller:'Total',sale:200},{seller:'Filtros aplicados: data',sale:500},{seller:'Não identificado no Power BI (linha 8)',sale:50,sellerUnidentified:true},{seller:'Nome alternativo',sale:10}]}];
 assert.equal(salesDashboard.sumSales(salesDashboard.validSalesEntries(records,[employee])),110);
 const chosen=['Canal exemplo','Pessoa A','Total','Filtros aplicados: data','Não identificado no Power BI (linha 8)'].map(name=>({id:biModel.normalizeIdentifier(name),name}));
 const entries=salesDashboard.validSalesEntries(records,[employee],chosen);
 assert.equal(salesDashboard.sumSales(entries),130);assert.equal(entries.filter(e=>e.employeeId===null).length,1);
 assert.equal(salesDashboard.applySalesFilter(entries,{sector:'Outros',employeeId:''})[0].row.seller,'Canal exemplo');
 assert.equal(salesDashboard.sumSales(salesDashboard.applySalesFilter(entries,{sector:'Balcão',employeeId:''})),110);
 assert.equal(biModel.findEmployeeForSeller('Nome alternativo',[employee]).id,'person');
});

test('fechamento diário usa última coleta, preserva ontem e reinicia hoje em Brasília',()=>{
 const morning={id:'morning',periodKind:'day',reference:'2026-10-24',importedAt:'2026-10-24T11:00:00.000Z',records:[{seller:'Pessoa fictícia',sale:100}]};
 const closing={...morning,id:'closing',importedAt:'2026-10-25T02:05:00.000Z',records:[{seller:'Pessoa fictícia',sale:350}]};
 const next={...morning,id:'next',reference:'2026-10-25',importedAt:'2026-10-25T11:05:00.000Z',records:[{seller:'Pessoa fictícia',sale:20}]};
 assert.equal(salesDashboard.businessDate(new Date('2026-10-25T02:59:59.000Z')),'2026-10-24');
 assert.equal(salesDashboard.businessDate(new Date('2026-10-25T03:00:00.000Z')),'2026-10-25');
 assert.equal(salesDashboard.latestImportForDay([morning,closing],'2026-10-24').id,'closing');
 assert.equal(salesDashboard.latestImportForDay([morning,closing],'2026-10-25'),null);
 assert.equal(salesDashboard.latestImportForDay([morning,next,closing],'2026-10-25').records[0].sale,20);
 const days=salesDashboard.monthImports([morning,next,closing],'2026-10');
 assert.equal(days.map(item=>item.id).join(','),'closing,next');
 assert.equal(days.reduce((sum,item)=>sum+item.records[0].sale,0),370);
 assert.equal(closing.records[0].sale,350);
});
test('decimais numéricos do Excel não viram milhares na leitura em português',()=>{
 for(const [raw,expected] of [['261.243',261.243],['145.044',145.044],['2.985',2.985],['93.8949',93.8949],['1234',1234],['-2.985',-2.985],['0',0]]) {
  assert.equal(biModel.parseLocaleNumber(biNumbers.excelNumericText(raw)),expected);
 }
 assert.equal(biModel.parseLocaleNumber('1.234,56'),1234.56);
 assert.equal(biModel.parseLocaleNumber('1.234'),1234);
 assert.equal(biModel.parseLocaleNumber(biNumbers.excelNumericText('')),null);
});
const migration=load('lib/cloud/migration.ts');
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('migrations/0001_cloud.sql','utf8').replace(/^\uFEFF/,''));
db.exec(fs.readFileSync('migrations/0002_site_login.sql','utf8'));
db.exec(fs.readFileSync('migrations/0003_powerbi_bridge.sql','utf8'));
db.exec(fs.readFileSync('migrations/0004_powerbi_monitor.sql','utf8'));
db.exec(fs.readFileSync('migrations/0005_daily_sales_lookup.sql','utf8'));
db.exec(fs.readFileSync('migrations/0006_goal_snapshots.sql','utf8'));
const binding={prepare(sql){return{bind(...args){return{async first(){return db.prepare(sql).get(...args)||null},async all(){return{results:db.prepare(sql).all(...args)}} ,run(){return db.prepare(sql).run(...args)},returnsRows:/^SELECT\b|\bRETURNING\b/i.test(sql)}}}},async batch(statements){db.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(statement.returnsRows?await statement.all():statement.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}};
const env={DB:binding,CLOUD_ENABLED:'1',ACCESS_TEAM_DOMAIN:'test.cloudflareaccess.com',ACCESS_AUD:'aud-test',ADMIN_EMAIL:'admin@example.com'};
const pair=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
publicJwk={...await webcrypto.subtle.exportKey('jwk',pair.publicKey),kid:'test-key'};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
async function token(email,extra={}){const data=encode({alg:'RS256',kid:'test-key'})+'.'+encode({email,iss:'https://test.cloudflareaccess.com',aud:['aud-test'],iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+60,...extra});return data+'.'+Buffer.from(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(data))).toString('base64url')}
async function request(route,method='GET',body,auth,origin='https://app.example.com') {return handler({env,params:{path:route.split('?')[0].split('/')},request:new Request('https://app.example.com/api/'+route,{method,headers:{'Content-Type':'application/json',Origin:origin,...auth?{'Cf-Access-Jwt-Assertion':auth}:{}},...body!==undefined?{body:JSON.stringify(body)}:{}})});}
const admin=await token('admin@example.com');
const record={id:'imp1',importedAt:'2026-10-22T12:00:00.000Z',fileName:'vendas.csv',fileType:'csv',periodKind:'day',reference:'2026-10-22',rowCount:1,totalSale:100,mapping:{seller:'Vendedor',sale:'Venda',clients:'',ticket:'',genSim:'',mp:'',date:'',sector:'',clientPremium:''},displayColumns:['Vendedor','Venda'],columns:['Vendedor','Venda'],records:[{sourceRow:2,seller:'Ana',sale:100,saleWasBlank:false,clients:null,ticket:null,genSim:null,mp:null,date:null,sector:null,clientPremium:null,raw:{Vendedor:'Ana',Venda:'100'}}]};
test('API protegida, sessão e assinatura',async()=>{
 assert.equal((await request('state')).status,401);
 assert.equal((await request('state','GET',undefined,await token('admin@example.com',{exp:1}))).status,401);
 const forged=admin.slice(0,-15)+'AAAAAAAAAAAAAAA';assert.equal((await request('state','GET',undefined,forged)).status,401);
 assert.equal((await request('state','GET',undefined,await token('admin@example.com',{aud:['wrong']}))).status,401);
 assert.equal((await request('session','GET',undefined,admin)).status,200);
 assert.equal((await request('state','GET',undefined,await token('other@example.com'))).status,403);
});
test('revisões impedem sobrescrita e preservam transações',async()=>{
 const data=[{month:'2026-10',sector:'Balcão',metric:'sale',target:100}];
 assert.equal((await request('goals','PUT',{version:0,data},admin)).status,200);
 assert.equal((await request('goals','PUT',{version:0,data:[]},admin)).status,409);
 const state=await(await request('state','GET',undefined,admin)).json();assert.equal(state.data.goals.length,1);assert.equal(state.versions.goals,1);
 assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE resource='goals'").get().n,1);
 assert.equal((await request('goals','PUT',{version:1,data:[]},admin,'https://other.example.com')).status,403);
 assert.equal((await request('goals','PUT',{version:1,data:[{...data[0],target:-1}]},admin)).status,400);
});
test('importação atômica, deduplicação, conferência dos totais e exclusão',async()=>{
 assert.equal((await request('imports','POST',record,admin)).status,201);
 const duplicate=await(await request('imports','POST',{...record,id:'imp2'},admin)).json();assert.equal(duplicate.duplicate,true);
 assert.equal((await(await request('imports','GET',undefined,admin)).json()).length,1);
 assert.equal((await request('imports','POST',{...record,totalSale:999},admin)).status,400);
 assert.equal((await request('imports/imp1','DELETE',undefined,admin)).status,200);
 assert.equal(db.prepare('SELECT count(*) AS n FROM sales_rows').get().n,0);
});
test('consulta não pode gravar e gerente não pode gerenciar acessos ou excluir',async()=>{
 db.prepare("INSERT INTO documents VALUES(?,?,?,?)").run('visao-308','users','viewer@example.com',JSON.stringify({email:'viewer@example.com',role:'viewer',active:true}));
 db.prepare("INSERT INTO documents VALUES(?,?,?,?)").run('visao-308','users','manager@example.com',JSON.stringify({email:'manager@example.com',role:'manager',active:true}));
 const viewer=await token('viewer@example.com');const manager=await token('manager@example.com');
 assert.equal((await request('state','GET',undefined,viewer)).status,200);
 assert.equal((await request('goals','PUT',{version:1,data:[]},viewer)).status,403);
 assert.equal((await request('users','PUT',{version:0,data:[]},manager)).status,403);
 assert.equal((await request('imports/imp1','DELETE',undefined,manager)).status,403);
});
test('migração identifica conflitos e permite retomar dados idênticos',()=>{
 const empty={schemaVersion:1,employees:[],goals:[],templates:[],imports:[]};
 const first={...empty,imports:[record]};
 assert.equal(migration.mergeMigration(first,first).imports.length,1);
 assert.equal(migration.mergeMigration(first,first).conflicts.length,0);
 assert.equal(migration.mergeMigration({...first,imports:[{...record,totalSale:99}]},first).conflicts.length,1);
});
test('prévia da migração valida tudo antes de transferir',async()=>{
 const body={schemaVersion:1,employees:[],goals:[],templates:[],imports:[record]};
 assert.equal((await request('validate-migration','POST',body,admin)).status,200);
 assert.equal((await request('validate-migration','POST',{...body,imports:[{...record,totalSale:999}]},admin)).status,400);
 assert.equal(db.prepare('SELECT count(*) AS n FROM imports').get().n,0);
});
test('sem ativação, o deploy preserva o modo local e não expõe dados',async()=>{
 const session=await handler({env:{CLOUD_ENABLED:'0'},params:{path:['session']},request:new Request('https://app.example.com/api/session')});
 assert.equal((await session.json()).mode,'local');
 const state=await handler({env:{CLOUD_ENABLED:'0'},params:{path:['state']},request:new Request('https://app.example.com/api/state')});
 assert.equal(state.status,503);
});
const siteAuth=load('lib/cloud/site-auth.ts');
const siteEnv={...env,SITE_LOGIN_ENABLED:'1',ADMIN_USERNAME:'admin-test',ADMIN_PASSWORD_HASH:'pbkdf2-sha256-100000$adminsalt$'+await siteAuth.passwordHash('test-admin-password','adminsalt'),EMPLOYEE_PASSWORD_HASH:'pbkdf2-sha256-100000$employeesalt$'+await siteAuth.passwordHash('test-staff-password','employeesalt')};
async function siteRequest(route,method='GET',body,cookie='',ip='198.51.100.7',origin='https://app.example.com'){
 return handler({env:siteEnv,params:{path:route.split('?')[0].split('/')},request:new Request('https://app.example.com/api/'+route,{method,headers:{'Content-Type':'application/json',Origin:origin,'CF-Connecting-IP':ip,Cookie:cookie},...body!==undefined?{body:JSON.stringify(body)}:{}})});
}
const person=(id,name,registration,status='ativo')=>({id,name,registration,status,role:'Balconista',jobTitle:'BALC. MEDICAMENTO',sector:'Balcão',hiredAt:'2020-01-01',biIdentifier:name,createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'});
function addPerson(employee){db.prepare("INSERT OR REPLACE INTO documents VALUES(?,?,?,?)").run('visao-308','employees',employee.id,JSON.stringify(employee));}
test('login próprio: credenciais, cookies seguros, logout e bloqueio de sessão falsa',async()=>{
 const unauth=await(await siteRequest('session')).json();assert.equal(unauth.authenticated,false);
 assert.equal((await siteRequest('state')).status,401);
 assert.equal((await siteRequest('auth/login','POST',{username:'admin-test',password:'wrong'})).status,401);
 assert.equal((await siteRequest('auth/login','POST',{username:'admin-test',password:'test-admin-password'},'','198.51.100.7','https://evil.example')).status,403);
 const login=await siteRequest('auth/login','POST',{username:'admin-test',password:'test-admin-password',remember:true});
 assert.equal(login.status,200);const cookie=login.headers.get('set-cookie');
 assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=Lax/);assert.match(cookie,/Max-Age=604800/);
 const session=await login.json();assert.equal(session.role,'admin');assert.equal(session.password,undefined);
 assert.equal((await siteRequest('state','GET',undefined,cookie.split(';')[0])).status,200);
 assert.equal((await siteRequest('state','GET',undefined,'__Host-visao_session='+ 'a'.repeat(64))).status,401);
 assert.equal((await siteRequest('auth/logout','POST',{},cookie.split(';')[0])).status,200);
 assert.equal((await siteRequest('state','GET',undefined,cookie.split(';')[0])).status,401);
});
test('matrícula: só suas vendas e dados, bloqueio de escrita e de funcionário inativo',async()=>{
 addPerson(person('employee-1','Ana','100'));addPerson(person('employee-2','Beatriz','200'));
 const mixed={...record,id:'scope1',rowCount:2,totalSale:1000,records:[record.records[0],{...record.records[0],sourceRow:3,seller:'Beatriz',sale:900,raw:{Vendedor:'Beatriz',Venda:'900'}}]};
 assert.equal((await request('imports','POST',mixed,admin)).status,201);
 const login=await siteRequest('auth/login','POST',{username:'100',password:'test-staff-password'});assert.equal(login.status,200);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const state=await(await siteRequest('state','GET',undefined,cookie)).json();assert.equal(state.data.employees.length,1);assert.equal(state.data.employees[0].id,'employee-1');assert.equal(state.data.goals.length,0);
 const imports=await(await siteRequest('imports?employeeId=employee-2','GET',undefined,cookie)).json();
 assert.equal(imports.length,1);assert.equal(imports[0].totalSale,100);assert.equal(imports[0].rowCount,1);assert.equal(imports[0].records[0].seller,'Ana');assert.equal(JSON.stringify(imports).includes('Beatriz'),false);
 const day=await(await siteRequest('daily-sales?date=2026-10-22','GET',undefined,cookie)).json();
 assert.equal(day.totalSale,100);assert.equal(day.records.length,1);assert.equal(JSON.stringify(day).includes('Beatriz'),false);
 for(const [route,method] of [['employees','PUT'],['goals','PUT'],['imports','POST'],['imports/scope1','DELETE'],['users','PUT'],['validate-migration','POST']]) assert.equal((await siteRequest(route,method,{},cookie)).status,403);
 assert.equal((await siteRequest('audit','GET',undefined,cookie)).status,404);
 addPerson(person('employee-1','Ana','100','inativo'));
 assert.equal((await siteRequest('state','GET',undefined,cookie)).status,401);
 assert.equal((await siteRequest('auth/login','POST',{username:'100',password:'test-staff-password'})).status,401);
});
test('tentativas de login limitadas no servidor',async()=>{
 for(let i=0;i<10;i++)assert.equal((await siteRequest('auth/login','POST',{username:'absent',password:'wrong'},'','198.51.100.99')).status,401);
 const blocked=await siteRequest('auth/login','POST',{username:'absent',password:'wrong'},'','198.51.100.99');assert.equal(blocked.status,429);assert.equal(blocked.headers.get('retry-after'),'900');
});

test('exclusão de funcionário: permissões, concorrência, remoção no banco e revogação de sessões',async()=>{
 addPerson(person('delete-me','Teste Exclusão','9030'));
 addPerson(person('keep-me','Teste Preservado','9040'));
 const login=await siteRequest('auth/login','POST',{username:'9030',password:'test-staff-password'},'','198.51.100.31');
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const version=db.prepare("SELECT version FROM revisions WHERE store_id='visao-308' AND resource='employees'").get()?.version||0;
 const countImports=db.prepare('SELECT count(*) AS n FROM imports').get().n;
 assert.equal((await siteRequest('employees/delete-me','DELETE',{version},cookie)).status,403);
 assert.equal((await request('employees/delete-me','DELETE',{version},await token('manager@example.com'))).status,403);
 assert.equal((await request('employees/delete-me','DELETE',{version},admin,'https://evil.example')).status,403);
 assert.equal((await request('employees/delete-me','DELETE',{version:version+3},admin)).status,409);
 assert.equal(db.prepare("SELECT count(*) AS n FROM documents WHERE resource='employees' AND id='delete-me'").get().n,1);
 assert.equal((await siteRequest('state','GET',undefined,cookie)).status,200);
 const result=await request('employees/delete-me','DELETE',{version},admin);
 assert.equal(result.status,200);assert.equal((await result.json()).version,version+1);
 assert.equal(db.prepare("SELECT count(*) AS n FROM documents WHERE resource='employees' AND id='delete-me'").get().n,0);
 assert.equal(db.prepare("SELECT count(*) AS n FROM site_sessions WHERE identity='delete-me'").get().n,0);
 assert.equal(db.prepare("SELECT count(*) AS n FROM documents WHERE resource='employees' AND id='keep-me'").get().n,1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM imports').get().n,countImports);
 assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE action='delete' AND resource='employees/delete-me'").get().n,1);
 assert.equal((await siteRequest('state','GET',undefined,cookie)).status,401);
 assert.equal((await siteRequest('auth/login','POST',{username:'9030',password:'test-staff-password'},'','198.51.100.31')).status,401);
 assert.equal((await request('employees/delete-me','DELETE',{version:version+1},admin)).status,404);
});

test('vendas do mês e gráficos usam somente vendedores válidos dos dias importados',()=>{
 const employees=[person('seller-a','Ana','510'),{...person('seller-b','Bia','520'),role:'Perfumista'}, {...person('seller-c','Caio','530'),role:'Caixa'},person('inactive','Davi','540','inativo')];
 const rows=[['Ana',50000],['Bia',20020.55],['Caio',7055.58],['TOTAL',77076.13],['Canal externo',20726.57],['Davi',500],['Ana',0],['Bia',-100]].map(([seller,sale],index)=>({...record.records[0],sourceRow:index+2,seller,sale}));
 const daily={...record,id:'day21',reference:'2026-10-21',records:rows};
 const old={...daily,id:'old21',importedAt:'2026-10-21T08:00:00.000Z',records:[{...rows[0],sale:1}]};
 const chosen=salesDashboard.monthImports([old,daily],'2026-10');
 assert.equal(chosen.length,1);assert.equal(chosen[0].id,'day21');
 const entries=salesDashboard.validSalesEntries(chosen,employees);
 assert.equal(entries.length,3);
 assert.ok(Math.abs(salesDashboard.sumSales(entries)-77076.13)<.001);
 const sectors=salesDashboard.SALES_SECTORS.map(sector=>salesDashboard.sumSales(salesDashboard.applySalesFilter(entries,{sector,employeeId:''})));
 assert.ok(Math.abs(sectors.reduce((a,b)=>a+b,0)-77076.13)<.001);
 assert.equal(sectors[2],7055.58);
 assert.equal(salesDashboard.sumSales(salesDashboard.applySalesFilter(entries,{sector:'Todos',employeeId:'seller-a'})),50000);
 const monthly={...daily,id:'month',periodKind:'month',reference:'2026-10'};
 assert.equal(salesDashboard.monthImports([daily,monthly],'2026-10')[0].id,'month');
});

test('campanhas persistem com revisão e funcionário só consulta publicadas vigentes',async()=>{
 const data=[campaign,{...campaign,id:'draft',status:'draft'},{...campaign,id:'closed',status:'closed'},{...campaign,id:'future',startsAt:'2099-01-01'},{...campaign,id:'perfume',sector:'Perfumaria'},{...campaign,id:'cashier',sector:'Caixa'},{...campaign,id:'all',sector:'Todos'}];
 assert.equal((await request('campaigns','PUT',{version:0,data},admin)).status,200);
 assert.equal((await request('campaigns','PUT',{version:0,data:[]},admin)).status,409);
 const state=await(await request('state','GET',undefined,admin)).json();assert.equal(state.data.campaigns.length,7);assert.equal(state.versions.campaigns,1);
 assert.equal((await request('campaigns','PUT',{version:1,data:[]},await token('viewer@example.com'))).status,403);
 addPerson(person('campaign-employee','Teste Ranking','9088'));
 const login=await siteRequest('auth/login','POST',{username:'9088',password:'test-staff-password'},'','198.51.100.88');
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const staff=await(await siteRequest('state','GET',undefined,cookie)).json();
 assert.equal(staff.data.campaigns.length,2);assert.ok(staff.data.campaigns.every(c=>c.sector==='Balcão'||c.sector==='Todos'));assert.equal(staff.versions.campaigns,1);assert.equal(staff.data.campaigns[0].powerBiUrl,'');assert.equal(staff.data.campaigns[0].ranking.rows[0].seller,'Pessoa externa');
 for(const [sector,role,registration] of [['Perfumaria','Perfumista','9091'],['Caixa','Caixa','9092'],['Outro','Outro','9093']]){
  addPerson({...person('scope-'+registration,'Teste Setor',registration),sector,role});
  const scopedLogin=await siteRequest('auth/login','POST',{username:registration,password:'test-staff-password'},'','198.51.100.90');
  const scopedCookie=scopedLogin.headers.get('set-cookie').split(';')[0];
  const scoped=await(await siteRequest('state','GET',undefined,scopedCookie)).json();
  assert.equal(scoped.data.campaigns.length,sector==='Outro'?1:2);assert.ok(scoped.data.campaigns.every(c=>c.sector===sector||c.sector==='Todos'));
 }
 assert.equal((await siteRequest('campaigns','PUT',{version:1,data:[]},cookie)).status,403);
 const backup={schemaVersion:1,employees:[],goals:[],templates:[],imports:[],campaigns:data};
 assert.equal(migration.backupSchema.parse(backup).campaigns.length,7);
 const old={...backup};delete old.campaigns;assert.equal(migration.backupSchema.parse(old).campaigns.length,0);
 assert.equal(migration.mergeMigration(backup,{...backup,campaigns:[]}).campaigns.length,7);
 assert.equal((await request('validate-migration','POST',backup,admin)).status,200);
});

test('metas diárias: administrador grava e colaborador consulta somente as próprias metas',async()=>{
 addPerson(person('daily-a','Pessoa Meta A','9170'));addPerson(person('daily-b','Pessoa Meta B','9171'));
 const goal={date:'2026-10-22',employeeId:'daily-a',target:1500.50,updatedAt:'2026-10-22T12:00:00.000Z'};
 const data=[goal,{...goal,date:'2026-10-23',target:2000},{...goal,employeeId:'daily-b',target:990}];
 assert.equal((await request('dailyGoals','PUT',{version:0,data},admin)).status,200);
 assert.equal((await request('dailyGoals','PUT',{version:0,data:[]},admin)).status,409);
 assert.equal((await request('dailyGoals','PUT',{version:1,data:[{...goal,target:-10}]},admin)).status,400);
 assert.equal((await request('dailyGoals','PUT',{version:1,data:[{...goal,date:'2026-02-30'}]},admin)).status,400);
 assert.equal((await request('dailyGoals','PUT',{version:1,data:[goal,goal]},admin)).status,400);
 assert.equal((await request('dailyGoals','PUT',{version:1,data},await token('manager@example.com'))).status,403);
 assert.equal((await request('dailyGoals','PUT',{version:1,data},await token('viewer@example.com'))).status,403);
 const login=await siteRequest('auth/login','POST',{username:'9170',password:'test-staff-password'},'','198.51.100.170');
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const state=await(await siteRequest('state','GET',undefined,cookie)).json();
 assert.equal(state.data.dailyGoals.length,2);assert.ok(state.data.dailyGoals.every(g=>g.employeeId==='daily-a'));assert.equal(state.versions.dailyGoals,1);
 assert.equal((await siteRequest('dailyGoals','PUT',{version:1,data:[]},cookie)).status,403);
 const all=await(await request('state','GET',undefined,admin)).json();assert.equal(all.data.dailyGoals.length,3);
 const oldBackup={schemaVersion:1,employees:[],goals:[],templates:[],imports:[]};
 assert.equal(migration.backupSchema.parse(oldBackup).dailyGoals.length,0);
 const backup=migration.backupSchema.parse({...oldBackup,dailyGoals:data});assert.equal(migration.mergeMigration(backup,migration.backupSchema.parse(oldBackup)).dailyGoals.length,3);
 assert.equal((await request('validate-migration','POST',backup,admin)).status,200);
});

test('meta diária usa apenas a importação mais recente da data, sem substituir ausência por zero',()=>{
 const older={...record,importedAt:'2026-10-22T08:00:00.000Z',records:[{...record.records[0],sale:500}]};
 const newer={...record,importedAt:'2026-10-22T10:00:00.000Z',records:[{...record.records[0],sale:700}]};
 assert.equal(dailyGoalsModel.dailyActual([older,newer],'2026-10-22'),700);
 assert.equal(dailyGoalsModel.dailyActual([newer],'2026-10-23'),null);
 assert.equal(dailyGoalsModel.dailyActual([{...newer,periodKind:'month',reference:'2026-10'}],'2026-10-22'),null);
 assert.equal(dailyGoalsModel.dailyActual([{...newer,records:[{...record.records[0],sale:0}]}],'2026-10-22'),0);
});

test('meta automática divide a meta do setor pelos dias e colaboradores ativos',()=>{
 const employees=Array.from({length:10},(_,index)=>person('auto-'+index,'Pessoa '+index,String(index)));
 employees.push(person('inactive','Inativo','999','inativo'),{...person('perf','Perfumista','998'),sector:'Perfumaria',role:'Perfumista'});
 const goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:300000,days:30}];
 const base=dailyGoalsModel.sectorDailyBase(goals,employees,'2026-10','Balcão');
 assert.equal(base.activeEmployees,10);assert.equal(base.days,30);assert.equal(base.monthlyTarget,30000);assert.equal(base.target,1000);
 assert.equal(dailyGoalsModel.calendarDays('2026-02'),28);assert.equal(dailyGoalsModel.calendarDays('2028-02'),29);
 assert.equal(dailyGoalsModel.goalDays([{...goals[0],days:undefined}],'2026-10'),31);
 assert.equal(dailyGoalsModel.sectorDailyBase(goals,[],'2026-10','Balcão').target,null);
 const changed=dailyGoalsModel.withGoalDays(goals,'2026-10',25);assert.equal(changed[0].target,300000);assert.equal(changed[0].days,25);assert.equal(goals[0].days,30);
 assert.equal(dailyGoalsModel.sectorDailyBase(changed,employees,'2026-10','Balcão').target,1200);
 assert.throws(()=>dailyGoalsModel.withGoalDays(goals,'2026-10',0));
 const scope=dailyGoalsModel.employeeDailyGoalBases(goals,employees,employees[0]);assert.equal(scope.length,1);assert.equal(scope[0].sector,'Balcão');assert.equal('employees' in scope[0],false);
});

test('intervalos: datas completas, ordem e mês, preservando registros antigos',()=>{
 const period={periodKind:'range',reference:'2026-10-05',endDate:'2026-10-15'};
 assert.equal(biModel.settingsErrors(period).length,0);
 for(const invalid of [{...period,endDate:undefined},{...period,endDate:'2026-10-04'},{...period,endDate:'2026-11-01'},{...period,reference:'2026-02-30'}])assert.ok(biModel.settingsErrors(invalid).length);
 assert.equal(biModel.settingsErrors({periodKind:'month',reference:'2026-10'}).length,0);
 assert.equal(biModel.importPeriodLabel(period),'05/10/2026 a 15/10/2026');
 assert.equal(biModel.importBounds({periodKind:'month',reference:'2024-02'}).join(','),'2024-02-01,2024-02-29');
});

test('intervalos na API: persistência, deduplicação por início e fim e rejeição de datas inválidas',async()=>{
 const period={...record,id:'range-1',periodKind:'range',reference:'2026-10-01',endDate:'2026-10-10'};
 assert.equal((await request('imports','POST',period,admin)).status,201);
 assert.equal((await(await request('imports','POST',{...period,id:'range-duplicate'},admin)).json()).duplicate,true);
 assert.equal((await request('imports','POST',{...period,id:'range-2',endDate:'2026-10-15'},admin)).status,201);
 for(const endDate of [undefined,'2026-09-30','2026-11-02','2026-10-99'])assert.equal((await request('imports','POST',{...period,id:'bad-range',endDate},admin)).status,400);
 const saved=await(await request('imports','GET',undefined,admin)).json();
 assert.equal(saved.find(i=>i.id==='range-1').endDate,'2026-10-10');
 assert.equal(saved.find(i=>i.id==='range-2').endDate,'2026-10-15');
 await request('imports/range-1','DELETE',undefined,admin);await request('imports/range-2','DELETE',undefined,admin);
});

test('soma mensal: intervalos substituem dias cobertos sem duplicar períodos sobrepostos',()=>{
 const range=(id,start,end,time)=>({...record,id,periodKind:'range',reference:'2026-10-'+start,endDate:'2026-10-'+end,importedAt:`2026-10-22T12:00:0${time}.000Z`});
 const day=(id,date)=>({...record,id,reference:'2026-10-'+date});
 const a=range('a','01','10',1),b=range('b','11','15',2),c=range('c','05','15',3);
 const d1=day('d1','01'),d10=day('d10','10'),d16=day('d16','16');
 const ids=items=>salesDashboard.monthImports(items,'2026-10').map(i=>i.id).join(',');
 assert.equal(ids([a,b,d1,d10,d16]),'a,b,d16');
 assert.equal(ids([a,b,c,d1,d10,d16]),'d1,c,d16');
 assert.equal(ids([a,{...a,id:'new',importedAt:'2026-10-23T12:00:00.000Z'},d16]),'new,d16');
 assert.equal(ids([a,b,{...record,id:'monthly',periodKind:'month',reference:'2026-10'}]),'monthly');
 assert.equal(salesDashboard.latestDailyImports([a,b,d1,d16],'2026-10').length,2);
 assert.equal(salesDashboard.monthKeys([a,b]).join(','),'2026-10');
});

test('vendedor pode ser identificado pela matrícula com correspondência única',()=>{
 const person={id:'registration-test',name:'Pessoa Teste',registration:'12345',biIdentifier:'',status:'ativo',role:'Caixa'};
 assert.equal(biModel.findEmployeeForSeller('12345',[person]).id,person.id);
 assert.equal(biModel.findEmployeeForSeller('12345',[person,{...person,id:'other'}]),null);
});

test('painel da integração: somente administrador pausa, revisões e auditoria preservadas',async()=>{
 const manager=await token('manager-bridge@example.com'),viewer=await token('viewer-bridge@example.com');
 for(const [email,role] of [['manager-bridge@example.com','manager'],['viewer-bridge@example.com','viewer']])db.prepare("INSERT INTO documents VALUES(?,?,?,?)").run('visao-308','users',email,JSON.stringify({email,role,active:true}));
 assert.equal((await request('integrations/powerbi')).status,401);
 for(const auth of [manager,viewer])for(const method of ['GET','POST'])assert.equal((await request('integrations/powerbi',method,method==='POST'?{paused:true,version:0}:undefined,auth)).status,403);
 const initial=await (await request('integrations/powerbi','GET',undefined,admin)).json();assert.equal(initial.paused,false);assert.equal(initial.version,0);
 const paused=await request('integrations/powerbi','POST',{paused:true,version:0},admin);assert.equal(paused.status,200);assert.equal((await paused.json()).paused,true);
 assert.equal((await request('integrations/powerbi','POST',{paused:false,version:0},admin)).status,409);
 assert.equal((await request('integrations/powerbi','POST',{paused:false,version:1},admin,'https://other.example')).status,403);
 assert.equal((await request('integrations/powerbi','POST',{paused:false,version:1},admin)).status,200);
 assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE resource='integrations/powerbi'").get().n,2);
});

test('status distingue pausa, falha de login, validação e coleta sem confirmação',()=>{
 const monitor=load('lib/bi/bridge-status.ts'),now=Date.now();
 const run={run_id:'1',attempt:1,status:'failed',code:'authentication_required',started_at:new Date(now-1000).toISOString()};
 const state={enabled:true,paused:false,runs:[run]};assert.equal(monitor.bridgeStatus(state,now).needsLogin,true);
 assert.equal(monitor.bridgeStatus({...state,paused:true},now).label,'Pausada');
 assert.equal(monitor.bridgeStatus({...state,runs:[{...run,status:'validated',code:null}]},now).needsLogin,false);
 assert.equal(monitor.bridgeStatus({...state,runs:[{...run,status:'running',started_at:new Date(now-7*60000).toISOString()}]},now).label,'Sem confirmação');
 assert.equal(monitor.bridgeRunLabel({...run,status:'validated'}),'Validação concluída');
});

test('metas: indicadores parciais preservam dados disponíveis e ticket usa vendas e clientes dos mesmos registros',()=>{
 const goals=load('lib/goals/model.ts');
 const entries=[{sale:100,row:{clients:2,genSim:10,mp:0}},{sale:900,row:{clients:null,genSim:null,mp:null}},{sale:300,row:{clients:3,genSim:0,mp:20}}];
 assert.equal(goals.goalActual(entries,'clients'),5);
 assert.equal(goals.goalActual(entries,'genSim'),10);
 assert.equal(goals.goalActual(entries,'ticket'),80);
 assert.equal(goals.goalMeasurement(entries,'ticket').missing,1);
 assert.equal(goals.goalMeasurement(entries,'genSim').missing,1);
 assert.equal(goals.goalActual([{sale:0,row:{clients:0}}],'clients'),0);
 assert.equal(goals.goalActual([{sale:0,row:{clients:0}}],'ticket'),null);
 assert.equal(goals.goalActual([{sale:100,row:{clients:null}}],'ticket'),null);
 assert.equal(goals.goalActual([{sale:100,row:{genSim:null}}],'genSim'),null);
 assert.equal(goals.goalActual([{sale:100,row:{clients:2}},{sale:200,row:{clients:8}}],'ticket'),30);
});
test('metas diárias por setor dividem totais mensais por dias sem dividir médias, percentuais ou por colaboradores',()=>{
 const daily=load('lib/goals/daily.ts');
 const goals=['sale','mp','genSim','clients','ticket','clientPremium'].map((metric,index)=>({month:'2026-11',sector:'Balcão',metric,target:[300000,3000,6000,300,75,80][index],days:30}));
 const result=daily.dailySectorGoals(goals,'2026-11','Balcão');
 assert.equal(result.map(g=>g.target).join(','),'10000,100,200,10,75,80');
 assert.equal(goals[0].target,300000);
 assert.equal(daily.dailySectorGoals(goals,'2026-11','Caixa').length,0);
 assert.equal(daily.dailySectorGoals([{month:'2026-02',sector:'Caixa',metric:'sale',target:2800}],'2026-02','Caixa')[0].target,100);
 assert.equal(daily.dailySectorGoals([{...goals[0],days:20}],'2026-11','Balcão')[0].target,15000);
});
test('metas: MP mostra a soma disponível sem confundir ausência com zero',()=>{
 const goals=load('lib/goals/model.ts');
 const entries=[100,null,50,0,-5].map(mp=>({sale:100,row:{mp,clients:null}}));
 assert.equal(goals.goalActual(entries,'mp'),145);
 assert.equal(goals.goalActual([{sale:1,row:{mp:0}}],'mp'),0);
 assert.equal(goals.goalActual([{sale:1,row:{mp:null}}],'mp'),null);
 assert.equal(goals.goalActual([],'mp'),null);
 assert.equal(goals.goalActual(entries,'clients'),null);
 assert.equal(goals.goalActual(entries,'sale'),500);
 assert.equal(entries[1].row.mp,null);
});

test('ordem de metas por setor é independente da ordem salva, premium é sempre o último',()=>{
 const goals=load('lib/goals/model.ts');
 const all=['clients','genSim','mp','sale','ticket','clientPremium'].map(metric=>({month:'2026-10',sector:'Balcão',metric,target:70}));
 const expected={Balcão:'sale,mp,ticket,genSim,clients,clientPremium',Perfumaria:'sale,mp,ticket,clients,clientPremium',Caixa:'sale,mp,ticket,clients,clientPremium'};
 for(const [sector,keys] of Object.entries(expected))assert.equal(goals.orderedSectorGoals(all.map(g=>({...g,sector})),'2026-10',sector).map(g=>g.metric).join(','),keys);
 assert.equal(all[0].metric,'clients');assert.equal(goals.validGoal(all.at(-1)),true);
 assert.equal(goals.validGoal({...all.at(-1),target:101}),false);
 assert.equal(goals.goalActual([{row:{clientPremium:50}},{row:{clientPremium:90}}],'clientPremium'),null);
});

test('faixas de entrega respeitam limites de 25, 50 e 90 e não coloram dados ausentes',()=>{
 const p=load('lib/goals/performance.ts');
 for(const [value,band] of [[-1,'red'],[0,'red'],[24.9,'red'],[25,'orange'],[49.9,'orange'],[50,'yellow'],[89.9,'yellow'],[90,'green'],[100,'green'],[150,'green'],[null,'unknown']])assert.equal(p.deliveryBand(value),band);
 assert.equal(p.delivery(0,100).band,'red');assert.equal(p.delivery(null,100).band,'unknown');
 assert.equal(p.delivery(100,null).percent,null);assert.equal(p.delivery(100,0).band,'unknown');
});

test('metas individuais: divisão por dias e ativos, percentuais diretos e ajuste individual',()=>{
 const p=load('lib/goals/performance.ts'),employees=[person('a','Ana','01'),person('b','Bia','02'),person('c','Caio','03','inativo')];
 const goals=Object.entries({sale:1500000,mp:600,genSim:1200,clients:180,ticket:110,clientPremium:70}).map(([metric,target])=>({month:'2026-10',sector:'Balcão',metric,target,days:30}));
 const target=metric=>p.individualTarget(goals,employees,employees[0],'2026-10-25',metric);
 assert.equal(target('sale'),25000);assert.equal(target('mp'),10);assert.equal(target('genSim'),20);assert.equal(target('clients'),3);
 assert.equal(target('ticket'),110);assert.equal(target('clientPremium'),70);
 const overrides=[{employeeId:'a',date:'2026-10-25',target:9000}];
 assert.equal(p.individualTarget(goals,employees,employees[0],'2026-10-25','sale',overrides),9000);
 assert.equal(p.individualTarget(goals,employees,employees[0],'2026-10-24','sale',overrides),25000);
});

test('tabela diária usa última coleta exata, mantém ausência e não soma snapshots',()=>{
 const p=load('lib/goals/performance.ts'),employees=[person('a','Ana','01'),person('b','Bia','02'),person('c','Caio','03','inativo')];
 const base={...record,reference:'2026-10-25',records:[{...record.records[0],sale:200,mp:0,clientPremium:70}]};
 const old={...base,id:'old',importedAt:'2026-10-25T10:00:00Z',records:[{...base.records[0],sale:100}]},latest={...base,id:'latest',importedAt:'2026-10-25T11:00:00Z'};
 const goals=[{month:'2026-10',sector:'Balcão',metric:'clientPremium',target:70}];
 const result=p.dailyPerformance([latest,old],goals,employees,'2026-10-25');assert.equal(result.rows.length,2);
 assert.equal(result.rows[0].cells.sale.actual,200);assert.equal(result.rows[0].cells.mp.actual,0);assert.equal(result.rows[0].cells.clientPremium.percent,100);
 assert.equal(result.rows[1].matched,false);assert.equal(result.rows[1].cells.sale.actual,null);
 assert.equal(p.dailyPerformance([latest],goals,employees,'2026-10-26').record,null);
 const duplicate={...latest,records:[...latest.records,{...latest.records[0],seller:'01',sourceRow:5}]};
 const ambiguous=p.dailyPerformance([duplicate],goals,employees,'2026-10-25').rows.find(r=>r.employee.id==='a');assert.equal(ambiguous.ambiguous,true);assert.equal(ambiguous.cells.sale.actual,null);
});

test('integração compara 10 metas diárias com as últimas 10 coletas sem duplicar parciais',()=>{
 const {integrationPerformance}=load('lib/integration/performance.ts');
 const employee=person('a','Ana','01');
 const goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:150000,days:30}];
 const imports=Array.from({length:10},(_,index)=>({...record,id:`new-${index}`,reference:`2026-10-${String(index+1).padStart(2,'0')}`,importedAt:`2026-10-${String(index+1).padStart(2,'0')}T18:00:00Z`,records:[{...record.records[0],sale:5500}]}));
 const older={...imports[0],id:'older',importedAt:'2026-10-01T10:00:00Z',records:[{...record.records[0],sale:1000}]};
 const result=integrationPerformance([...imports,older],[employee],goals,[],'2026-10',10);
 assert.equal(result.availableDays,10);assert.equal(result.rows[0].total.target,50000);assert.equal(result.rows[0].total.actual,55000);assert.ok(Math.abs(result.rows[0].total.percent-110)<0.00001);
 assert.equal(result.rows[0].day.actual,5500);assert.equal(result.rows[0].day.target,5000);
 assert.equal(integrationPerformance([...imports,older],[employee],goals,[],'2026-10',9).rows[0].total.actual,49500);
});

test('consulta diária autenticada seleciona somente o snapshot mais recente e valida a data',async()=>{
 const insert=(id,time,sale)=>{const value={...record,id,reference:'2026-12-03',importedAt:time,totalSale:sale};const {records,...metadata}=value;db.prepare('INSERT INTO imports VALUES(?,?,?,?)').run('visao-308',id,id,JSON.stringify(metadata));db.prepare('INSERT INTO sales_rows VALUES(?,?,?,?)').run('visao-308',id,0,JSON.stringify({...records[0],sale}));};
 insert('daily-read-old','2026-12-03T10:00:00Z',100);insert('daily-read-new','2026-12-03T11:00:00Z',200);
 assert.equal((await request('daily-sales?date=2026-12-03')).status,401);
 const response=await request('daily-sales?date=2026-12-03','GET',undefined,admin);assert.equal(response.status,200);
 const value=await response.json();assert.equal(value.id,'daily-read-new');assert.equal(value.totalSale,200);assert.equal(value.records.length,1);
 assert.equal(await(await request('daily-sales?date=2026-12-04','GET',undefined,admin)).json(),null);
 assert.equal((await request('daily-sales?date=2026-02-30','GET',undefined,admin)).status,400);
});

test('histórico limita o período e preserva viradas de mês e ano sem depender de fuso',()=>{
 const h=load('lib/goals/history.ts');
 assert.equal(h.historyDates('2026-12-31','2027-01-02').join(','),'2026-12-31,2027-01-01,2027-01-02');
 assert.equal(h.historyDates('2028-02-28','2028-03-01').length,3);
 for(const range of [['2026-02-30','2026-03-01'],['2026-10-25','2026-10-24'],['2026-01-01','2026-04-01']])assert.throws(()=>h.historyDates(...range));
 assert.equal(h.historyDates('2026-01-01','2026-03-03').length,62);
});

test('histórico conta atingimento a 100%, usa só a última coleta e separa ausência de desempenho baixo',()=>{
 const h=load('lib/goals/history.ts'),employees=[person('a','Ana','01')];
 const daily=(id,date,time,sale)=>({...record,id,reference:date,importedAt:time,records:[{...record.records[0],sale}]});
 const imports=[daily('old','2026-10-23','2026-10-23T09:00:00Z',900),daily('new','2026-10-23','2026-10-23T10:00:00Z',90),daily('next','2026-10-24','2026-10-24T10:00:00Z',100)];
 const overrides=['2026-10-23','2026-10-24','2026-10-25'].map(date=>({employeeId:'a',date,target:100}));
 const s=load('lib/goals/snapshot.ts'),snapshots=overrides.map(goal=>s.createGoalSnapshot(goal.date,[],employees,overrides,'test',goal.date+'T10:00:00Z'));
 const result=h.performanceHistory(imports,[],employees,'2026-10-23','2026-10-25','sale',overrides,snapshots),row=result.rows[0];
 assert.equal(result.importedDays,2);assert.equal(row.achieved,1);assert.equal(row.below,1);assert.equal(row.missing,1);
 assert.equal(row.cells[0].actual,90);assert.equal(row.cells[0].band,'green');assert.equal(row.cells[2].actual,null);
});

test('histórico aplica a meta de cada mês e não soma percentuais entre datas',()=>{
 const h=load('lib/goals/history.ts'),employees=[person('a','Ana','01')];
 const imports=['2026-10-31','2026-11-01'].map((date,index)=>({...record,id:`history-${index}`,reference:date,importedAt:`${date}T10:00:00Z`,records:[{...record.records[0],clientPremium:70}]}));
 const goals=[{month:'2026-10',sector:'Balcão',metric:'clientPremium',target:70},{month:'2026-11',sector:'Balcão',metric:'clientPremium',target:80}];
 const s=load('lib/goals/snapshot.ts'),snapshots=imports.map(record=>s.createGoalSnapshot(record.reference,goals,employees,[],record.id,record.importedAt));
 const row=h.performanceHistory(imports,goals,employees,'2026-10-31','2026-11-01','clientPremium',[],snapshots).rows[0];
 assert.equal(row.cells[0].percent,100);assert.equal(row.cells[1].percent,87.5);assert.equal(row.cells[1].actual,70);
 assert.equal(row.achieved,1);assert.equal(row.below,1);
 const missing=h.performanceHistory(imports,[],employees,'2026-10-31','2026-11-01','clientPremium').rows[0];
 assert.equal(missing.achieved,0);assert.equal(missing.below,0);assert.equal(missing.missing,2);
});

test('fotografia preserva meta, identificador e setor após transferência, inativação e exclusão da equipe atual',()=>{
 const s=load('lib/goals/snapshot.ts'),h=load('lib/goals/history.ts'),p=load('lib/goals/performance.ts');
 const employees=[person('a','Ana','01')],goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:3000,days:30}];
 const snapshot=s.createGoalSnapshot('2026-10-23',goals,employees,[],'first','2026-10-23T10:00:00Z');
 employees[0].name='Nome Novo';employees[0].biIdentifier='Outro identificador';employees[0].status='inativo';employees[0].sector='Caixa';goals[0].target=9000;
 const source={...record,reference:'2026-10-23',records:[{...record.records[0],sale:90}]};
 const row=h.performanceHistory([source],goals,[],'2026-10-23','2026-10-23','sale',[],[snapshot]).rows[0];
 assert.equal(row.employee.name,'Ana');assert.equal(row.cells[0].sector,'Balcão');assert.equal(row.cells[0].target,100);assert.equal(row.cells[0].percent,90);
 assert.equal(p.dailyPerformance([source],goals,employees,'2026-10-23',[],snapshot).rows[0].cells.sale.target,100);
 assert.equal(h.performanceHistory([source],goals,[],'2026-10-23','2026-10-23','sale').rows.length,0);
 const legacy=h.performanceHistory([source],goals,[person('a','Ana','01')],'2026-10-23','2026-10-23','sale').rows[0].cells[0];
 assert.equal(legacy.actual,90);assert.equal(legacy.target,null);assert.equal(legacy.percent,null);assert.equal(legacy.historical,false);
});

test('primeira edição mensal preserva a base diária legada e a base diária pode ser editada à parte',async()=>{
 const store='daily-baseline-test';
 const goal={month:'2026-11',sector:'Perfumaria',metric:'mp',target:39000,days:26};
 db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run(store,'goals','2026-11:Perfumaria:mp',JSON.stringify(goal));
 const call=(path,method,body)=>handler({env:{...env,STORE_ID:store},params:{path:[path]},request:new Request('https://app.example.com/api/'+path,{method,headers:{'Content-Type':'application/json',Origin:'https://app.example.com','Cf-Access-Jwt-Assertion':admin},...body?{body:JSON.stringify(body)}:{}})});
 const monthly={...goal,target:52000};
 assert.equal((await call('goals','PUT',{version:0,data:[monthly]})).status,200);
 const initial=(await(await call('state','GET')).json()).data;
 assert.deepEqual(initial.goals,[monthly]);
 assert.deepEqual(initial.dailySectorGoals,[goal]);
 assert.equal((await call('dailySectorGoals','PUT',{version:0,data:[]})).status,200);
 const updated=(await(await call('state','GET')).json()).data;
 assert.deepEqual(updated.goals,[monthly]);
 assert.deepEqual(updated.dailySectorGoals,[]);
});

test('importação manual registra metas atomicamente uma vez; correção exige administrador, versão e data atual',async()=>{
 const today=salesDashboard.businessDate(),snapshotModel=load('lib/goals/snapshot.ts');
 const employee=person('snapshot-person','Ana Registro','9901');
 db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('visao-308','employees',employee.id,JSON.stringify(employee));
 const goal={month:today.slice(0,7),sector:'Balcão',metric:'clientPremium',target:70};
 const dailyVersion=(db.prepare("SELECT version FROM revisions WHERE store_id=? AND resource='dailySectorGoals'").get('visao-308')?.version??0);
 assert.equal((await request('dailySectorGoals','PUT',{version:dailyVersion,data:[goal]},admin)).status,200);
 const monthlyVersion=(db.prepare("SELECT version FROM revisions WHERE store_id=? AND resource='goals'").get('visao-308')?.version??0);
 assert.equal((await request('goals','PUT',{version:monthlyVersion,data:[{...goal,target:80}]},admin)).status,200);
 const first={...record,id:'manual-snapshot-first',reference:today,importedAt:new Date().toISOString(),records:[{...record.records[0],seller:employee.name,clientPremium:75}]};
 assert.equal((await request('imports','POST',first,admin)).status,201);
 const query=`goal-snapshots?start=${today}&end=${today}`;
 assert.equal((await request(query)).status,401);
 let snapshots=await(await request(query,'GET',undefined,admin)).json();assert.equal(snapshots.length,1);
 assert.equal(snapshots[0].rows.find(row=>row.employee.id===employee.id).targets.clientPremium,70);
 assert.equal((await request('dailySectorGoals','PUT',{version:dailyVersion+1,data:[{...goal,target:85}]},admin)).status,200);
 const next={...first,id:'manual-snapshot-next',totalSale:101,records:[{...first.records[0],sale:101}]};
 assert.equal((await request('imports','POST',next,admin)).status,201);
 snapshots=await(await request(query,'GET',undefined,admin)).json();assert.equal(snapshots[0].version,1);assert.equal(snapshots[0].rows.find(row=>row.employee.id===employee.id).targets.clientPremium,70);
 const body={date:today,version:1,employeeId:employee.id,metric:'clientPremium',target:75};
 assert.equal((await request('goal-snapshots','PUT',body,await token('viewer@example.com'))).status,403);
 assert.equal((await request('goal-snapshots','PUT',{...body,date:'2000-01-01'},admin)).status,400);
 assert.equal((await request('goal-snapshots','PUT',{...body,target:101},admin)).status,400);
 assert.equal((await request('goal-snapshots','PUT',{...body,reason:'x'.repeat(501)},admin)).status,400);
 assert.equal((await request('goal-snapshots','PUT',body,admin)).status,200);
 assert.equal((await request('goal-snapshots','PUT',{...body,target:76},admin)).status,409);
 const corrected=JSON.parse(db.prepare('SELECT data FROM goal_snapshots WHERE date=?').get(today).data);
 assert.equal(corrected.version,2);assert.equal(corrected.rows.find(row=>row.employee.id===employee.id).targets.clientPremium,75);
 const audit=db.prepare('SELECT reason,data FROM goal_snapshot_changes WHERE date=?').get(today);assert.equal(audit.reason,'');assert.equal(JSON.parse(audit.data).before,70);assert.equal(JSON.parse(audit.data).after,75);
 assert.throws(()=>db.prepare('UPDATE goal_snapshots SET version=2 WHERE date=?').run(today),/revision_conflict/);
 db.exec("CREATE TRIGGER synthetic_audit_failure BEFORE INSERT ON goal_snapshot_changes BEGIN SELECT RAISE(ABORT,'synthetic_audit_failure'); END");
 assert.equal((await request('goal-snapshots','PUT',{...body,version:2,target:76},admin)).status,500);
 assert.equal(JSON.parse(db.prepare('SELECT data FROM goal_snapshots WHERE date=?').get(today).data).rows.find(row=>row.employee.id===employee.id).targets.clientPremium,75);
 assert.equal(db.prepare('SELECT count(*) AS n FROM goal_snapshot_changes WHERE date=?').get(today).n,1);
 db.exec('DROP TRIGGER synthetic_audit_failure');
 // Snapshot remains even if the associated import is removed; no cascading delete.
 db.prepare('DELETE FROM imports WHERE id=?').run(first.id);assert.equal(db.prepare('SELECT count(*) AS n FROM goal_snapshots WHERE date=?').get(today).n,1);
});

test('consulta de metas registradas respeita loja, intervalo e escopo do colaborador',async()=>{
 const h=load('lib/cloud/goal-snapshots.ts'),today=salesDashboard.businessDate(),employeeId='snapshot-person';
 const get=new Request(`https://app.example.com/api/goal-snapshots?start=${today}&end=${today}`);
 const response=await h.handleGoalSnapshots(get,env,'employee',employeeId,employeeId,async()=>null);
 assert.equal(response.status,200);const snapshots=await response.json();assert.equal(snapshots.length,1);
 assert.equal(snapshots[0].rows.length,1);assert.equal(snapshots[0].rows[0].employee.id,employeeId);
 assert.equal(snapshots[0].goals.length,0);assert.equal(Object.keys(snapshots[0].activeCounts).length,0);
 assert.equal(snapshots[0].overrides.every(goal=>goal.employeeId===employeeId),true);
 assert.equal((await(await h.handleGoalSnapshots(get,{...env,STORE_ID:'other-store'},'admin','admin',undefined,async()=>null)).json()).length,0);
 const invalid=new Request('https://app.example.com/api/goal-snapshots?start=2026-02-30&end=2026-03-01');
 assert.equal((await h.handleGoalSnapshots(invalid,env,'admin','admin',undefined,async()=>null)).status,400);
 assert.equal((await h.handleGoalSnapshots(new Request(get.url,{method:'PUT'}),env,'manager','manager',undefined,async()=>null)).status,403);
});

test('uma meta manual aplica o mesmo indicador ao mês inteiro e preserva as metas dos demais',async()=>{
 const seller=person('period-seller','Pessoa Período','9910'),other=person('period-other','Outra Pessoa','9911');
 db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('visao-308','employees',seller.id,JSON.stringify(seller));
 const manual={month:'2026-11',employeeId:seller.id,metric:'mp',target:245,updatedAt:'2026-11-08T12:00:00Z'};
 const sectorTargets=(await(await request('state','GET',undefined,admin)).json()).data.dailySectorGoals;
 assert.equal((await request('daily-goal-period','PUT',manual,await token('viewer@example.com'))).status,403);
 const response=await request('daily-goal-period','PUT',manual,admin);
 assert.equal(response.status,200);
 const {version}=await response.json();
 const second=await request('daily-goal-period','PUT',{...manual,target:260},admin);
 assert.equal(second.status,200);
 const saved=await second.json();
 assert.equal(saved.version,version+1);
 assert.equal(saved.data.filter(goal=>goal.employeeId===seller.id).length,1);
 const state=(await(await request('state','GET',undefined,admin)).json()).data;
 assert.deepEqual(state.dailySectorGoals,sectorTargets);
 const {createGoalSnapshot}=load('lib/goals/snapshot.ts');
 const {dailyPerformance}=load('lib/goals/performance.ts');
 const people=[seller,other],goals=[{month:'2026-11',sector:'Balcão',metric:'mp',target:6000,days:30}];
 for(const date of ['2026-11-01','2026-11-30','2026-12-01']){
  const snapshot=createGoalSnapshot(date,goals,people,[],'test',manual.updatedAt);
  const rows=dailyPerformance([],goals,people,date,state.dailyGoals,snapshot).rows;
  assert.equal(rows.find(row=>row.employee.id===seller.id).cells.mp.target,date.startsWith(manual.month)?260:null);
  assert.equal(rows.find(row=>row.employee.id===other.id).cells.mp.target,date.startsWith(manual.month)?100:null);
 }
});

test('colaborador preserva suas vendas antigas após renomeação sem receber vendas de outra matrícula',async()=>{
 const h=load('lib/cloud/goal-snapshots.ts'),s=load('lib/goals/snapshot.ts'),date='2026-12-20';
 const previous=[person('a','Ana','01'),person('b','Bia','02')],snapshot=s.createGoalSnapshot(date,[],previous,[],'old','2026-12-20T10:00:00Z');
 db.prepare('INSERT INTO goal_snapshots VALUES(?,?,?,?)').run('scope-tests',date,1,JSON.stringify(snapshot));
 const current=[{...previous[0],name:'Nome Novo',biIdentifier:'Nome Novo'},{...previous[1],name:'Ana',biIdentifier:'Ana'}];
 const imports=[{...record,reference:date}];
 assert.equal((await h.scopeRecordedImports({...env,STORE_ID:'scope-tests'},imports,'a',current))[0].records[0].seller,'Ana');
 assert.equal((await h.scopeRecordedImports({...env,STORE_ID:'scope-tests'},imports,'b',current)).length,0);
 assert.equal((await h.scopeRecordedImports({...env,STORE_ID:'scope-tests'},imports,'a',current.map(person=>person.id==='a'?{...person,status:'inativo'}:person))).length,0);
});

test('resumo mensal deduplica dias, ignora períodos consolidados e compara vendas e metas dos mesmos dias',()=>{
 const m=load('lib/goals/monthly-summary.ts'),s=load('lib/goals/snapshot.ts'),employees=[person('a','Ana','01')];
 const goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:3000,days:30}];
 const day=(date,id,sale,time='12:00:00')=>({...record,id,reference:date,importedAt:`${date}T${time}Z`,totalSale:sale,records:[{...record.records[0],sale}]});
 const imports=[day('2026-10-01','old',100,'10:00:00'),day('2026-10-01','latest',200),day('2026-10-02','second',50),day('2026-10-03','legacy',500),{...day('2026-10-01','monthly',99999),periodKind:'month',reference:'2026-10'},{...day('2026-10-01','range',99999),periodKind:'range',endDate:'2026-10-03'}];
 const snapshots=['2026-10-01','2026-10-02'].map(date=>s.createGoalSnapshot(date,goals,employees,date.endsWith('02')?[{employeeId:'a',date,target:200}]:[],'source',`${date}T12:00:00Z`));
 const result=m.monthlySummary(imports,[{...goals[0],target:9000}],employees,'2026-10','2026-10-03',snapshots),row=result.rows[0],sector=result.sectors.find(row=>row.sector==='Balcão');
 assert.equal(result.collectedDays,3);assert.equal(result.registeredDays,2);assert.equal(row.sales,750);
 assert.equal(row.comparableSales,250);assert.equal(row.comparableTarget,300);assert.ok(Math.abs(row.attainment-250/300*100)<1e-9);
 assert.equal(row.achieved,1);assert.equal(row.below,1);assert.equal(row.missing,1);
 assert.equal(sector.target,9000);assert.equal(sector.sales,750);assert.equal(sector.achieved,1);assert.equal(sector.below,1);assert.equal(sector.missing,1);
});

test('resumo mensal sinaliza valores ausentes e sem vínculo; setor incompleto não recebe atingimento diário falso',()=>{
 const m=load('lib/goals/monthly-summary.ts'),s=load('lib/goals/snapshot.ts'),employees=[person('a','Ana','01'),person('b','Bia','02')],date='2026-10-01';
 const goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:3000,days:30}],snapshot=s.createGoalSnapshot(date,goals,employees,[],'source',`${date}T12:00:00Z`);
 const imported={...record,reference:date,records:[{...record.records[0],sale:200},{...record.records[0],seller:'Bia',sale:0,saleWasBlank:true},{...record.records[0],seller:'Sem vínculo',sale:10}]};
 const result=m.monthlySummary([imported],goals,employees,'2026-10',date,[snapshot]);
 assert.equal(result.unmatchedRows,1);assert.equal(result.unmatchedSales,10);assert.equal(result.blankSalesRows,1);
 const absent=result.rows.find(row=>row.employee.id==='b');assert.equal(absent.sales,null);assert.equal(absent.attainment,null);assert.equal(absent.below,0);
 const sector=result.sectors.find(row=>row.sector==='Balcão');assert.equal(sector.sales,200);assert.equal(sector.comparable,0);assert.equal(sector.achieved,0);assert.equal(sector.below,0);assert.equal(sector.missing,1);
});

test('resumo mensal mantém colaboradores removidos e atribui cada venda ao setor registrado naquela data',()=>{
 const m=load('lib/goals/monthly-summary.ts'),s=load('lib/goals/snapshot.ts'),employee=person('a','Ana','01');
 const goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:3000,days:30},{month:'2026-10',sector:'Caixa',metric:'sale',target:6000,days:30}];
 const snapshots=[s.createGoalSnapshot('2026-10-01',goals,[employee],[],'one','2026-10-01T12:00:00Z'),s.createGoalSnapshot('2026-10-02',goals,[{...employee,name:'Nome Novo',biIdentifier:'Ana',sector:'Caixa',role:'Caixa'}],[],'two','2026-10-02T12:00:00Z')];
 const imports=['2026-10-01','2026-10-02'].map((date,index)=>({...record,id:String(index),reference:date,importedAt:`${date}T12:00:00Z`,records:[{...record.records[0],sale:100+index*100}]}));
 const result=m.monthlySummary(imports,goals,[],'2026-10','2026-10-02',snapshots);
 assert.equal(result.rows.length,2);assert.equal(result.rows.reduce((sum,row)=>sum+row.sales,0),300);
 assert.equal(result.rows.find(row=>row.sector==='Balcão').sales,100);assert.equal(result.rows.find(row=>row.sector==='Caixa').sales,200);
 assert.equal(result.unmatchedRows,0);assert.equal(result.unmatchedSales,0);
});

test('resumo mensal preserva venda zero e negativa, sem transformar ausência de coleta em zero',()=>{
 const m=load('lib/goals/monthly-summary.ts'),s=load('lib/goals/snapshot.ts'),employees=[person('a','Ana','01')],date='2026-10-01';
 const goal={month:'2026-10',sector:'Balcão',metric:'sale',target:3000,days:30},snapshot=s.createGoalSnapshot(date,[goal],employees,[],'source',`${date}T12:00:00Z`);
 for(const sale of [0,-10]){const result=m.monthlySummary([{...record,reference:date,records:[{...record.records[0],sale}]}],[goal],employees,'2026-10','2026-10-02',[snapshot]);assert.equal(result.rows[0].sales,sale);assert.equal(result.rows[0].below,1);assert.equal(result.rows[0].missing,1);}
 const empty=m.monthlySummary([],[],employees,'2026-10',date);assert.equal(empty.rows[0].sales,null);assert.equal(empty.rows[0].attainment,null);assert.equal(empty.collectedDays,0);
});

test('alertas só classificam baixo atingimento com venda medida e meta histórica da mesma data',()=>{
 const a=load('lib/goals/alerts.ts'),s=load('lib/goals/snapshot.ts'),date='2026-10-25',now=new Date('2026-10-25T15:00:00Z'),employees=[person('a','Ana','01')];
 const goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:3000,days:30}],snapshot=s.createGoalSnapshot(date,goals,employees,[],'source',now.toISOString());
 const source={...record,reference:date,records:[{...record.records[0],sale:90}]};
 let alerts=a.goalAlerts([source],goals,employees,date,snapshot,true,now);assert.equal(alerts.filter(alert=>alert.category==='performance').length,1);assert.match(alerts.find(alert=>alert.category==='performance').detail,/90%/);
 assert.equal(a.goalAlerts([source],goals,employees,date,undefined,true,now).filter(alert=>alert.category==='performance').length,0);
 assert.equal(a.goalAlerts([source],goals,employees,date,{...snapshot,date:'2026-10-24'},true,now).filter(alert=>alert.category==='performance').length,0);
 const missing={...source,records:[{...source.records[0],sale:0,saleWasBlank:true}]};
 assert.equal(a.goalAlerts([missing],goals,employees,date,snapshot,true,now).filter(alert=>alert.category==='performance').length,0);
 assert.equal(a.goalAlerts([{...source,records:[{...source.records[0],sale:0}]}],goals,employees,date,snapshot,true,now).filter(alert=>alert.category==='performance').length,1);
 assert.equal(a.goalAlerts([{...source,records:[{...source.records[0],sale:100}]}],goals,employees,date,snapshot,true,now).filter(alert=>alert.category==='performance').length,0);
 const near=a.goalAlerts([{...source,records:[{...source.records[0],sale:99.999}]}],goals,employees,date,snapshot,true,now).find(alert=>alert.category==='performance');assert.match(near.detail,/menos de 100%/);
});

test('alertas distinguem ausência de coleta, de meta histórica e falha na consulta das metas',()=>{
 const a=load('lib/goals/alerts.ts'),date='2026-10-25',now=new Date('2026-10-25T15:00:00Z'),employees=[person('a','Ana','01')],source={...record,reference:date};
 const absent=a.goalAlerts([],[],employees,date,undefined,true,now);assert.ok(absent.some(alert=>alert.id==='no-collection'));assert.equal(absent.some(alert=>alert.category==='performance'),false);
 assert.equal(a.goalAlerts([source],[],employees,date,undefined,true,now).some(alert=>alert.id==='no-history'),true);
 assert.equal(a.goalAlerts([source],[],employees,date,undefined,false,now).some(alert=>alert.id==='no-history'),false);
 assert.equal(a.goalAlerts([source],[],employees,date,undefined,true,now).find(alert=>alert.id==='missing-days').detail.includes('25/10'),false);
});

test('alertas preservam vínculo histórico, identificam linhas ambíguas e somem após os dados serem corrigidos',()=>{
 const a=load('lib/goals/alerts.ts'),s=load('lib/goals/snapshot.ts'),date='2026-10-25',now=new Date('2026-10-25T15:00:00Z'),employees=[person('a','Ana','01')];
 const goals=[{month:'2026-10',sector:'Balcão',metric:'sale',target:3000,days:30}],snapshot=s.createGoalSnapshot(date,goals,employees,[],'source',now.toISOString());
 const source={...record,reference:date,records:[{...record.records[0],sale:90}]};
 const changed=[{...employees[0],status:'inativo',name:'Outro nome',sector:'Caixa'}];
 assert.equal(a.goalAlerts([source],goals,changed,date,snapshot,true,now).find(alert=>alert.category==='performance').sector,'Balcão');
 const duplicate={...source,records:[...source.records,{...source.records[0],seller:'01',sourceRow:3}]};
 const ambiguous=a.goalAlerts([duplicate],goals,employees,date,snapshot,true,now);assert.ok(ambiguous.some(alert=>alert.id==='ambiguous-a'));assert.equal(ambiguous.some(alert=>alert.category==='performance'),false);
 const unknown={...source,records:[{...source.records[0],seller:'Sem vínculo'}]};assert.ok(a.goalAlerts([unknown],goals,employees,date,snapshot,true,now).some(alert=>alert.id==='unlinked'));
 const fixed={...source,id:'new',importedAt:'2026-10-25T16:00:00Z',records:[{...source.records[0],sale:100}]};
 assert.equal(a.goalAlerts([source,fixed],goals,employees,date,snapshot,true,now).some(alert=>alert.category==='performance'),false);
});

test('alertas da coleta separam pausa, login, execução em andamento e falha já resolvida',()=>{
 const a=load('lib/goals/alerts.ts'),date='2026-10-25',now=new Date('2026-10-25T15:00:00Z');
 const run={run_id:'1',attempt:1,event:'schedule',mode:'upload',status:'failed',started_at:'2026-10-25T14:50:00Z',finished_at:'2026-10-25T14:51:00Z',elapsed_seconds:60,code:'authentication_required'};
 const state={enabled:true,paused:false,version:0,updatedAt:null,lastSync:null,runs:[run]};
 assert.equal(a.collectionAlerts({...state,paused:true},date,now)[0].id,'paused');assert.equal(a.collectionAlerts({...state,paused:true},date,now)[0].severity,'info');
 assert.equal(a.collectionAlerts(state,date,now)[0].severity,'danger');assert.match(a.collectionAlerts(state,date,now)[0].title,/Login/);
 assert.equal(a.collectionAlerts({...state,runs:[{...run,status:'running',started_at:'2026-10-25T14:59:00Z'}]},date,now)[0].id,'running');
 assert.equal(a.collectionAlerts({...state,runs:[{...run,status:'running'}]},date,now)[0].id,'unconfirmed');
 const receipt={captured_at:'2026-10-25T14:59:00Z',received_at:'2026-10-25T14:59:10Z',reference:date};
 assert.equal(a.collectionAlerts({...state,lastSync:receipt},date,now).length,0);
 assert.equal(a.collectionAlerts({...state,lastSync:receipt,runs:[{...run,status:'running'}]},date,now).length,0);
 assert.equal(a.collectionAlerts(state,'2026-10-24',now).length,0);
});

test('alerta de atraso respeita Brasília, margem de 90 minutos, horário da coleta e ignora falhas de validação sem envio',()=>{
 const a=load('lib/goals/alerts.ts'),date='2026-10-25';
 const state={enabled:true,paused:false,version:0,updatedAt:null,lastSync:null,runs:[]};
 assert.equal(a.collectionAlerts(state,date,new Date('2026-10-25T12:29:00Z')).length,0);
 assert.equal(a.collectionAlerts(state,date,new Date('2026-10-25T12:30:00Z'))[0].id,'stale');
 assert.equal(a.collectionAlerts(state,date,new Date('2026-10-25T09:00:00Z')).length,0);
 assert.equal(a.collectionAlerts(state,'2026-10-26',new Date('2026-10-26T03:30:00Z')).length,0);
 const receipt={captured_at:'2026-10-25T14:30:00Z',received_at:'2026-10-25T14:30:10Z',reference:date};
 const diagnostic={mode:'dry-run',status:'failed',started_at:'2026-10-25T14:59:00Z',code:'authentication_required'};
 assert.equal(a.collectionAlerts({...state,lastSync:receipt,runs:[diagnostic]},date,new Date('2026-10-25T15:00:00Z')).length,0);
 assert.equal(a.collectionAlerts({...state,lastSync:receipt},date,new Date('2026-10-25T16:00:00Z')).length,0);
 assert.equal(a.collectionAlerts({...state,lastSync:receipt},date,new Date('2026-10-25T16:00:01Z'))[0].id,'stale');
});

test('preferências visuais de metas validam versão, abas e painéis sem aceitar campos de dados',()=>{
 const l=load('lib/goals/layout.ts');
 for(const value of [null,[],{version:2,tab:'daily'},{tab:'daily'}])assert.equal(l.parseGoalsLayout(value).tab,'daily');
 const safe=l.parseGoalsLayout({version:1,tab:'history',collapsed:{alerts:true,history:false,allocation:'sim',unknown:true},employees:[{name:'Não armazenar'}],token:'Não armazenar'});
 assert.equal(safe.tab,'history');assert.equal(safe.collapsed.alerts,true);assert.equal(safe.collapsed.history,false);assert.equal(safe.collapsed.overrides,true);
 assert.equal(safe.collapsed.unknown,undefined);assert.equal(safe.collapsed.allocation,undefined);assert.equal(Object.keys(safe).sort().join(','),'collapsed,tab,version');
 assert.equal(l.parseGoalsLayout({version:1,tab:'invalid'}).tab,'daily');
});

test('preferências visuais são isoladas por identidade e modo de acesso',()=>{
 const l=load('lib/goals/layout.ts');
 const admin=l.goalsLayoutKey({mode:'cloud',username:'Admin'}),other=l.goalsLayoutKey({mode:'cloud',username:'Other'}),employee=l.goalsLayoutKey({mode:'cloud',employeeId:'employee-a',username:'Admin'});
 assert.notEqual(admin,other);assert.notEqual(admin,employee);assert.notEqual(admin,l.goalsLayoutKey({mode:'local',username:'Admin'}));
 assert.equal(admin,l.goalsLayoutKey({mode:'cloud',username:'admin'}));
 assert.equal(l.goalsLayoutKey({mode:'local'}).includes('undefined'),false);
});

test('atalhos de metas revelam a aba e o painel corretos preservando as demais preferências',()=>{
 const l=load('lib/goals/layout.ts'),state={version:1,tab:'planning',collapsed:{history:true,'monthly-summary':true,'daily-performance':true,alerts:true}};
 for(const [hash,tab,panel] of [['#daily-performance-title','daily','daily-performance'],['#goal-alerts-title','daily','alerts'],['#performance-history-title','history','history'],['#snapshot-correction-title','history','history'],['#monthly-performance-title','history','monthly-summary']]){
  const next=l.revealGoalsHash(state,hash);assert.equal(next.tab,tab);assert.equal(next.collapsed[panel],false);assert.equal(state.collapsed[panel],true);
 }
 assert.equal(l.revealGoalsHash(state,'#unknown'),state);assert.equal(l.goalHashDestination('#constructor'),null);
 assert.equal(l.defaultGoalsLayout().collapsed.overrides,true);assert.equal(l.defaultGoalsLayout().collapsed.alerts,undefined);
});

test('Outros: autenticação, versão, nomes reservados, persistência e backup',async()=>{
 const validation=load('lib/cloud/validation.ts');
 const chosen=[{id:'canal exemplo',name:'Canal exemplo'}];
 assert.equal((await request('salesOthers','PUT',{version:0,data:chosen},admin)).status,200);
 assert.equal((await request('salesOthers','PUT',{version:0,data:[]},admin)).status,409);
 assert.equal((await request('salesOthers','PUT',{version:1,data:chosen},admin,'https://wrong.example')).status,403);
 for(const name of ['Total','Filtros aplicados: Data','Não identificado no Power BI (linha 2)'])assert.equal((await request('salesOthers','PUT',{version:1,data:[{id:biModel.normalizeIdentifier(name),name}]},admin)).status,400);
 const state=await(await request('state','GET',undefined,admin)).json();assert.equal(state.data.salesOthers[0].name,'Canal exemplo');
 const fixture={id:'a',name:'Pessoa A',registration:'111',role:'Caixa',sector:'Caixa',status:'ativo',hiredAt:'2026-01-01',biIdentifier:'BI A',biAliases:['Outro nome'],createdAt:'2026-01-01T12:00:00.000Z',updatedAt:'2026-01-01T12:00:00.000Z'};
 assert.equal(validation.parseDocuments('employees',[fixture])[0].data.biAliases[0],'Outro nome');
 assert.throws(()=>validation.parseDocuments('employees',[fixture,{...fixture,id:'b',name:'Pessoa B',registration:'222',biIdentifier:'Outro nome',biAliases:[]}]),/repetido/);
 const backed=migration.backupSchema.parse({schemaVersion:1,employees:[],goals:[],templates:[],imports:[],salesOthers:chosen});assert.equal(backed.salesOthers.length,1);
 assert.equal(migration.mergeMigration(backed,{...backed,salesOthers:[]}).salesOthers.length,1);
 const row={seller:'Canal exemplo',sale:-5};assert.equal(salesDashboard.sumSales(salesDashboard.validSalesEntries([{records:[row]}],[],chosen)),-5);
 assert.equal((await request('salesOthers','PUT',{version:1,data:[]},admin)).status,200);
});

test('exclusão múltipla: somente selecionadas, isolamento da loja, cascata e rollback',async()=>{
 const ids=['bulk-a','bulk-b','bulk-keep'];
 for(const [i,id] of ids.entries()){
  const value=123+i;const sample={...record,id,reference:'2020-01-01',totalSale:value,records:[{...record.records[0],sale:value,raw:{Vendedor:'Ana',Venda:String(value)}}]};
  assert.equal((await request('imports','POST',sample,admin)).status,201);
 }
 const count=()=>db.prepare("SELECT count(*) AS n FROM imports WHERE store_id='visao-308' AND id IN ('bulk-a','bulk-b')").get().n;
 db.prepare('INSERT INTO imports VALUES(?,?,?,?)').run('another-store','bulk-a','different-fingerprint','{}');
 for(const ids of [[],['bulk-a','bulk-a'],Array.from({length:101},(_,i)=>'x'+i)])assert.equal((await request('imports/bulk-delete','POST',{ids},admin)).status,400);
 assert.equal((await request('imports/bulk-delete','POST',{ids:['bulk-a']},admin,'https://wrong.example')).status,403);
 db.prepare('INSERT INTO documents VALUES(?,?,?,?)').run('visao-308','users','bulk-manager@example.com',JSON.stringify({email:'bulk-manager@example.com',role:'manager',active:true}));
 assert.equal((await request('imports/bulk-delete','POST',{ids:['bulk-a']},await token('bulk-manager@example.com'))).status,403);
 assert.equal((await request('salesOthers','PUT',{version:2,data:[]},await token('bulk-manager@example.com'))).status,403);
 db.exec("CREATE TRIGGER bulk_fail BEFORE DELETE ON imports WHEN OLD.id='bulk-b' BEGIN SELECT RAISE(ABORT,'synthetic_bulk_failure'); END;");
 assert.equal((await request('imports/bulk-delete','POST',{ids:['bulk-a','bulk-b']},admin)).status,500);assert.equal(count(),2);
 assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE resource='imports/bulk-a' AND action='delete'").get().n,0);
 db.exec('DROP TRIGGER bulk_fail');
 assert.equal((await request('imports/bulk-delete','POST',{ids:['bulk-a','bulk-b']},admin)).status,200);assert.equal(count(),0);
 assert.equal(db.prepare("SELECT count(*) AS n FROM sales_rows WHERE import_id IN ('bulk-a','bulk-b') AND store_id='visao-308'").get().n,0);
 assert.ok(db.prepare("SELECT id FROM imports WHERE id='bulk-keep' AND store_id='visao-308'").get());
 assert.ok(db.prepare("SELECT id FROM imports WHERE id='bulk-a' AND store_id='another-store'").get());
});


test('retenção local preserva todos os períodos e protege o último registro de cada data',()=>{
 const retention=load('lib/bi/retention.ts');
 const old={...record,id:'old',reference:'2020-01-01',importedAt:'2020-01-01T10:00:00.000Z'};
 const last={...old,id:'last',importedAt:'2020-01-01T11:00:00.000Z'};
 const another={...old,id:'another',reference:'2020-01-02'};
 const range={...old,id:'range',periodKind:'range',endDate:'2020-01-03'};
 const month={...old,id:'month',periodKind:'month',reference:'2020-01'};
 const values=[old,last,another,range,month];
 assert.equal(retention.retainLatestDailyImports(values).length,4);
 assert.equal(retention.protectedDailyImportIds(values).has('old'),false);
 assert.equal([...retention.protectedDailyImportIds(values)].sort().join(','),'another,last');
 assert.equal(values.length,5);
});


test('campanhas guardam padrão por arquivo e reutilizam apenas as colunas escolhidas',()=>{
 const columns=['Nome completo','Venda','Quantidade líquida','Cargo'];
 const mapping={seller:'Nome completo',value:'Quantidade líquida',group:'Cargo'};
 const saved=campaigns.campaignSchema.parse({...campaign,metric:'quantity',rankingImport:{columns,mapping}});
 assert.deepEqual(saved.rankingImport.mapping,mapping);
 const reopened=campaigns.campaignSchema.parse(JSON.parse(JSON.stringify(saved)));
 const reordered=['CARGO','Venda','QUANTIDADE LÍQUIDA','NOME COMPLETO'];
 const resolved=campaigns.resolveRankingMapping(reordered,'quantity',reopened.rankingImport.mapping);
 assert.equal(resolved.value,'QUANTIDADE LÍQUIDA');assert.equal(resolved.seller,'NOME COMPLETO');
 const missing=campaigns.resolveRankingMapping(['Nome completo','Venda','Cargo'],'money',mapping);
 assert.equal(missing.value,'Quantidade líquida');
 assert.ok(campaigns.inspectCampaignRanking({columns:['Nome completo','Venda','Cargo'],rows:[['Pessoa',100,'Caixa']]},missing).errors.length);
 const groupMissing=campaigns.resolveRankingMapping(['Nome completo','Quantidade líquida'],'quantity',mapping);
 assert.ok(campaigns.inspectCampaignRanking({columns:['Nome completo','Quantidade líquida'],rows:[['Pessoa',3]]},groupMissing).errors.length);
 for(const invalid of [{...mapping,value:'Nome completo'},{...mapping,group:'Quantidade líquida'},{...mapping,value:'Não existe'}]){
  assert.equal(campaigns.campaignSchema.safeParse({...campaign,rankingImport:{columns,mapping:invalid}}).success,false);
 }
 assert.equal(campaigns.campaignSchema.safeParse(campaign).success,true);
});

test('API persiste o padrão da campanha e o devolve ao reabrir sem afetar outros padrões',async()=>{
 const state=await(await request('state','GET',undefined,admin)).json();
 const config={columns:['Pessoa','Venda','Setor'],mapping:{seller:'Pessoa',value:'Venda',group:'Setor'}};
 const c={...campaign,id:'saved-column-pattern',rankingImport:config};
 assert.equal((await request('campaigns','PUT',{version:state.versions.campaigns||0,data:[...state.data.campaigns.filter(x=>x.id!==c.id),c]},admin)).status,200);
 const reopened=await(await request('state','GET',undefined,admin)).json();
 assert.deepEqual(reopened.data.campaigns.find(x=>x.id===c.id).rankingImport,config);
});

