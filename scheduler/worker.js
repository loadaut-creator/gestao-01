export default {
 async scheduled(_controller,env){
  const response=await fetch('https://muralindiana.online/api/integrations/powerbi/schedule',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),
   headers:{Authorization:`Bearer ${env.POWERBI_SCHEDULER_TOKEN}`,'User-Agent':'Visao308-Sales-Scheduler'},
  });
  if(!response.ok)throw Error(`schedule_http_${response.status}`);
 },
};
