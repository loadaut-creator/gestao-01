"use client";
import type {Campaign,RankingMapping} from '@/lib/campaigns/model';

export function RankingColumns({columns,mapping,metric,onChange}:{columns:string[];mapping:RankingMapping;metric:Campaign['metric'];onChange:(mapping:RankingMapping)=>void}) {
 const field=(key:keyof RankingMapping,label:string,optional=false)=><label className={`form-field${optional?' campaign-field-wide':''}`}>
  <span>{label}</span><select className="form-control" value={mapping[key]||''} onChange={event=>onChange({...mapping,[key]:event.target.value})}>
   <option value="">{optional?'Sem filtro por coluna de cargo':'Selecione'}</option>
   {mapping[key]&&!columns.includes(mapping[key]!)&&<option value={mapping[key]}>{mapping[key]} — não encontrada</option>}
   {columns.map(column=><option key={column} value={column}>{column}</option>)}
  </select>{optional&&<span className="form-help">Cargos em células mescladas ou vazias seguem o último cargo informado.</span>}
 </label>;
 return <div className="campaign-form-grid">
  {field('seller','Coluna com o vendedor')}
  {field('value',`Coluna com ${metric==='money'?'valor vendido':'quantidade'}`)}
  {field('group','Coluna com cargo ou setor',true)}
 </div>;
}
