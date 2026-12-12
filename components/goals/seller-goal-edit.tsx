"use client";

import {useState, type FormEvent} from "react";
import {saveDailyGoal} from "@/lib/goals/daily-repository";
import type {GoalMetric} from "@/lib/goals/model";

type Props = {
  month: string;
  employeeId: string;
  metric: GoalMetric;
  label: string;
  target: number | null;
};

export function SellerGoalEdit({month, employeeId, metric, label, target}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft === null || busy) return;
    setBusy(true);
    setError("");
    try {
      await saveDailyGoal({month, employeeId, metric, target: Number(draft), updatedAt: new Date().toISOString()});
      setDraft(null);
      setMessage("Meta diária salva para o mês.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a meta.");
    } finally {
      setBusy(false);
    }
  }

  const period = new Intl.DateTimeFormat("pt-BR", {month: "long", year: "numeric", timeZone: "UTC"}).format(new Date(`${month}-01T00:00:00Z`));
  return <div className="seller-goal-edit">
    {draft !== null ? <form onSubmit={save}>
      <p className="form-help">Este valor será a meta diária deste indicador para o vendedor em todos os dias de {period}.</p>
      <label className="form-field">
        <span>Novo valor de {label}{metric === "clientPremium" ? " (%)" : metric === "clients" ? "" : " (R$)"}</span>
        <input className="form-control" type="number" required min={metric === "clients" ? undefined : "0.01"}
          max={metric === "clientPremium" ? 100 : 1000000000} step={metric === "clients" ? "any" : "0.01"}
          value={draft} disabled={busy} onChange={event => setDraft(event.target.value)}/>
      </label>
      <div className="goal-panel-actions">
        <button type="submit" className="button button-primary" disabled={busy || !(Number(draft) > 0)}>{busy ? "Salvando…" : "Salvar meta do período"}</button>
        <button type="button" className="button button-neutral" disabled={busy} onClick={() => setDraft(null)}>Cancelar</button>
      </div>
    </form> : <button type="button" className="button button-neutral" aria-label={`Editar meta de ${label}`} onClick={() => {
      setMessage("");
      setError("");
      setDraft(target === null ? "" : String(target));
    }}>{target === null ? `Definir meta de ${label}` : "Editar meta"}</button>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="goal-success" role="status">{message}</p>}
  </div>;
}
