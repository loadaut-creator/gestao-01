import type { ImportRecord } from "../bi/model";
import { findEmployeeForSeller } from "../bi/model";
import type { Employee } from "../team/model";
import {latestPeriodImports} from '../bi/periods';
export function scopeEmployeeImports(imports:ImportRecord[],employeeId:string,employees:Employee[],registered:Record<string,Employee[]>={}):ImportRecord[] {
 const employee=employees.find(item=>item.id===employeeId&&item.status==="ativo");
 if(!employee)return [];
 return latestPeriodImports(imports).flatMap(record=>{
  const people=record.periodKind==='day'?(registered[record.reference]??employees):employees;
  const records=record.records.filter(row=>findEmployeeForSeller(row.seller,people)?.id===employeeId);
  if(!records.length)return [];
  // Do not expose global totals, row counts or seller-role dictionaries.
  const {sellerRoles:ignored,...metadata}=record;void ignored;
  return [{...metadata,records,rowCount:records.length,totalSale:records.reduce((total,row)=>total+row.sale,0)}];
 });
}
