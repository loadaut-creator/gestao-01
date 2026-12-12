export function validPowerBiReportUrl(value:string) {
 try {const url=new URL(value);return value.length<=2048&&url.protocol==='https:'&&url.hostname==='app.powerbi.com'&&!url.username&&!url.password&&!url.port&&!url.hash&&(/^\/groups\/[^/]+\/reports\/[a-f0-9-]{36}(?:\/[^/]+)?\/?$/i.test(url.pathname)||url.pathname==='/view');}catch{return false;}
}
