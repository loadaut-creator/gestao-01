import type {NormalizedRow} from './model';
import {percentageText} from './numbers';

export const DAILY_SALES_COLUMNS = [
  {key:'seller',label:'Vendedor'},
  {key:'sale',label:'Totais'},
  {key:'ticket',label:'Ticket médio'},
  {key:'genSim',label:'Gen/Sim'},
  {key:'mp',label:'MP'},
  {key:'clients',label:'Clientes'},
  {key:'clientPremium',label:'Cliente premium'},
] as const;

export function dailySalesValue(row:NormalizedRow,key:typeof DAILY_SALES_COLUMNS[number]['key']) {
  if(key==='seller')return row.seller;
  if(key==='clientPremium')return percentageText(row.clientPremium);
  const value=row[key];
  if(value==null)return '—';
  return key==='clients' ? new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(value)
    : new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value);
}
