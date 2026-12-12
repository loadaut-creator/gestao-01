import {ExternalLink} from 'lucide-react';
import {validPowerBiReportUrl} from '@/lib/bi/report-link';
export function PowerBIReportLink({url,label='Abrir relatório no Power BI'}:{url?:string;label?:string}) {
 if(!url||!validPowerBiReportUrl(url))return null;
 return <a className="bi-report-link" href={url} target="_blank" rel="noopener noreferrer">{label}<ExternalLink size={15} aria-hidden="true"/><span className="sr-only"> (abre em nova aba)</span></a>;
}
