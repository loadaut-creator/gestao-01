"use client";

import {useEffect, useState} from "react";
import type {ImportRecord} from "@/lib/bi/model";
import {cloud} from "@/lib/cloud/client";
import {scopeEmployeeImports} from "@/lib/cloud/employee-scope";
import {periodGoalTargets, type DailyGoal} from "@/lib/goals/daily";
import {loadDailyGoals, subscribeToDailyGoals} from "@/lib/goals/daily-repository";
import {employeeGoalProgress, employeeMetricTargets} from "@/lib/goals/employee-progress";
import {GOAL_SECTORS, sectorGoalMetrics, type MonthlyGoal} from "@/lib/goals/model";
import {employeeDailyMetricBases} from "@/lib/goals/performance";
import {useGoalSnapshots} from "@/lib/goals/use-snapshots";
import {useBusinessDay} from "@/lib/sales/use-business-day";
import {isSalesRole, type Employee} from "@/lib/team/model";
import {TeamDatePicker} from "../team/team-date-picker";
import {EmployeeGoalIndicators} from "./employee-goal-indicators";
import {SellerGoalEdit} from "./seller-goal-edit";
import {GoalPanelBody, GoalPanelToggle} from "./goals-layout";
import {sectorPanelId, type GoalPanelId} from "@/lib/goals/layout";

type Props = {
  date: string;
  onDateChange: (date: string) => void;
  record: ImportRecord | null;
  importsReady: boolean;
  employees: Employee[];
  goals: MonthlyGoal[];
};

export function DailySellerPanels({date, onDateChange, record, importsReady, employees, goals}: Props) {
  const today = useBusinessDay();
  const {snapshots, loading, error} = useGoalSnapshots(date, date);
  const snapshot = snapshots.find(item => item.date === date);
  const [overrides, setOverrides] = useState<DailyGoal[]>([]);
  useEffect(() => {
    const read = () => setOverrides(loadDailyGoals());
    queueMicrotask(read);
    return subscribeToDailyGoals(read);
  }, []);

  const activeSellers = employees
    .filter(person => person.status === "ativo" && isSalesRole(person.role))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const roster = snapshot ? {[date]: snapshot.rows.map(row => row.employee)} : {};
  const selectedMonth = date.slice(0, 7);
  const monthlyGoals = goals.filter(goal => goal.month === selectedMonth);
  const canEdit = cloud.session.role === "admin";

  return <section aria-labelledby="daily-sector-title">
    <div className="daily-performance-heading">
      <div>
        <h2 id="daily-sector-title">Metas diárias por vendedor</h2>
        <p>Selecione o dia e abra o painel do vendedor para consultar seus indicadores.</p>
        {canEdit && <p className="form-help">As metas manuais valem para todos os dias do mês selecionado.</p>}
      </div>
      <label className="form-field">
        <span>Dia dos resultados</span>
        <TeamDatePicker label="Dia dos resultados" heading="Metas diárias por vendedor" value={date} onChange={onDateChange}/>
      </label>
    </div>
    <p className="form-help" role="status">
      {!importsReady ? "Carregando vendas…" : record
        ? `Última coleta de ${date.split("-").reverse().join("/")} às ${new Intl.DateTimeFormat("pt-BR", {timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit"}).format(new Date(record.importedAt))} (Brasília)`
        : "Nenhuma coleta diária salva para esta data."}
    </p>
    {error && <p role="alert">{error}</p>}
    <div className="daily-seller-panels">
      {GOAL_SECTORS.map(sector => {
        const sellers = activeSellers.filter(person => person.sector === sector);
        const panelId = `daily-${sectorPanelId(sector)}` as GoalPanelId;
        return <section key={sector} className="panel goal-sector-card" aria-label={`Metas diárias de ${sector}`}>
          <div className="goal-sector-heading">
            <div><h3>{sector}</h3><span className="goal-employee-count">{sellers.length} {sellers.length === 1 ? "vendedor ativo" : "vendedores ativos"}</span></div>
            <GoalPanelToggle id={panelId} title={`Metas diárias de ${sector}`}/>
          </div>
          <GoalPanelBody id={panelId}>
            {!sellers.length && <p className="form-help">Nenhum vendedor ativo neste setor.</p>}
            {sellers.map(seller => {
              const registered = snapshot?.rows.find(row => row.employee.id === seller.id);
              const base = date === today ? employeeDailyMetricBases(monthlyGoals, employees, seller)[0] : undefined;
              const manual = !snapshot ? overrides.find(goal => "date" in goal && goal.employeeId === seller.id && goal.date === date) : undefined;
              const periodTargets = periodGoalTargets(overrides, seller.id, date);
              const targets = {...employeeMetricTargets(registered?.targets, {...base?.targets, ...(manual ? {sale: manual.target} : {})}, date === today), ...periodTargets};
              const sales = record ? scopeEmployeeImports([record], seller.id, employees, roster) : [];
              const indicators = employeeGoalProgress(sales, date, targets);
              const missingMetrics = sectorGoalMetrics(sector).filter(metric => !indicators.some(indicator => indicator.key === metric.key));

              return <details className="daily-seller-panel" key={seller.id}>
                <summary>{seller.name}</summary>
                {loading ? <p className="form-help" role="status">{error ? "Metas do dia indisponíveis." : "Carregando metas…"}</p>
                  : <>
                    {indicators.length > 0 && <EmployeeGoalIndicators indicators={indicators} registeredTargets={registered?.targets} periodTargets={periodTargets} loadingSales={!importsReady}
                      renderEdit={canEdit ? indicator => <SellerGoalEdit key={selectedMonth} month={selectedMonth}
                        employeeId={seller.id} metric={indicator.key} label={indicator.label} target={indicator.target}/> : undefined}/>}
                    {canEdit && missingMetrics.map(metric => <SellerGoalEdit key={selectedMonth + metric.key} month={selectedMonth}
                      employeeId={seller.id} metric={metric.key} label={metric.label} target={null}/>)}
                    {!canEdit && !indicators.length && <p className="form-help">Nenhuma meta disponível para este vendedor nesta data.</p>}
                  </>}
              </details>;
            })}
          </GoalPanelBody>
        </section>;
      })}
    </div>
  </section>;
}
