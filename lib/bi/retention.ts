import type {ImportRecord} from './model';

export function retainLatestDailyImports(records:ImportRecord[]) {
 const seen=new Set<string>();
 return [...records].sort((a,b)=>b.importedAt.localeCompare(a.importedAt)||b.id.localeCompare(a.id)).filter(record=>{
  if(record.periodKind!=='day')return true;
  if(seen.has(record.reference))return false;
  seen.add(record.reference);return true;
 });
}

export function protectedDailyImportIds(records:ImportRecord[]) {
 return new Set(retainLatestDailyImports(records).filter(record=>record.periodKind==='day').map(record=>record.id));
}

export function previousMonthKey(now=new Date()) {
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).formatToParts(now);
 const year=Number(parts.find(part=>part.type==='year')?.value),month=Number(parts.find(part=>part.type==='month')?.value);
 const previous=new Date(Date.UTC(year,month-2,1));
 return `${previous.getUTCFullYear()}-${String(previous.getUTCMonth()+1).padStart(2,'0')}`;
}

export function isPreviousMonthImport(record:Pick<ImportRecord,'reference'|'endDate'>,month:string) {
 return (record.reference===month||record.reference.startsWith(`${month}-`)) && (!record.endDate||record.endDate.startsWith(`${month}-`));
}
