import { settingsErrors } from "../bi/model";
import { z } from "zod";
import { validGoal } from "../goals/model";
import { campaignSchema } from "../campaigns/model";
import {dailyGoalKey,dailyGoalSchema} from "../goals/daily";
import {assignableSeller} from '../sales/others';
import {normalizeIdentifier} from '../bi/model';
import {validPowerBiReportUrl} from '../bi/report-link';

const text = z.string().max(500);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value);
export const employeeSchema = z.object({
  id: text.min(1), name: text.min(1), registration: text.min(1), role: z.enum(["Caixa","Balconista","Perfumista","Outro"]),
  jobTitle: text.optional(), sector: z.enum(["Caixa","Balcão","Perfumaria","Outro"]), status: z.enum(["ativo","inativo"]),
  biAliases:z.array(text.trim().min(1).refine(assignableSeller)).max(100).optional(),
  hiredAt: date, biIdentifier: text, createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
});
export const goalSchema = z.object({month:z.string(),sector:z.enum(["Balcão","Perfumaria","Caixa"]),metric:z.enum(["sale","clients","genSim","mp","ticket","clientPremium"]),target:z.number().finite(),days:z.number().int().min(1).max(31).optional()}).refine(validGoal,"Meta inválida.");
const optionalNumber = z.number().finite().nullable();
const rowSchema = z.object({sourceRow:z.number().int().min(2),seller:text.min(1),sellerUnidentified:z.boolean().optional(),sale:z.number().finite(),saleWasBlank:z.boolean(),clients:z.number().int().nonnegative().nullable(),ticket:optionalNumber,genSim:optionalNumber,mp:optionalNumber,date:z.string().nullable(),sector:text.nullable(),clientPremium:optionalNumber,raw:z.record(z.string(),z.string().max(10000))});
const mapping = z.object({seller:text,sale:text,clients:text,ticket:text,genSim:text,mp:text,date:text,sector:text,clientPremium:text});
export const importSchema = z.object({id:text.min(1), importedAt:z.string().datetime(),fileName:text.min(1),fileType:z.enum(["csv","xlsx"]),sheetName:text.optional(),powerBiUrl:z.string().refine(validPowerBiReportUrl).optional(),periodKind:z.enum(["day","month","range"]),reference:z.string(),endDate:date.optional(),rowCount:z.number().int().min(1).max(2000),totalSale:z.number().finite(),mapping,displayColumns:z.array(text).max(100),columns:z.array(text).max(100),records:z.array(rowSchema).min(1).max(2000)}).superRefine((value,ctx)=>{
  const referenceValid = settingsErrors(value).length === 0;
  if(!referenceValid || value.rowCount !== value.records.length || Math.abs(value.totalSale-value.records.reduce((sum,row)=>sum+row.sale,0))>0.02 || new Set(value.records.map(row=>row.sourceRow)).size!==value.records.length || value.records.some(row=>row.sellerUnidentified&&(row.seller!==`Não identificado no Power BI (linha ${row.sourceRow})`||!['','(em branco)'].includes((row.raw[value.mapping.seller]||'').trim().toLowerCase())))) ctx.addIssue({code:"custom",message:"Período, linhas ou total da importação inválidos."});
});
export const userSchema = z.object({email:z.string().email().transform(s=>s.toLowerCase()),role:z.enum(["admin","manager","viewer"]),active:z.boolean()});
export const templateSchema = z.object({id:text.min(1),name:text.min(1),columns:z.array(text).max(100),mapping,savedAt:z.string().datetime()});
export const otherSellerSchema=z.object({id:text.min(1),name:text.trim().min(1).refine(assignableSeller)}).strict().refine(value=>value.id===normalizeIdentifier(value.name));
export const resources = ["employees","goals","dailySectorGoals","templates","users","campaigns","dailyGoals","salesOthers"] as const;
export type Resource = typeof resources[number];
export function parseDocuments(resource:Resource, value:unknown) {
  const schema = {employees:employeeSchema,goals:goalSchema,dailySectorGoals:goalSchema,templates:templateSchema,users:userSchema,campaigns:campaignSchema,dailyGoals:dailyGoalSchema,salesOthers:otherSellerSchema}[resource];
  const data = z.array(schema).max(resource==="campaigns"?100:5000).parse(value);
  const key = (item:typeof data[number]) => "email" in item ? item.email : "id" in item ? item.id : "employeeId" in item ? dailyGoalKey(item) : `${item.month}:${item.sector}:${item.metric}`;
  if(new Set(data.map(key)).size !== data.length) throw new Error("Há registros repetidos.");
  if(resource === "employees") {
    const people = z.array(employeeSchema).parse(data);
    for(const field of ["registration","biIdentifier"] as const) {
      const values=people.map(item=>item[field].trim().toLocaleLowerCase("pt-BR")).filter(Boolean);
      if(new Set(values).size !== values.length) throw new Error("Matrícula ou identificador BI repetido.");
    }
    const aliasOwner=new Map<string,string>();
    for(const person of people)for(const value of [person.registration,person.biIdentifier,person.name,...(person.biAliases||[])]){
      if(!value)continue;const normalized=normalizeIdentifier(value),owner=aliasOwner.get(normalized);
      if(owner&&owner!==person.id&&people.some(p=>(p.biAliases||[]).some(a=>normalizeIdentifier(a)===normalized)))throw new Error('Identificador BI repetido em outro funcionário.');
      aliasOwner.set(normalized,person.id);
    }
  }
  return data.map(item=>({id:key(item),data:item}));
}
