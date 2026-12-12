"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Target, Check } from "lucide-react";
import { DailyPerformance } from "./daily-performance";
import { PerformanceHistory } from "./performance-history";
import { MonthlySummary } from "./monthly-summary";
import { GoalAlerts } from "./goal-alerts";
import { GoalsLayout, GoalPanelToggle, GoalPanelBody, usePanelCollapsed } from "./goals-layout";
import { sectorPanelId, type GoalPanelId } from "@/lib/goals/layout";
import { DailySellerPanels } from "./daily-seller-panels";
import { DailyDistribution } from "./daily-distribution";
import { MonthlyAllocation } from "./monthly-allocation";
import { subscribeToImports } from "@/lib/bi/repository";
import type { ImportRecord } from "@/lib/bi/model";
import { loadEmployees, subscribeToEmployeeChanges } from "@/lib/team/repository";
import type { Employee } from "@/lib/team/model";
import { businessDate, latestImportForDay, classifyRows, monthImports, type SalesEntry } from "@/lib/sales/dashboard";
import { GOAL_SECTORS, sectorGoalMetrics, orderedSectorGoals, goalMeasurement, goalProgress, type AllocationMode, type MonthlyGoal, type GoalMetric, type GoalSector } from "@/lib/goals/model";
import { loadGoals, loadDailySectorGoals, saveSectorGoals, subscribeToGoals } from "@/lib/goals/repository";
import {cloud, isCloud} from "@/lib/cloud/client";

