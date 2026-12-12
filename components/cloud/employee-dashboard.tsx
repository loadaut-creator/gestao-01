"use client";
import Image from "next/image";
import Link from "next/link";
import { EmployeeDailyGoal } from "../goals/employee-daily-goal";
import { CampaignsPage } from "../campaigns/campaigns-page";
import { ProfileMenu } from "./profile-menu";
import { useEffect, useState } from "react";
import { cloud } from "@/lib/cloud/client";
import { subscribeToImports } from "@/lib/bi/repository";
import { importPeriodLabel, type ImportRecord } from "@/lib/bi/model";
import {importPeriodKey,latestPeriodImports,selectedPeriodImport} from '@/lib/bi/periods';
import { SalesRows } from '../sales/sales-rows';
import { BarChart3, Gift, Target } from 'lucide-react';

const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});

export function EmployeeDashboard({page="inicio"}:{page?:string}) {
 const campaignView=page==="campanhas"||page==="rankings";
 const [imports,setImports]=useState<ImportRecord[]|null>(null);
 const [selected,setSelected]=useState("");
 const [error,setError]=useState("");
 useEffect(()=>{
  if(campaignView)return;
  return subscribeToImports(setImports,()=>setError("Não foi possível carregar suas vendas. Atualize para tentar novamente."));
 },[campaignView]);
 const periods=latestPeriodImports(imports??[]);
 const record=selectedPeriodImport(periods,selected);

 return <div className="employee-workspace">
  <header className="employee-topbar"><div className="login-brand"><Image src="/icon-diana.jpg" width={36} height={36} alt=""/><span>Visão 308</span></div><ProfileMenu/></header>
  <main className="employee-content">
   <div className="intro employee-intro"><div><h1>Olá, <span>{cloud.session.name?.split(" ")[0]}.</span></h1></div>{!campaignView&&<a href="#minha-meta" className="employee-goal-shortcut"><Target size={17} aria-hidden="true"/>Minha meta</a>}</div>
   <nav className="employee-section-nav" aria-label="Meu painel">
    <Link href="/" className="employee-section-link" aria-current={!campaignView?"page":undefined}><BarChart3 size={21} aria-hidden="true"/><span>Minhas vendas</span></Link>
    <Link href="/campanhas/" className="employee-section-link" aria-current={campaignView?"page":undefined}><Gift size={21} aria-hidden="true"/><span>Campanhas</span></Link>
   </nav>
   {campaignView?<CampaignsPage employeeMode/>:<><section className="panel employee-sales-panel">
    <div className="goals-toolbar"><div><h2>Minhas vendas</h2><p>Somente os seus resultados nos períodos importados.</p></div>
     {!!periods.length&&<label className="form-field"><span>Consultar período</span><select className="form-control" value={record?importPeriodKey(record):""} onChange={event=>setSelected(event.target.value)}>{periods.map(item=><option value={importPeriodKey(item)} key={importPeriodKey(item)}>{item.periodKind==="day"?"Dia":"Período"} · {importPeriodLabel(item)}</option>)}</select></label>}
    </div>
    {error?<p role="alert">{error}</p>:imports===null?<p role="status">Carregando suas vendas…</p>:!record?<p>Nenhuma venda vinculada à sua matrícula nos arquivos importados.</p>:<>
     <div className="employee-total"><span>Total do período selecionado</span><strong>{money(record.totalSale)}</strong></div>
     <p className="form-help employee-period-note">Cada dia mostra a última parcial salva. As atualizações do mesmo dia não são somadas.</p>
     <p className="employee-sales-date">{importPeriodLabel(record)} · Última atualização às <time dateTime={record.importedAt}>{new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(new Date(record.importedAt))}</time> · Brasília</p>
     <SalesRows rows={record.records} label="Minhas vendas importadas"/>
    </>}
   </section><EmployeeDailyGoal imports={imports===null?null:periods}/></>}
  </main>
 </div>;
}
