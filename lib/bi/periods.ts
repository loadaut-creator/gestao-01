import type {ImportRecord} from './model';

// The period is the selection identity; a new snapshot must replace the older
// value without changing the employee's selected day or summing partials.
export function importPeriodKey(record:Pick<ImportRecord,'periodKind'|'reference'|'endDate'>) {
 return `${record.periodKind}:${record.reference}:${record.periodKind==='range'?record.endDate??record.reference:''}`;
}
export function latestPeriodImports(records:ImportRecord[]) {
 const seen=new Set<string>();
 return [...records].sort((a,b)=>b.importedAt.localeCompare(a.importedAt)||b.id.localeCompare(a.id)).filter(record=>{
  const key=importPeriodKey(record);if(seen.has(key))return false;seen.add(key);return true;
 });
}
export function selectedPeriodImport(records:ImportRecord[],selected:string) {
 const periods=latestPeriodImports(records);
 return periods.find(record=>importPeriodKey(record)===selected)??periods[0];
}