const format = (value: number, metric: GoalMetric) => metric === "clientPremium" ? `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%` : new Intl.NumberFormat("pt-BR", metric === "clients" ? { maximumFractionDigits: 2 } : { style: "currency", currency: "BRL" }).format(value);
const pct = (value: number) => `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

function SectorGoals({ month, sector, goals, entries, activeCount, dailySetup = false }: {
  month: string; sector: GoalSector; goals: MonthlyGoal[]; entries: SalesEntry[]; activeCount: number; dailySetup?: boolean;
}) {
  const panelId = (dailySetup ? `setup-${sectorPanelId(sector)}` : sectorPanelId(sector)) as GoalPanelId;
  const [collapsed] = usePanelCollapsed(panelId);
  const metrics = sectorGoalMetrics(sector);
  const canEdit = !dailySetup || !isCloud() || cloud.session.role === "admin";
  const [draft, setDraft] = useState<Partial<Record<GoalMetric, string>>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const title = dailySetup ? `Base diária de ${sector}` : `Metas mensais de ${sector}`;

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const next = metrics.filter(({key}) => draft[key] !== undefined).map(({key}) => ({
        month, sector, metric: key, target: Number(draft[key]), days: goals.find(goal => goal.days !== undefined)?.days,
      }));
      await saveSectorGoals(month, sector, next, dailySetup ? "dailySectorGoals" : "goals");
      setEditing(false);
      setMessage("Metas salvas.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar.");
    }
  }

  return <section className="panel goal-sector-card" aria-label={title}>
    <div className="goal-sector-heading">
      <div><span className="goal-sector-icon"><Target size={20}/></span><div><h2>{sector}</h2><span className="goal-employee-count">{activeCount} colaboradores ativos</span></div></div>
      <div className="goal-panel-actions">
        {!collapsed && canEdit && <button type="button" className="button button-neutral" onClick={() => {
          setDraft(Object.fromEntries(goals.map(goal => [goal.metric, String(goal.target)])));
          setEditing(!editing);
          setError("");
          setMessage("");
        }}>{editing ? "Cancelar" : dailySetup ? "Editar base diária" : "Editar metas"}</button>}
        <GoalPanelToggle id={panelId} title={title}/>
      </div>
    </div>
    <GoalPanelBody id={panelId}>
      {editing ? <form onSubmit={save}>
        <p className="form-help">{dailySetup ? "Informe os valores de referência do mês para calcular as metas diárias." : "Selecione os indicadores e informe a meta mensal."}</p>
        <div className="goal-fields">{metrics.map(({key, label, unit}) => <div className={`goal-field ${draft[key] !== undefined ? "selected" : ""}`} key={key}>
          <label className="goal-checkbox"><input type="checkbox" checked={draft[key] !== undefined} onChange={event => {
            const checked = event.target.checked;
            setDraft(current => {
              const next = {...current};
              if (checked) next[key] = key === "clientPremium" ? "70" : "";
              else delete next[key];
              return next;
            });
          }}/><span>{label}</span></label>
          {draft[key] !== undefined && <label className="goal-value"><span>{unit === "money" ? "R$" : unit === "percent" ? "%" : "Quantidade"}</span>
            <input className="form-control" aria-label={`Meta de ${label} — ${sector}`} type="number" min={key === "sale" ? "0" : key === "clients" ? "1" : "0.01"} max={key === "clientPremium" ? "100" : undefined} step={key === "clients" ? "1" : "0.01"} required value={draft[key]} onChange={event => setDraft(current => ({...current, [key]: event.target.value}))}/>
          </label>}
        </div>)}</div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="goal-save"><button className="button button-primary" type="submit">Salvar metas</button></div>
      </form> : <div className="goal-results">
        {!goals.length && <p className="form-help">Nenhuma meta cadastrada.</p>}
        {orderedSectorGoals(goals, month, sector).map(goal => {
          const label = metrics.find(metric => metric.key === goal.metric)?.label;
          if (dailySetup || goal.metric === "clientPremium") {
            return <article className="goal-result" data-metric={goal.metric} key={goal.metric}>
              <div className="goal-result-heading"><h3>{label}</h3><strong>{format(goal.target, goal.metric)}</strong></div>
              {goal.metric === "clientPremium" && <p>Compare o percentual individual no painel do vendedor.</p>}
            </article>;
          }
          const {actual, missing} = goalMeasurement(entries, goal.metric);
          const partial = actual !== null && missing > 0;
          const {attainment, remaining} = goalProgress(actual, goal.target);
          const partialNote = goal.metric === "ticket"
            ? `Vendas ÷ clientes dos registros com Clientes informado. ${missing} ${missing === 1 ? "registro fora" : "registros fora"} do cálculo por falta desse dado.`
            : `Soma dos valores disponíveis de ${label}. ${missing} ${missing === 1 ? "registro sem valor" : "registros sem valor"} na importação.`;
          return <article className="goal-result" data-metric={goal.metric} key={goal.metric}>
            <div className="goal-result-heading"><h3>{label}</h3><strong>{goal.target === 0 ? "Sem meta definida" : attainment === null ? "Sem dados" : pct(attainment) + (partial ? " · parcial" : "")}</strong></div>
            <div className="goal-numbers">
              <div><span>{partial ? "Realizado (parcial)" : "Realizado"}</span><strong>{actual === null ? "—" : format(actual, goal.metric)}</strong></div>
              <div><span>Meta</span><strong>{format(goal.target, goal.metric)}</strong></div>
            </div>
            <progress aria-label={`Atingimento${partial ? " parcial" : ""} de ${goal.metric} — ${sector}`} value={Math.max(0, Math.min(100, attainment ?? 0))} max={100}/>
            <p>{goal.target === 0 ? "Defina um valor de meta para acompanhar o atingimento." : partial ? partialNote : remaining === null ? "Aguardando dados completos da importação." : remaining === 0 ? <><Check size={14}/> Meta atingida</> : `Faltam ${format(remaining, goal.metric)}`}</p>
          </article>;
        })}
      </div>}
      {message && <p className="goal-success" role="status">{message}</p>}
    </GoalPanelBody>
  </section>;
}

export function GoalsPage() {
  const [month, setMonth] = useState(() => businessDate().slice(0, 7));
  const [goals, setGoals] = useState<MonthlyGoal[] | null>(null);
  const [dailyGoals, setDailyGoals] = useState<MonthlyGoal[]>([]);
  const [allocationSaved, setAllocationSaved] = useState("");
  const [allocationMode, setAllocationMode] = useState<AllocationMode>("amount");
  const [imports, setImports] = useState<ImportRecord[]>([]);
  const [importsReady, setImportsReady] = useState(false);
  const [selectedDay, setSelectedDay] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState("");

  const acceptDailyImport = useCallback((record: ImportRecord) => setImports(current => {
    const previous = current.find(item => item.id === record.id);
    return previous?.importedAt === record.importedAt ? current : [record, ...current.filter(item => item.id !== record.id)];
  }), []);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!active) return;
      try {
        setGoals(loadGoals());
        setDailyGoals(loadDailySectorGoals());
        setEmployees(loadEmployees());
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Não foi possível carregar os dados.");
      }
    };
    queueMicrotask(refresh);
    const stopImports = subscribeToImports(records => {setImports(records); setImportsReady(true);}, () => setError("Não foi possível carregar as vendas."));
    const stopGoals = subscribeToGoals(refresh);
    const stopEmployees = subscribeToEmployeeChanges(setEmployees);
    return () => {active = false; stopGoals(); stopEmployees(); stopImports();};
  }, []);

  const entries = useMemo(() => classifyRows(monthImports(imports, month), employees), [imports, month, employees]);
  const today = businessDate();
  const dailyDate = selectedDay.startsWith(month) ? selectedDay : today.startsWith(month) ? today : `${month}-01`;
  const dailyRecord = latestImportForDay(imports, dailyDate);
  if (error) return <section className="panel sales-state" role="alert"><h2>Não foi possível carregar as metas</h2><p>{error}</p><button type="button" className="button button-primary" onClick={()=>window.location.reload()}>Recarregar metas</button></section>;
  if (!goals) return <section className="panel" role="status">Carregando metas…</section>;

  return <div className="goals-page"><GoalsLayout month={month} onMonthChange={setMonth}
    planning={<>
      <MonthlyAllocation key={month + JSON.stringify(goals.filter(goal => goal.month === month && goal.metric === "sale"))} month={month} goals={goals} mode={allocationMode} onModeChange={setAllocationMode} onSaved={() => setAllocationSaved(month)} onEdit={() => setAllocationSaved("")}/>
      {allocationSaved === month && <p className="goal-success" role="status">Distribuição salva. Metas de vendas dos setores atualizadas.</p>}
      <div className="bi-section-heading"><h2>Metas mensais por setor</h2><p>Acompanhamento gerencial dos resultados acumulados no mês.</p></div>
      <div className="goals-grid">{GOAL_SECTORS.map(sector => <SectorGoals key={month + sector} month={month} sector={sector} activeCount={employees.filter(person => person.status === "ativo" && person.sector === sector).length} goals={goals.filter(goal => goal.month === month && goal.sector === sector)} entries={entries.filter(entry => entry.sector === sector)}/>)}</div>
      <p className="data-note">Resultados mensais usam os funcionários ativos vinculados na Equipe e a importação mensal, ou a soma dos dias disponíveis. Dados incompletos são sinalizados como parciais. Ticket médio = vendas ÷ clientes dos mesmos registros.</p>
      <div className="bi-section-heading"><h2>Configuração das metas diárias</h2><p>Cadastre a base de cada setor para distribuir as metas aos vendedores.</p></div>
      <DailyDistribution key={month} month={month} goals={dailyGoals} employees={employees}/>
      <div className="goals-grid">{GOAL_SECTORS.map(sector => <SectorGoals dailySetup key={month + sector} month={month} sector={sector} activeCount={employees.filter(person => person.status === "ativo" && person.sector === sector).length} goals={dailyGoals.filter(goal => goal.month === month && goal.sector === sector)} entries={[]}/>)}</div>
      <DailySellerPanels date={dailyDate} onDateChange={value => {setSelectedDay(value); setMonth(value.slice(0, 7));}} record={dailyRecord} importsReady={importsReady} employees={employees} goals={dailyGoals}/>
    </>}
    daily={<>
      <DailyPerformance month={month} onMonthChange={setMonth} selectedDate={selectedDay} onDateChange={setSelectedDay} goals={dailyGoals} employees={employees} imports={imports} onDailyImport={acceptDailyImport}/>
      <GoalAlerts month={month} onMonthChange={setMonth} selectedDate={selectedDay} onDateChange={setSelectedDay} goals={dailyGoals} employees={employees} imports={imports} importsReady={importsReady} onImports={setImports}/>
    </>}
    history={<>
      <PerformanceHistory month={month} imports={imports} goals={dailyGoals} employees={employees}/>
      <MonthlySummary month={month} onMonthChange={setMonth} imports={imports} goals={goals} employees={employees}/>
    </>}
  /></div>;
}
