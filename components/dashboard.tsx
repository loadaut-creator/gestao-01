"use client";
import { RankingsPage } from "./rankings/rankings-page";
import {useOtherSellers} from "@/lib/sales/others-repository";
import { SalesRows } from './sales/sales-rows';
import { CampaignsPage } from "./campaigns/campaigns-page";
import { CampaignHomeSummary } from "./campaigns/campaign-home-summary";


import Link from "next/link";
import { CloudGate } from "./cloud/cloud-gate";
import { ProfileMenu } from "./cloud/profile-menu";
import { EmployeeDashboard } from "./cloud/employee-dashboard";
import { cloud } from "@/lib/cloud/client";
import { CloudSettings } from "./cloud/cloud-settings";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { TeamPage } from "@/components/team/team-page";
import { GoalsPage } from "@/components/goals/goals-page";
import { ImportPage } from "@/components/bi/import-page";
import { SalesDashboard } from "@/components/sales/sales-dashboard";
import { latestImportForDay, validSalesEntries } from "@/lib/sales/dashboard";
import { useBusinessDay } from "@/lib/sales/use-business-day";
import { subscribeToImports } from "@/lib/bi/repository";
import { findEmployeeForSeller, type ImportRecord } from "@/lib/bi/model";
import { ROLES, isSalesRole, type Employee, type Role } from "@/lib/team/model";
import { loadEmployees, subscribeToEmployeeChanges } from "@/lib/team/repository";
import { Activity, ArrowRight, ArrowUpRight, Award, BarChart3, CalendarDays, CircleHelp, ClipboardList, FileBarChart2, Flag, Gift, LayoutDashboard, Menu, Settings2, Target, UploadCloud, Users, X } from "lucide-react";

export const pageKeys = ["inicio", "vendas", "metas", "campanhas", "rankings", "equipe", "importacao-bi", "relatorios", "configuracoes"] as const;
type Page = (typeof pageKeys)[number];

const navigation = [
  { key: "inicio", label: "Início", icon: LayoutDashboard },
  { key: "vendas", label: "Vendas", icon: BarChart3 },
  { key: "metas", label: "Metas", icon: Target },
  { key: "campanhas", label: "Campanhas", icon: Gift },
  { key: "rankings", label: "Rankings", icon: Award },
  { key: "equipe", label: "Equipe", icon: Users },
  { key: "importacao-bi", label: "Importação BI", icon: UploadCloud },
  { key: "relatorios", label: "Relatórios", icon: FileBarChart2 },
  { key: "configuracoes", label: "Configurações", icon: Settings2 },
] as const;

