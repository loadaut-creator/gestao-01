"use client";
import {protectedDailyImportIds,retainLatestDailyImports,isPreviousMonthImport,previousMonthKey} from '@/lib/bi/retention';

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, FileSpreadsheet, Save, Trash2, UploadCloud } from "lucide-react";
import { loadEmployees, subscribeToEmployeeChanges } from "@/lib/team/repository";
import type { Employee } from "@/lib/team/model";
import { EMPTY_MAPPING, importPeriodLabel, findEmployeeForSeller, mappingErrors, normalizeIdentifier, settingsErrors, suggestMapping, suggestSellerRoles, validateRows, type ImportRecord, type ImportSettings, type Mapping } from "@/lib/bi/model";
import { parseBiFile, type ParsedTable } from "@/lib/bi/parser";
import { deleteImport, subscribeToImports, saveImport, deleteImports, deletePreviousMonthImports } from "@/lib/bi/repository";
import { sumSales, validSalesEntries } from "@/lib/sales/dashboard";

import {UnmatchedSellers} from "./unmatched-sellers";
import {assignableSeller} from "@/lib/sales/others";
import {useOtherSellers} from "@/lib/sales/others-repository";
import {api,cloud,isCloud} from "@/lib/cloud/client";
import { ImportDayPicker } from "./day-picker";
import {DailySalesRefresh} from './daily-sales-refresh';
import {PowerBIReportLink} from './report-link';
import {validPowerBiReportUrl} from '@/lib/bi/report-link';

type Step = 1 | 2 | 3;
const STEPS = ["Arquivo", "Validação", "Confirmação"];
const currency = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const dateTime = (value: string) => new Date(value).toLocaleString("pt-BR");

