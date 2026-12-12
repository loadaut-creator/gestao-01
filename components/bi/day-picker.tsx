"use client";

import { useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { DayPicker } from "react-day-picker";
import { ptBR } from "date-fns/locale";
import "react-day-picker/style.css";
import { Dialog as CalendarDialog } from "radix-ui";

const fromIso = (value: string) => value ? new Date(`${value}T12:00:00`) : undefined;
const iso = (date?: Date) => date ? `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}` : "";

export function ImportDayPicker({ value, onChange }: { value:string; onChange:(value:string)=>void }) {
  const [open,setOpen] = useState(false);
  const [draft,setDraft] = useState<Date>();
  return <CalendarDialog.Root open={open} onOpenChange={next=>{setOpen(next);if(next)setDraft(fromIso(value));}}>
    <CalendarDialog.Trigger asChild><button id="bi-day-reference" type="button" className="form-control team-date-trigger bi-range-trigger" aria-label="Selecionar dia da importação"><CalendarDays size={20} aria-hidden="true"/><span>{fromIso(value)?.toLocaleDateString("pt-BR") ?? "Selecione uma data"}</span></button></CalendarDialog.Trigger>
    <CalendarDialog.Portal><CalendarDialog.Overlay className="bi-calendar-overlay"/><CalendarDialog.Content className="team-date-popover bi-range-popover" aria-describedby={undefined} aria-label="Calendário do dia">
      <div className="bi-range-header"><div className="bi-range-header-actions"><button type="button" aria-label="Fechar calendário" onClick={()=>setOpen(false)}><X size={20}/></button><button type="button" disabled={!draft} onClick={()=>{if(draft){onChange(iso(draft));setOpen(false);}}}>Aplicar</button></div><CalendarDialog.Title className="bi-calendar-title">DIA DA IMPORTAÇÃO</CalendarDialog.Title><strong>{draft?.toLocaleDateString("pt-BR",{day:"2-digit",month:"long",year:"numeric"}) ?? "Escolha uma data"}</strong></div>
      <p className="bi-range-hint">Selecione o dia coberto pela planilha.</p>
      <DayPicker mode="single" selected={draft} onSelect={setDraft} defaultMonth={fromIso(value) ?? new Date()} locale={ptBR} captionLayout="dropdown" navLayout="around" startMonth={new Date(2020,0,1)} endMonth={new Date(new Date().getFullYear()+2,11,1)} showOutsideDays labels={{labelNext:()=>"Próximo mês",labelPrevious:()=>"Mês anterior",labelMonthDropdown:()=>"Escolher mês",labelYearDropdown:()=>"Escolher ano"}}/>
      <div className="bi-range-footer"><button type="button" onClick={()=>setDraft(undefined)}>Limpar seleção</button><span>Uma data</span></div>
    </CalendarDialog.Content></CalendarDialog.Portal>
  </CalendarDialog.Root>;
}
