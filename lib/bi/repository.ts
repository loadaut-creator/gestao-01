import { cloud, isCloud, api, saveCloud } from "../cloud/client";
import type { ImportRecord, MappingTemplate } from "./model";
import {retainLatestDailyImports,protectedDailyImportIds,isPreviousMonthImport,previousMonthKey} from './retention';

const DATABASE = "visao-comercial-bi";
const STORE = "imports";
const TEMPLATES_KEY = "visao-comercial:bi-mapping-templates:v1";
const IMPORTS_EVENT = "visao308:imports-changed";

export function notifyImportsChanged() {
  window.dispatchEvent(new Event(IMPORTS_EVENT));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(IMPORTS_EVENT);
    channel.postMessage("changed");
    channel.close();
  }
}

export function subscribeToImports(onChange: (records: ImportRecord[]) => void, onError: () => void) {
  let active = true;
  let revision = 0;
  const refresh = () => {
    const current = ++revision;
    listImports().then((records) => { if (active && current === revision) onChange(records); })
      .catch(() => { if (active && current === revision) onError(); });
  };
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(IMPORTS_EVENT) : null;
  if (channel) channel.onmessage = refresh;
  window.addEventListener(IMPORTS_EVENT, refresh);
  const refreshVisible=()=>{if(document.visibilityState==='visible')refresh();};
  const timer=isCloud()?window.setInterval(refreshVisible,60000):null;
  if(isCloud()){window.addEventListener('focus',refreshVisible);document.addEventListener('visibilitychange',refreshVisible);}
  refresh();
  return () => { active = false; channel?.close(); window.removeEventListener(IMPORTS_EVENT, refresh);if(timer!==null)window.clearInterval(timer);window.removeEventListener('focus',refreshVisible);document.removeEventListener('visibilitychange',refreshVisible); };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível abrir o histórico local."));
  });
}

export async function listLocalImports(): Promise<ImportRecord[]> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction=database.transaction(STORE,'readwrite'),store=transaction.objectStore(STORE);
      const request = store.getAll();
      let retained:ImportRecord[]=[];
      request.onsuccess = () => {
        retained=retainLatestDailyImports(request.result as ImportRecord[]);
        const keep=new Set(retained.map(record=>record.id));
        for(const record of request.result as ImportRecord[])if(!keep.has(record.id))store.delete(record.id);
      };
      transaction.oncomplete=()=>resolve(retained);
      transaction.onabort=()=>reject(transaction.error??new Error('Não foi possível atualizar o histórico local.'));
      request.onerror = () => reject(request.error ?? new Error("Não foi possível ler o histórico."));
    });
  } finally { database.close(); }
}

export async function listImports(): Promise<ImportRecord[]> {
  return isCloud() ? api<ImportRecord[]>("imports") : listLocalImports();
}

export async function saveImport(record: ImportRecord): Promise<void> {
  if (isCloud()) {
    const result = await api<{duplicate:boolean}>("imports", { method: "POST", body: JSON.stringify(record) });
    notifyImportsChanged();
    if(result.duplicate) throw new Error("Esta importação já estava salva na nuvem. O histórico foi atualizado sem duplicar os dados.");
    return;
  }
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const store=transaction.objectStore(STORE),request=store.getAll();
      let stale=false;
      request.onsuccess=()=>{
        const records=request.result as ImportRecord[];
        const retained=retainLatestDailyImports([...records.filter(item=>item.id!==record.id),record]);
        if(!retained.some(item=>item.id===record.id)){stale=true;transaction.abort();return;}
        store.add(record);
        const keep=new Set(retained.map(item=>item.id));
        for(const item of records)if(!keep.has(item.id))store.delete(item.id);
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Não foi possível salvar a importação."));
      transaction.onabort = () => reject(stale?new Error('Já existe uma importação mais recente para este dia.'):transaction.error ?? new Error("A importação foi cancelada."));
    });
    notifyImportsChanged();
  } finally { database.close(); }
}

export async function deleteImport(id: string): Promise<void> {
  return deleteImports([id]);
}

export async function deleteImports(ids:string[]):Promise<void>{
  if(!ids.length||ids.length>100||new Set(ids).size!==ids.length)throw Error('Selecione de 1 a 100 importações.');
  if(isCloud())await api('imports/bulk-delete',{method:'POST',body:JSON.stringify({ids})});
  else{
    const database=await openDatabase();
    try{await new Promise<void>((resolve,reject)=>{
      const transaction=database.transaction(STORE,'readwrite'),store=transaction.objectStore(STORE);
      let protectedRecord=false;
      const request=store.getAll();
      request.onsuccess=()=>{
        const protectedIds=protectedDailyImportIds(request.result as ImportRecord[]);
        if(ids.some(id=>protectedIds.has(id))){protectedRecord=true;transaction.abort();return;}
        for(const id of ids)store.delete(id);
      };
      transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);
      transaction.onabort=()=>reject(protectedRecord?new Error('A última importação de cada dia está protegida contra exclusão.'):transaction.error);
    });}finally{database.close();}
  }
  notifyImportsChanged();
}

export async function deletePreviousMonthImports(month:string,ids:string[]):Promise<void>{
  if(month!==previousMonthKey()||!ids.length||ids.length>500||new Set(ids).size!==ids.length)throw Error('Atualize o histórico e confira o mês anterior.');
  if(isCloud())await api('imports/previous-month',{method:'POST',body:JSON.stringify({month,ids,confirmation:`APAGAR ${month}`})});
  else{
    const database=await openDatabase();
    try{await new Promise<void>((resolve,reject)=>{
      const transaction=database.transaction(STORE,'readwrite'),store=transaction.objectStore(STORE);
      let changed=false;
      const request=store.getAll();
      request.onsuccess=()=>{
        const eligible=(request.result as ImportRecord[]).filter(item=>isPreviousMonthImport(item,month)).map(item=>item.id).sort();
        const selected=[...ids].sort();
        if(eligible.length!==selected.length||eligible.some((id,index)=>id!==selected[index])){changed=true;transaction.abort();return;}
        for(const id of ids)store.delete(id);
      };
      transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);
      transaction.onabort=()=>reject(changed?new Error('O histórico mudou. Atualize a página antes de excluir.'):transaction.error);
    });}finally{database.close();}
  }
  notifyImportsChanged();
}

export function loadTemplates(): MappingTemplate[] {
  if (isCloud()) return cloud.data.templates;
  const saved = localStorage.getItem(TEMPLATES_KEY);
  if (!saved) return [];
  const parsed: unknown = JSON.parse(saved);
  return Array.isArray(parsed) ? parsed as MappingTemplate[] : [];
}

export async function saveTemplate(template: MappingTemplate): Promise<MappingTemplate[]> {
  const next = [template, ...loadTemplates().filter((item) => item.name !== template.name)];
  if (isCloud()) await saveCloud("templates",next);
  else localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
  return next;
}