function ImportFlow({ employees, sourceUrl, onSaved }: { employees: Employee[]; sourceUrl:string; onSaved: (record: ImportRecord) => void }) {
  const others=useOtherSellers();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>(1);
  const [file, setFile] = useState<File | null>(null);
  const [table, setTable] = useState<ParsedTable | null>(null);
  const [mapping, setMapping] = useState<Mapping>(EMPTY_MAPPING);
  const [displayColumns, setDisplayColumns] = useState<string[]>([]);
  const [settings, setSettings] = useState<ImportSettings>({ periodKind: "day", reference: "" });
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const inputId = 'bi-day-file';
  const titleId = 'bi-day-flow-title';

  const mapProblems = table ? mappingErrors(mapping, table.columns) : [];
  const periodProblems = settingsErrors(settings);
  const linkedIds = useMemo(() => {
    const sellerIndex = table?.columns.indexOf(mapping.seller) ?? -1;
    if (!table || sellerIndex < 0) return new Set<string>();
    return new Set(table.rows.map((row) => row[sellerIndex] ?? "").filter((seller) => findEmployeeForSeller(seller, employees)).map(normalizeIdentifier));
  }, [table, mapping.seller, employees]);
  const sellerRoles = useMemo(() => table ? suggestSellerRoles(table, mapping.seller, employees) : {}, [table, mapping.seller, employees]);
  const checks = useMemo(() => table && mapProblems.length === 0 ? validateRows(table, mapping, excluded, linkedIds) : [], [table, mapping, excluded, linkedIds, mapProblems.length]);
  const included = checks.filter((item) => item.record);
  const invalid = checks.filter((item) => item.errors.length);
  const unmatched = checks.filter((item) => item.record && item.warnings.includes("Vendedor sem vínculo cadastrado na Equipe."));
  const blankSales = checks.filter((item) => item.record?.saleWasBlank);
  const totalSale = included.reduce((sum, item) => sum + (item.record?.sale ?? 0), 0);
  const sellersTotal = sumSales(validSalesEntries([{ records: included.map(item => item.record!) }], employees,others));
  const sellerColumn = table?.columns.indexOf(mapping.seller) ?? -1;
  const sellers = useMemo(() => {
    if (!table || sellerColumn < 0) return [];
    const seen = new Set<string>();
    return table.rows.map((row) => (row[sellerColumn] ?? "").trim()).filter((name) => {
      const key = normalizeIdentifier(name);
      if (!assignableSeller(name) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [table, sellerColumn]);
  const sellerMatches = sellers.map(name => ({name, employee:findEmployeeForSeller(name,employees)}));
  const unknownSellers = sellerMatches.filter(item=>!item.employee);
  const ineligibleSellers = sellerMatches.filter(item=>item.employee && !sellerRoles[normalizeIdentifier(item.name)]);

  async function receiveFile(selected: File | null) {
    if (!selected) return;
    setBusy(true); setNotice(null); setStep(1); setFile(null); setTable(null); setExcluded(new Set());
    try {
      const parsed = await parseBiFile(selected);
      const suggestedMapping = suggestMapping(parsed.columns);
      setFile(selected); setTable(parsed); setMapping(suggestedMapping);
      setDisplayColumns([suggestedMapping.seller,suggestedMapping.sale,suggestedMapping.ticket,suggestedMapping.genSim,suggestedMapping.mp,suggestedMapping.clients,suggestedMapping.clientPremium].filter(column=>column&&parsed.columns.includes(column)));
    } catch (error) {
      setNotice({ type: "error", message: error instanceof Error ? error.message : "Não foi possível ler o arquivo." });
      if (inputRef.current) inputRef.current.value = "";
    } finally { setBusy(false); }
  }

  function toggleExcluded(sourceRow: number) {
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(sourceRow)) next.delete(sourceRow); else next.add(sourceRow);
      return next;
    });
  }

  function toggleDisplayColumn(column: string) {
    if (column === "Venda Un") return;
    setDisplayColumns((current) => current.includes(column) ? current.filter((item) => item !== column) : [...current, column]);
  }

  function advance() {
    setNotice(null);
    if (step === 1) {
      if (!table || !file) { setNotice({ type: "error", message: "Selecione um arquivo válido." }); return; }
      if (periodProblems.length) { setNotice({ type: "error", message: periodProblems[0] }); return; }
      if (!displayColumns.length) { setNotice({ type: "error", message: "Selecione ao menos uma coluna para exibir na tela Início." }); return; }
      if (mapProblems.length) { setNotice({ type: "error", message: `Colunas obrigatórias não reconhecidas: ${mapProblems.join(" ")}` }); return; }
      setStep(2);
    } else if (step === 2) {
      if (invalid.length) { setNotice({ type: "error", message: "Corrija ou exclua as linhas inválidas antes de continuar." }); return; }
      if (!included.length) { setNotice({ type: "error", message: "Inclua pelo menos uma linha válida." }); return; }
      setStep(3);
    }
  }

  async function confirm() {
    if (!file || !table || mapProblems.length || periodProblems.length || invalid.length || !included.length || !displayColumns.length) return;
    setBusy(true); setNotice(null);
    const record: ImportRecord = {
      id: crypto.randomUUID(), importedAt: new Date().toISOString(), fileName: file.name,
      ...(validPowerBiReportUrl(sourceUrl)?{powerBiUrl:sourceUrl}:{}),
      fileType: file.name.toLowerCase().endsWith(".xlsx") ? "xlsx" : "csv", sheetName: table.sheetName,
      periodKind: "day", reference: settings.reference,
      rowCount: included.length, totalSale, mapping, columns: table.columns, displayColumns: table.columns.filter((column) => displayColumns.includes(column)), sellerRoles,
      records: included.map((item) => item.record!),
    };
    try {
      await saveImport(record);
      onSaved(record);
      setNotice({ type: "success", message: `Importação concluída: ${record.rowCount} linhas salvas.` });
      setFile(null); setTable(null); setMapping(EMPTY_MAPPING); setDisplayColumns([]); setExcluded(new Set()); setStep(1);
      if (inputRef.current) inputRef.current.value = "";
    } catch (error) {
      setNotice({ type: "error", message: error instanceof Error ? error.message : "Não foi possível salvar a importação. Tente novamente." });
    } finally { setBusy(false); }
  }

  return <section className={`panel bi-flow${step > 1 ? " bi-flow-expanded" : ""}`} aria-labelledby={titleId}>
      <div className="bi-flow-head"><h2 id={titleId}>Importação venda diária</h2><span className="bi-step-counter">Etapa {step} de 3</span></div>
      <ol className="bi-steps" aria-label="Etapas da importação">{STEPS.map((label, index) => <li key={label} className={index + 1 === step ? "current" : index + 1 < step ? "done" : ""} aria-current={index + 1 === step ? "step" : undefined}><span>{index + 1 < step ? <CheckCircle2 size={16}/> : index + 1}</span>{label}</li>)}</ol>
      {notice && <div className={`team-notice ${notice.type}`} role="status" aria-live="polite">{notice.type === "error" ? <AlertCircle size={18}/> : <CheckCircle2 size={18}/>}<span>{notice.message}</span></div>}

      {step === 1 && <div className="bi-stage">
        <label className="bi-upload" htmlFor={inputId} aria-label="Importar arquivo de venda diária"><span className="bi-upload-button"><UploadCloud size={25} aria-hidden="true"/></span>{file && <strong>{file.name}</strong>}{file && table && <span>{file.name.split(".").pop()?.toUpperCase()} · {table.columns.length} colunas{table.sheetName ? ` · Aba ${table.sheetName}` : ""}</span>}<input id={inputId} ref={inputRef} type="file" accept=".csv,.xlsx" onChange={(event) => receiveFile(event.target.files?.[0] ?? null)} disabled={busy}/></label>
        {file && table && <div className="bi-column-panel"><div><h3>Colunas exibidas na tela Início</h3><p>Marque as colunas que deseja ver na tabela única de vendas diárias. A escolha será aplicada após confirmar a importação.</p></div><div className="bi-column-options">{table.columns.map((column) => <label key={column}><input type="checkbox" checked={displayColumns.includes(column)} onChange={() => toggleDisplayColumn(column)} disabled={column === "Venda Un"}/><span>{column}{column === "Venda Un" ? " (não utilizada)" : ""}</span></label>)}</div><span className="bi-column-count">{displayColumns.length} de {table.columns.length} colunas selecionadas</span></div>}
        {file && table && <div className="bi-sellers-panel"><div className="bi-sellers-heading"><div><h3>Conferência dos vendedores</h3><p>{sellerMatches.length - unknownSellers.length} nomes vinculados à Equipe. Destes, {Object.keys(sellerRoles).length} são colaboradores ativos de Balcão, Perfumaria ou Caixa e entram nos totais de venda.</p></div><span>{sellers.length} nomes no arquivo</span></div>{unknownSellers.length > 0 && <details className="bi-unknown-sellers"><summary>{unknownSellers.length} nomes sem correspondência na Equipe</summary><p>Podem ser vendedores de outras lojas, canais de venda ou nomes diferentes do cadastro. Confira o nome, a matrícula ou o identificador BI na Equipe. Use as opções abaixo para cadastrar, vincular ou selecionar os nomes que devem somar em Outros.</p><div>{unknownSellers.map(({name}) => <span key={normalizeIdentifier(name)}>{name}</span>)}</div></details>}{ineligibleSellers.length > 0 && <details className="bi-unknown-sellers"><summary>{ineligibleSellers.length} cadastrados fora dos totais de venda</summary><div>{ineligibleSellers.map(({name,employee}) => <span key={normalizeIdentifier(name)}>{name} · {employee?.status === "inativo" ? "Inativo" : "Cargo fora dos setores de venda"}</span>)}</div></details>}</div>}

        <div className="bi-period"><h3>Dia de referência</h3><div className="bi-period-controls"><div className="form-field"><label htmlFor="bi-day-reference">Data</label><ImportDayPicker value={settings.reference} onChange={reference=>setSettings({periodKind:"day",reference})}/></div></div></div>
      </div>}

      {step === 2 && table && <div className="bi-stage"><div className="bi-section-heading"><h3>Validação e prévia</h3><p>Linhas com erro precisam ser excluídas ou corrigidas no arquivo antes da confirmação. Vendedores sem vínculo são apenas sinalizados.</p></div><div className="bi-validation-summary"><div><span>Válidas</span><strong>{included.length}</strong></div><div><span>Com erro</span><strong>{invalid.length}</strong></div><div><span>Sem vínculo</span><strong>{unmatched.length}</strong></div><div><span>Excluídas</span><strong>{excluded.size}</strong></div></div>{blankSales.length > 0 && <p className="bi-preview-note">{blankSales.length} {blankSales.length === 1 ? "linha com Venda vazia será mantida" : "linhas com Venda vazia serão mantidas"} com Totais de R$ 0,00.</p>}{invalid.length > 0 && <div className="bi-issue-list"><h4>Inconsistências</h4>{invalid.slice(0, 40).map((item) => <div key={item.sourceRow}><span>Linha {item.sourceRow}: {item.errors.join(" ")}</span><button type="button" onClick={() => toggleExcluded(item.sourceRow)}>Excluir linha</button></div>)}{invalid.length > 40 && <p>Há mais {invalid.length - 40} linhas com erro. Corrija o arquivo e selecione-o novamente.</p>}</div>}<p className="bi-preview-note">Prévia das primeiras 20 linhas. “Venda” corresponde ao valor vendido até o momento.</p><div className="table-scroll" role="region" tabIndex={0} aria-label="Prévia da importação"><table className="bi-preview-table"><thead><tr><th scope="col">Incluir</th><th scope="col">Linha</th><th scope="col">Vendedor</th><th scope="col">Totais</th><th scope="col">Clientes</th><th scope="col">Ticket médio</th><th scope="col">Gen/Sim</th><th scope="col">MP</th><th scope="col">Validação</th></tr></thead><tbody>{checks.slice(0, 20).map((item) => { const row = table.rows[item.sourceRow - 2]; const get = (key: keyof Mapping) => row[table.columns.indexOf(mapping[key])] ?? ""; return <tr key={item.sourceRow} className={excluded.has(item.sourceRow) ? "excluded" : ""}><td><input type="checkbox" checked={!excluded.has(item.sourceRow)} onChange={() => toggleExcluded(item.sourceRow)} aria-label={`Incluir linha ${item.sourceRow}`}/></td><td>{item.sourceRow}</td><th scope="row">{get("seller") || "—"}</th><td>{item.record ? currency(item.record.sale) : get("sale") || "—"}</td><td>{get("clients") || "—"}</td><td>{get("ticket") || "—"}</td><td>{get("genSim") || "—"}</td><td>{get("mp") || "—"}</td><td>{excluded.has(item.sourceRow) ? "Excluída" : item.errors.length ? <span className="bi-error-text">{item.errors.join(" ")}</span> : item.warnings.length ? <span className="bi-warning-text">{item.warnings.join(" ")}</span> : "Válida"}</td></tr>; })}</tbody></table></div><p className="table-scroll-hint">Deslize para ver todas as colunas →</p></div>}

      {step === 3 && file && table && <div className="bi-stage"><div className="bi-section-heading"><h3>Confirme a importação</h3><p>Os registros ficarão disponíveis no histórico e nos painéis de vendas.</p></div><dl className="bi-confirm-grid"><div><dt>Arquivo</dt><dd>{file.name}</dd></div><div><dt>Referência</dt><dd>{importPeriodLabel(settings)}</dd></div><div><dt>Linhas válidas</dt><dd>{included.length}</dd></div><div><dt>Linhas excluídas</dt><dd>{excluded.size}</dd></div><div><dt>Vendas vazias como R$ 0,00</dt><dd>{blankSales.length}</dd></div><div><dt>Vendedores com cargo definido</dt><dd>{Object.keys(sellerRoles).length}</dd></div><div><dt>Vendedores sem vínculo</dt><dd>{unmatched.length}</dd></div><div><dt>Total de vendas</dt><dd>{currency(sellersTotal)}</dd></div><div><dt>Colunas na tela Início</dt><dd>{displayColumns.join(", ")}</dd></div></dl>{blankSales.length === included.length && included.length > 0 && <p className="imported-sales-warning" role="alert">Todas as linhas estão com Venda vazia. O total será R$ 0,00. Confira o arquivo e a coluna selecionada antes de salvar.</p>}<p className="bi-confirm-note">Confira se linhas de totalização ou canais de venda devem ser excluídas. O sistema não presume que todos os valores da coluna “Vendedor” são pessoas.</p></div>}

      <DailySalesRefresh/>
      {file&&table&&<details className="bi-name-management"><summary>Organizar nomes sem correspondência e Outros</summary><UnmatchedSellers names={[...unknownSellers,...ineligibleSellers].map(item=>item.name)} employees={employees}/></details>}
      <div className="bi-flow-actions">{step > 1 && <button type="button" className="button button-neutral" onClick={() => { setStep((step - 1) as Step); setNotice(null); }} disabled={busy}><ChevronLeft size={17}/> Voltar</button>}{step < 3 ? <button type="button" className="button button-primary" onClick={advance} disabled={busy}>Continuar <ChevronRight size={17}/></button> : <button type="button" className="button button-primary" onClick={confirm} disabled={busy}><Save size={17}/>{busy ? "Salvando…" : "Salvar informações do arquivo"}</button>}</div>
    </section>;
}

const HISTORY_PAGE_SIZE = 10;

export function ImportPage() {
  const [dayReportUrl,setDayReportUrl]=useState('');
  useEffect(()=>{if(isCloud()&&cloud.session.role==='admin')void api<{url:string}>('integrations/powerbi/source').then(source=>setDayReportUrl(source.url)).catch(()=>{});},[]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [history, setHistory] = useState<ImportRecord[]>([]);
  const [historyPage, setHistoryPage] = useState(0);
  const historyPageCount = Math.max(1, Math.ceil(history.length / HISTORY_PAGE_SIZE));
  const currentHistoryPage = Math.min(historyPage, historyPageCount - 1);
  const historyOffset = currentHistoryPage * HISTORY_PAGE_SIZE;
  const visibleHistory = history.slice(historyOffset, historyOffset + HISTORY_PAGE_SIZE);
  const [notice, setNotice] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const others=useOtherSellers();
  const [selection,setSelection]=useState<Set<string>>(new Set());
  const canDelete=!isCloud()||cloud.session.role==="admin";
  const protectedIds=protectedDailyImportIds(history);
  const previousMonth=previousMonthKey();
  const previousMonthImports=history.filter(item=>isPreviousMonthImport(item,previousMonth));
  const previousMonthLabel=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',month:'long',year:'numeric'}).format(new Date(`${previousMonth}-01T12:00:00Z`));
  const selectedIds=history.filter(item=>selection.has(item.id)&&!protectedIds.has(item.id)).map(item=>item.id);
  const selectAll=()=>setSelection(new Set(history.filter(item=>!protectedIds.has(item.id)).slice(0,100).map(item=>item.id)));
  const pendingNames=[...new Set(history.flatMap(record=>record.records.map(row=>row.seller)))].filter(name=>{const person=findEmployeeForSeller(name,employees);return assignableSeller(name)&&(!person||person.status!=="ativo"||person.role==="Outro");});
  async function removeSelected(){
    if(!selectedIds.length||deleting||!window.confirm(`Excluir as ${selectedIds.length} importações selecionadas? Essa ação remove os dados de venda desses arquivos e não pode ser desfeita.`))return;
    setDeleting(true);setNotice(null);try{await deleteImports(selectedIds);setHistory(current=>current.filter(item=>!selectedIds.includes(item.id)));setSelection(new Set());setNotice({type:"success",message:`${selectedIds.length} importações excluídas.`});}catch{setNotice({type:"error",message:"Não foi possível excluir as selecionadas. Atualize o histórico e confira antes de tentar novamente."});}finally{setDeleting(false);}
  }
  async function removePreviousMonth(){
    if(!previousMonthImports.length||deleting)return;
    const count=previousMonthImports.length;
    if(!window.confirm(`Apagar ${count} ${count===1?'importação':'importações'} de vendas de ${previousMonthLabel}? As vendas desses arquivos serão excluídas do histórico e dos painéis. Esta ação não pode ser desfeita.`))return;
    setDeleting(true);setNotice(null);
    try{
      const ids=previousMonthImports.map(item=>item.id);
      await deletePreviousMonthImports(previousMonth,ids);
      setHistory(current=>current.filter(item=>!ids.includes(item.id)));
      setSelection(new Set());
      setNotice({type:'success',message:`${count} ${count===1?'importação removida':'importações removidas'} de ${previousMonthLabel}.`});
    }catch(error){setNotice({type:'error',message:error instanceof Error?error.message:'Não foi possível apagar as vendas do mês anterior.'});}
    finally{setDeleting(false);}
  }

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try { setEmployees(loadEmployees()); }
      catch { setNotice({ type: "error", message: "Alguns dados locais não puderam ser lidos." }); }
    });
    const stopImports = subscribeToImports(setHistory, () => setNotice({ type: "error", message: "Não foi possível carregar o histórico local." }));
    const unsubscribe = subscribeToEmployeeChanges(setEmployees);
    return () => { active = false; unsubscribe(); stopImports(); };
  }, []);

  async function removeImport(record: ImportRecord) {
    if (!window.confirm(`Excluir a importação de ${record.fileName} (${importPeriodLabel(record)})?`)) return;
    setDeleting(true); setNotice(null);
    try {
      await deleteImport(record.id);
      setHistory((current) => current.filter((item) => item.id !== record.id));
      setNotice({ type: "success", message: "Registro excluído do histórico." });
    } catch {
      setNotice({ type: "error", message: "Não foi possível excluir o registro." });
    } finally { setDeleting(false); }
  }

  return <div className="bi-page">
    <details className="panel bi-name-management"><summary>Nomes sem correspondência e grupo Outros</summary><UnmatchedSellers names={pendingNames} employees={employees}/></details>
    <div className="bi-flow-grid">
      <ImportFlow sourceUrl={dayReportUrl} employees={employees} onSaved={(record) => setHistory((current) => retainLatestDailyImports([record, ...current.filter((item) => item.id !== record.id)]))}/>
    </div>
    {notice && <div className={`team-notice ${notice.type}`} role="status">{notice.type === "error" ? <AlertCircle size={18}/> : <CheckCircle2 size={18}/>}<span>{notice.message}</span></div>}
    <section className="panel bi-history" aria-labelledby="bi-history-title"><div className="panel-heading"><div><span className="panel-kicker">REGISTROS</span><h2 id="bi-history-title">Histórico de importações</h2><p>Mantemos somente a última importação de cada dia. Novas coletas substituem a anterior da mesma data.</p></div></div>{canDelete&&history.length>0&&<><div className="bi-bulk-actions"><button type="button" className="button button-neutral" disabled={deleting||!history.some(item=>!protectedIds.has(item.id))} onClick={selectAll}>Selecionar até 100 do histórico</button><button type="button" className="button button-neutral" disabled={deleting||!selectedIds.length} onClick={()=>setSelection(new Set())}>Limpar seleção</button><button type="button" className="button button-danger" disabled={deleting||!selectedIds.length} onClick={()=>void removeSelected()}><Trash2 size={16}/>Excluir selecionadas ({selectedIds.length})</button></div><div className="bi-bulk-actions"><span className="form-help">{previousMonthImports.length} {previousMonthImports.length===1?'importação':'importações'} de {previousMonthLabel}, pela data de referência. Períodos que atravessam meses ficam fora.</span><button type="button" className="button button-danger" disabled={deleting||!previousMonthImports.length} onClick={()=>void removePreviousMonth()}><Trash2 size={16}/>Apagar vendas de {previousMonthLabel}</button></div></>}{history.length ? <div className="table-scroll" role="region" tabIndex={0} aria-label="Histórico de importações"><table className="bi-history-table"><thead><tr>{canDelete&&<th scope="col">Selecionar</th>}<th scope="col">Importado em</th><th scope="col">Tipo</th><th scope="col">Arquivo</th><th scope="col">Referência</th><th scope="col">Linhas</th><th scope="col">Totais</th><th scope="col">Excluir</th></tr></thead><tbody>{visibleHistory.map((item) => <tr key={item.id}>{canDelete&&<td><input type="checkbox" aria-label={`Selecionar ${item.fileName} de ${importPeriodLabel(item)} importado em ${dateTime(item.importedAt)}`} checked={selection.has(item.id)&&!protectedIds.has(item.id)} disabled={deleting||protectedIds.has(item.id)} onChange={event=>{const checked=event.target.checked;setSelection(current=>{const next=new Set(current);if(checked&&!protectedIds.has(item.id)&&next.size<100)next.add(item.id);else next.delete(item.id);return next;});}}/></td>}<td>{dateTime(item.importedAt)}</td><td>{item.periodKind === "day" ? "Diária" : "Período"}</td><th scope="row">{item.fileName}<PowerBIReportLink url={item.powerBiUrl||(item.periodKind==="day"?dayReportUrl:undefined)} label={item.powerBiUrl?"Abrir relatório no Power BI":"Abrir BI (link atual)"}/></th><td>{importPeriodLabel(item)}</td><td>{item.rowCount}</td><td>{currency(sumSales(validSalesEntries([item], employees,others)))}</td><td>{protectedIds.has(item.id)?<span className="form-help" title="A última importação desta data não pode ser apagada individualmente.">Protegida</span>:<button type="button" className="bi-delete-import" onClick={() => removeImport(item)} disabled={deleting||!canDelete} aria-label={`Excluir importação ${item.fileName} de ${importPeriodLabel(item)}`} title="Excluir registro"><Trash2 size={16} aria-hidden="true"/></button>}</td></tr>)}</tbody></table></div> : <div className="bi-history-empty"><FileSpreadsheet size={24}/><strong>Nenhuma importação confirmada</strong><p>O histórico aparecerá aqui depois da confirmação.</p></div>}
      {historyPageCount > 1 && (
        <nav className="bi-history-pagination" aria-label="Paginação do histórico de importações">
          <span role="status">
            {historyOffset + 1}–{historyOffset + visibleHistory.length} de {history.length} registros
          </span>
          <div>
            <button type="button" className="button button-neutral" disabled={currentHistoryPage === 0}
              onClick={() => setHistoryPage(currentHistoryPage - 1)}>Anterior</button>
            <button type="button" className="button button-neutral" disabled={currentHistoryPage === historyPageCount - 1}
              onClick={() => setHistoryPage(currentHistoryPage + 1)}>Próxima</button>
          </div>
        </nav>
      )}
    </section>
  </div>;
}
