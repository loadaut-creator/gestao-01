import { DAILY_SALES_COLUMNS, dailySalesValue } from '@/lib/bi/presentation';
import type { NormalizedRow } from '@/lib/bi/model';

/** The same values and order in both layouts; mobile cards keep every indicator readable. */
export function OtherSalesGroup({rows}:{rows:NormalizedRow[]}){
  if(!rows.length)return null;
  const total=rows.reduce((sum,row)=>sum+row.sale,0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  return <details className="other-sales-group"><summary><span><strong>Outros</strong><small>{rows.length} {rows.length===1?'registro selecionado':'registros selecionados'} · ver detalhes</small></span><strong><small>Venda de Outros</small>{total}</strong></summary><SalesRows rows={rows} label="Detalhes das vendas de Outros"/></details>;
}
export function SalesRows({ rows, label,otherRows=[] }: { rows: NormalizedRow[]; label: string;otherRows?:NormalizedRow[] }) {
  return <div className="sales-rows">
    <div className="table-scroll sales-rows-desktop" tabIndex={0} role="region" aria-label={label}>
      <table className="imported-sales-table"><thead><tr>{DAILY_SALES_COLUMNS.map(({ key, label }) =>
        <th scope="col" className={key === 'seller' ? '' : 'numeric'} key={key}>{label}</th>
      )}</tr></thead><tbody>{rows.map((row,index) => <tr key={`${row.sourceRow}-${index}`}>{DAILY_SALES_COLUMNS.map(({ key }) =>
        <td className={key === 'seller' ? '' : 'numeric'} key={key}>{dailySalesValue(row, key)}</td>
      )}</tr>)}</tbody></table>
    </div>
    <ol className="sales-rows-mobile" aria-label={label}>{rows.map((row,index) => <li key={`${row.sourceRow}-${index}`}>
      <h3>{row.seller}</h3>
      <dl>{DAILY_SALES_COLUMNS.filter(column => column.key !== 'seller').map(({ key, label }) =>
        <div className={key === 'sale' ? 'seller-sale' : ''} key={key}><dt>{label}</dt><dd>{dailySalesValue(row, key)}</dd></div>
      )}</dl>
    </li>)}</ol>
    <OtherSalesGroup rows={otherRows}/>
  </div>;
}