const details: Record<Page, { title: string; description: string; icon: typeof LayoutDashboard; cards: { title: string; text: string; icon: typeof LayoutDashboard }[] }> = {
  inicio: { title: "Visão geral", description: "Acompanhe os indicadores que movem sua operação.", icon: LayoutDashboard, cards: [] },
  vendas: { title: "Vendas", description: "Uma visão dedicada ao desempenho comercial da loja.", icon: BarChart3, cards: [
    { title: "Indicadores de vendas", text: "Resumo de vendas diárias e mensais com filtros por período.", icon: Activity },
    { title: "Desempenho por setor", text: "Comparativos entre perfumaria, balcão e caixa.", icon: BarChart3 },
    { title: "Evolução comercial", text: "Gráficos para observar tendências após a importação BI.", icon: ArrowUpRight },
  ] },
  metas: { title: "Metas", description: "Planejamento de metas da loja, setores e pessoas.", icon: Target, cards: [
    { title: "Meta mensal", text: "Distribuição planejada entre loja e setores.", icon: Target },
    { title: "Meta diária", text: "Acompanhamento visual das metas por dia.", icon: CalendarDays },
    { title: "Dia D", text: "Área reservada para eventos comerciais com meta específica.", icon: Flag },
  ] },
  campanhas: { title: "Campanhas", description: "Organize as dinâmicas comerciais em um só lugar.", icon: Gift, cards: [
    { title: "Campanhas ativas", text: "Visão das campanhas em andamento e seus períodos.", icon: Gift },
    { title: "Regras e critérios", text: "Espaço para acompanhar objetivos, participantes e prêmios.", icon: ClipboardList },
    { title: "Resultados", text: "Leitura visual do andamento das campanhas.", icon: Activity },
  ] },
  rankings: { title: "Rankings", description: "Acompanhe os rankings das campanhas ativas por linha e setor.", icon: Award, cards: [
    { title: "Ranking geral", text: "Classificação da equipe conforme o período selecionado.", icon: Award },
    { title: "Por cargo e setor", text: "Visões específicas para comparar grupos equivalentes.", icon: Users },
    { title: "Campanhas e Dia D", text: "Classificações ligadas às dinâmicas comerciais.", icon: Flag },
  ] },
  equipe: { title: "Equipe", description: "Acompanhe a estrutura de pessoas da loja.", icon: Users, cards: [
    { title: "Funcionários", text: "Lista de colaboradores e informações principais.", icon: Users },
    { title: "Cargos e setores", text: "Organização da equipe por função e área.", icon: ClipboardList },
    { title: "Vínculo com BI", text: "Identificação dos colaboradores nos dados importados.", icon: Activity },
  ] },
  "importacao-bi": { title: "Importação BI", description: "Área exclusiva para entrada de arquivos exportados do BI.", icon: UploadCloud, cards: [
    { title: "Enviar arquivo", text: "Etapa futura para selecionar planilhas .xlsx ou .csv.", icon: UploadCloud },
    { title: "Mapear e validar", text: "Etapa futura para conferir colunas e inconsistências.", icon: ClipboardList },
    { title: "Histórico", text: "Espaço para consultar as importações concluídas.", icon: CalendarDays },
  ] },
  relatorios: { title: "Relatórios", description: "Consultas gerenciais para apoiar decisões.", icon: FileBarChart2, cards: [
    { title: "Vendas", text: "Consultas por período, setor e funcionário.", icon: BarChart3 },
    { title: "Metas e campanhas", text: "Visões de resultado e comparativos.", icon: Target },
    { title: "Histórico", text: "Espaço reservado para relatórios anteriores.", icon: ClipboardList },
  ] },
  configuracoes: { title: "Configurações", description: "Preferências e administração da plataforma.", icon: Settings2, cards: [
    { title: "Dados da loja", text: "Informações e preferências da unidade.", icon: Settings2 },
    { title: "Perfis de acesso", text: "Área planejada para gerente e funcionários.", icon: Users },
    { title: "Segurança", text: "Configurações operacionais previstas para a etapa final.", icon: CircleHelp },
  ] },
};

function href(key: Page) { return key === "inicio" ? "/" : `/${key}`; }

function Sidebar({ page, close }: { page: Page; close: () => void }) {
  return <>
    <Link href="/" className="brand" onClick={close} aria-label="Visão 308, início"><span className="brand-mark"><Image src="/icon-diana.jpg" alt="" width={40} height={40}/></span><strong>Visão 308</strong></Link>
    <div className="sidebar-section">MENU PRINCIPAL</div>
    <nav className="nav-list" aria-label="Menu principal">{navigation.slice(0, 7).map(({ key, label, icon: Icon }) => <Link key={key} href={href(key)} className={`nav-item ${page === key ? "active" : ""}`} onClick={close} aria-current={page === key ? "page" : undefined}><Icon size={19} strokeWidth={1.9}/><span>{label}</span></Link>)}</nav>
    <div className="sidebar-section sidebar-section-lower">SISTEMA</div>
    <nav className="nav-list" aria-label="Sistema">{navigation.slice(7).map(({ key, label, icon: Icon }) => <Link key={key} href={href(key)} className={`nav-item ${page === key ? "active" : ""}`} onClick={close} aria-current={page === key ? "page" : undefined}><Icon size={19} strokeWidth={1.9}/><span>{label}</span></Link>)}</nav>
    <div className="sidebar-bottom"><div className="help-icon"><CircleHelp size={19}/></div><div><strong>Central de ajuda</strong><span>Suporte e orientações</span></div></div>
  </>;
}

function Header({ openMenu, menuOpen }: { openMenu: () => void; menuOpen: boolean }) {
  return <header className="topbar"><div className="topbar-left"><button className="mobile-menu icon-button" onClick={openMenu} aria-label="Abrir menu" aria-expanded={menuOpen} aria-controls="main-sidebar"><Menu size={22}/></button><Link className="mobile-brand" href="/">Visão 308</Link></div><ProfileMenu/></header>;
}

function Intro({ page }: { page: Page }) {
  const item = details[page];
  return <div className="intro"><div><h1>{page === "inicio" ? "Vendas de hoje" : item.title}</h1>{page !== "importacao-bi" && <p>{page === "inicio" ? "Acompanhe as vendas diárias e as metas da equipe." : item.description}</p>}</div></div>;
}

