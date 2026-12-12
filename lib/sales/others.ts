import {normalizeIdentifier} from '../bi/model';
export type OtherSeller={id:string;name:string};
export function assignableSeller(name:string) {
 const key=normalizeIdentifier(name);
 return Boolean(key)&&!['total','totais','total geral','grand total','subtotal','subtotais','(em branco)'].includes(key)
  &&!key.startsWith('filtros aplicados:')&&!key.startsWith('applied filters:')&&!key.startsWith('nao identificado no power bi');
}
