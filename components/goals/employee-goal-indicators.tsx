import type {ReactNode} from "react";
import type {employeeGoalProgress} from "@/lib/goals/employee-progress";
import type {GoalMetric} from "@/lib/goals/model";

function metricValue(value: number, metric: GoalMetric, remaining = false) {
  if (metric === "clients") return value.toLocaleString("pt-BR", {maximumFractionDigits: 2});
  if (metric === "clientPremium") {
    return value.toLocaleString("pt-BR", {maximumFractionDigits: 2}) + (remaining ? " p.p." : "%");
  }
  return value.toLocaleString("pt-BR", {style: "currency", currency: "BRL"});
}

type Props = {
  indicators: ReturnType<typeof employeeGoalProgress>;
  registeredTargets?: Partial<Record<GoalMetric, number | null>>;
  periodTargets?: Partial<Record<GoalMetric, number>>;
  loadingSales: boolean;
  renderEdit?: (indicator: ReturnType<typeof employeeGoalProgress>[number]) => ReactNode;
};

export function EmployeeGoalIndicators({indicators, registeredTargets, periodTargets, loadingSales, renderEdit}: Props) {
  return <div className="employee-metric-goals">
    {indicators.map(indicator => (
      <article className="employee-metric-goal" key={indicator.key} aria-label={`Meta de ${indicator.label}`}>
        <h3>{indicator.label}</h3>
        <p className="form-help">{periodTargets?.[indicator.key] != null ? "Meta manual do período" : registeredTargets?.[indicator.key] != null ? "Meta registrada do dia" : "Referência atual"}</p>
        <div className="daily-goal-stats">
          <div><span>Meta</span><strong>{metricValue(indicator.target, indicator.key)}</strong></div>
          <div><span>Realizado no dia</span><strong>{loadingSales || indicator.actual === null ? "—" : metricValue(indicator.actual, indicator.key)}</strong></div>
          <div><span>Falta para a meta</span><strong>{loadingSales || indicator.remaining === null ? "—" : metricValue(indicator.remaining, indicator.key, true)}</strong></div>
        </div>
        <progress max={100} value={Math.min(100, Math.max(0, indicator.percent ?? 0))} aria-label={`Atingimento da meta de ${indicator.label}`}/>
        <p className="form-help">{loadingSales ? "Carregando vendas…" : indicator.percent === null ? "Sem dado deste indicador na última coleta do dia." : indicator.remaining === 0 ? "Meta atingida!" : `${indicator.percent.toLocaleString("pt-BR", {maximumFractionDigits: 1})}% da meta atingida.`}</p>
        {renderEdit?.(indicator)}
      </article>
    ))}
  </div>;
}