function HomeContent() {
  const others=useOtherSellers();
  const [imports, setImports] = useState<ImportRecord[] | undefined>(undefined);
  const today = useBusinessDay();
  const latestImport = imports === undefined ? undefined : latestImportForDay(imports,today);
  const [importError, setImportError] = useState(false);
  const [roleFilter, setRoleFilter] = useState<Role | "Todos" | "Outros">("Todos");
  const [employees, setEmployees] = useState<Employee[]>([]);
  useEffect(() => {
    let active = true;
    const stopImports = subscribeToImports((items) => { setImportError(false); setImports(items); }, () => setImportError(true));
    queueMicrotask(() => { if (active) { try { setEmployees(loadEmployees()); } catch { setEmployees([]); } } });
    const unsubscribe = subscribeToEmployeeChanges(setEmployees);
    return () => { active = false; unsubscribe(); stopImports(); };
  }, []);
  const roleForRow = (row: ImportRecord["records"][number]) => {
    const employee = findEmployeeForSeller(row.seller, employees);
    return employee?.status === "ativo" && isSalesRole(employee.role) ? employee.role : "Não definido";
  };
  const sellerRows = latestImport ? validSalesEntries([latestImport], employees,others).map(entry => entry.row).sort((a,b)=>b.sale-a.sale || a.seller.localeCompare(b.seller,"pt-BR")) : [];
  const sellerTotal = sellerRows.reduce((sum, row) => sum + row.sale, 0);
  const otherRows=sellerRows.filter(row=>roleForRow(row)==="Não definido");
  const filteredRows = sellerRows.filter((row) => roleFilter === "Todos" || (roleFilter==="Outros"?roleForRow(row)==="Não definido":roleForRow(row)===roleFilter));
  const filteredTotal = filteredRows.reduce((sum, row) => sum + row.sale, 0);
  const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  return <>
    {importError ? <section className="panel" role="alert"><h2>Vendas diárias</h2><p>Não foi possível carregar as importações. Tente novamente para consultar os dados salvos.</p><button type="button" className="button button-primary" onClick={()=>window.dispatchEvent(new Event("visao308:imports-changed"))}>Recarregar vendas</button></section> : latestImport === undefined ? <section className="panel" role="status"><p>Carregando vendas…</p></section> : latestImport ? <>
      <section className="panel today-total"><div><h2>Vendas até o momento</h2><Link href="/metas/#daily-performance-title" className="button button-neutral home-goals-link">Ver metas do dia</Link></div><strong>{money(sellerTotal)}</strong></section>
      <section className="panel imported-sales-panel">
        <div className="panel-heading"><div><span className="panel-kicker">VENDEDORES</span><h2>Vendas diárias</h2><p>Última atualização às <time dateTime={latestImport.importedAt}>{new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"}).format(new Date(latestImport.importedAt))}</time> · Brasília</p></div></div>
        <div className="imported-role-filters" role="group" aria-label="Filtrar vendas por cargo">{(["Todos", ...ROLES,"Outros"] as const).map((role) => <button type="button" key={role} className={roleFilter === role ? "active" : ""} aria-pressed={roleFilter === role} onClick={() => setRoleFilter(role)}>{role}</button>)}</div>
        <SalesRows rows={filteredRows.filter(row=>roleForRow(row)!=="Não definido")} otherRows={roleFilter==="Todos"||roleFilter==="Outros"?otherRows:[]} label="Vendas diárias por vendedor"/>{filteredRows.length === 0 && <p className="imported-sales-empty">Nenhum vendedor nesta classificação.</p>}
        <div className="imported-sales-total"><span>{roleFilter === "Todos" ? (otherRows.length ? "Total dos vendedores + Outros" : "Total dos vendedores") : `Total — ${roleFilter}`}</span><strong>{money(filteredTotal)}</strong></div>
      </section>
    </> : <section className="panel imported-sales-empty"><h2>Vendas de hoje</h2><p>Aguardando a primeira coleta deste dia. Os dias anteriores estão salvos em Vendas.</p><Link href="/vendas/" className="button button-primary">Ver histórico de vendas</Link></section>}
    <section className="panel activity-panel home-activity"><div className="panel-heading"><div><span className="panel-kicker">EM FOCO</span><h2>Operação comercial</h2></div></div><div className="focus-items"><div className="focus-row"><div className="focus-icon"><Gift size={18}/></div><div><strong>Campanhas ativas</strong><CampaignHomeSummary/></div><Link href="/campanhas" aria-label="Ver campanhas" className="home-focus-link"><ArrowRight size={18}/></Link></div><div className="focus-row"><div className="focus-icon"><Award size={18}/></div><div><strong>Ranking resumido</strong><span>Visão rápida da equipe</span></div><Link href="/rankings" aria-label="Ver rankings" className="home-focus-link"><ArrowRight size={18}/></Link></div></div></section>
    {latestImport && !importError && <p className="data-note">O total considera as vendas acima de zero dos funcionários ativos e os valores dos nomes selecionados em Outros. Outros aparece após os vendedores e não entra nas metas dos setores. O filtro altera apenas o subtotal da tabela.</p>}
  </>;
}

function SectionContent({ page }: { page: Page }) {
  if (page === 'relatorios') return <div className="reports-hub">
    <section className="panel reports-intro"><span className="panel-kicker">CONSULTAS DA LOJA</span><h2>Os resultados, em um só lugar</h2><p>Escolha o que deseja acompanhar para abrir o painel correspondente.</p></section>
    <div className="section-card-grid">{[
      {title:'Vendas e evolução',text:'Consulte as vendas de cada dia, o acumulado do mês e os resultados por setor.',url:'/vendas/',action:'Consultar vendas',icon:BarChart3},
      {title:'Entrega das metas',text:'Acompanhe as metas diárias, o histórico e o desempenho dos colaboradores.',url:'/metas/',action:'Acompanhar metas',icon:Target},
      {title:'Rankings das campanhas',text:'Veja a classificação e as vendas das campanhas ativas, organizadas por linha e setor.',url:'/rankings/',action:'Ver rankings',icon:Award},
    ].map(({title,text,url,action,icon:Icon})=><Link href={url} className="feature-card report-link" key={url}><div className="feature-icon"><Icon size={22}/></div><h3>{title}</h3><p>{text}</p><span className="report-link-action">{action}<ArrowRight size={18} aria-hidden="true"/></span></Link>)}</div>
  </div>;
  const item = details[page]; const Icon = item.icon;
  return <><div className="section-banner"><div className="banner-icon"><Icon size={27}/></div><div><span>ESTRUTURA DA PÁGINA</span><h2>{item.title}</h2><p>Esta área está preparada visualmente para as funcionalidades do bloco correspondente.</p></div><span className="banner-tag">Bloco 01</span></div><div className="section-card-grid">{item.cards.map(({title,text,icon:CardIcon})=><article className="feature-card" key={title}><div className="feature-icon"><CardIcon size={22}/></div><h3>{title}</h3><p>{text}</p><div className="feature-footer"><span>Planejado para próxima etapa</span><ArrowRight size={17}/></div></article>)}</div><div className="section-bottom panel"><div className="section-bottom-icon"><ClipboardList size={21}/></div><div><strong>Próximos passos desta área</strong><p>As regras, cadastros, filtros e integração de dados serão adicionados no bloco específico, após sua aprovação.</p></div></div></>;
}

export function Dashboard({ page }: { page: Page }) { return <CloudGate><DashboardContent page={page}/></CloudGate>; }

function DashboardContent({ page }: { page: Page }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebar.current?.querySelector<HTMLButtonElement>('.mobile-close')?.focus();
    const close = () => setMenuOpen(false);
    const media = window.matchMedia('(max-width: 800px)');
    const onResize = () => { if (!media.matches) close(); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key !== 'Tab') return;
      const items = sidebar.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
      if (!items?.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    media.addEventListener('change', onResize);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', onKey); media.removeEventListener('change', onResize); previousFocus?.focus(); };
  }, [menuOpen]);
  if(cloud.session.role==="employee")return <EmployeeDashboard page={page}/>;
  return <div className="app-shell"><aside id="main-sidebar" ref={sidebar} className={`sidebar ${menuOpen ? "open" : ""}`} aria-label="Navegação principal"><button className="mobile-close icon-button" onClick={() => setMenuOpen(false)} aria-label="Fechar menu"><X size={22}/></button><Sidebar page={page} close={() => setMenuOpen(false)}/></aside>{menuOpen && <button className="menu-overlay" onClick={() => setMenuOpen(false)} aria-label="Fechar menu" tabIndex={-1}/>}<div className="workspace" inert={menuOpen}><Header openMenu={() => setMenuOpen(true)} menuOpen={menuOpen}/><main className="content"><Intro page={page}/>{page === "inicio" ? <HomeContent/> : page === "vendas" ? <SalesDashboard/> : page === "rankings" ? <RankingsPage/> : page === "campanhas" ? <CampaignsPage/> : page === "metas" ? <GoalsPage/> : page === "equipe" ? <TeamPage/> : page === "importacao-bi" ? <ImportPage/> : page === "configuracoes" ? <CloudSettings/> : <SectionContent page={page}/>}</main></div></div>;
}
