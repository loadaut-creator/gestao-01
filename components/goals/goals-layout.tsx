"use client";
import {createContext,useContext,useEffect,useState,useCallback,type ReactNode,type Dispatch,type SetStateAction} from 'react';
import {ChevronDown,ChevronUp} from 'lucide-react';
import {Tabs} from 'radix-ui';
import {cloud} from '@/lib/cloud/client';
import {defaultGoalsLayout,parseGoalsLayout,goalsLayoutKey,goalHashDestination,revealGoalsHash,type GoalsLayout as GoalsLayoutState,type GoalPanelId,type GoalTab} from '@/lib/goals/layout';

const Context=createContext<{layout:GoalsLayoutState;setPanel:(id:GoalPanelId,next:SetStateAction<boolean>)=>void}|null>(null);
export function usePanelCollapsed(id:GoalPanelId):[boolean,Dispatch<SetStateAction<boolean>>] {
 const context=useContext(Context),[fallback,setFallback]=useState(defaultGoalsLayout().collapsed[id]??false);
 return context?[context.layout.collapsed[id]??false,next=>context.setPanel(id,next)]:[fallback,setFallback];
}
export function GoalPanelToggle({id,title}:{id:GoalPanelId;title:string}) {
 const [collapsed,setCollapsed]=usePanelCollapsed(id);
 return <button type="button" className="button button-neutral" aria-label={`${collapsed?'Expandir':'Recolher'} ${title}`} aria-expanded={!collapsed} aria-controls={`goal-panel-${id}-content`} onClick={()=>setCollapsed(value=>!value)}>{collapsed?<ChevronDown size={16} aria-hidden="true"/>:<ChevronUp size={16} aria-hidden="true"/>}{collapsed?'Expandir painel':'Recolher painel'}</button>;
}
export function GoalPanelBody({id,children}:{id:GoalPanelId;children:ReactNode}) {
 const [collapsed]=usePanelCollapsed(id);
 return <div id={`goal-panel-${id}-content`} hidden={collapsed}>{children}</div>;
}
function scrollToHash(){const id=decodeURIComponent(window.location.hash.slice(1));requestAnimationFrame(()=>requestAnimationFrame(()=>{const target=document.getElementById(id);if(target){target.scrollIntoView({block:'start'});target.focus({preventScroll:true});}}));}
export function GoalsLayout({month,onMonthChange,planning,daily,history}:{month:string;onMonthChange:(value:string)=>void;planning:ReactNode;daily:ReactNode;history:ReactNode}) {
 const key=goalsLayoutKey(cloud.session),[layout,setLayout]=useState<GoalsLayoutState>(defaultGoalsLayout),[loadedKey,setLoadedKey]=useState(''),[storageError,setStorageError]=useState(false);
 useEffect(()=>{
  let active=true;
  queueMicrotask(()=>{if(!active)return;let saved=defaultGoalsLayout();try{const raw=localStorage.getItem(key);if(raw)saved=parseGoalsLayout(JSON.parse(raw));}catch{ /* Invalid or blocked preferences never block sales. */ }
   setLayout(revealGoalsHash(saved,window.location.hash));setLoadedKey(key);if(goalHashDestination(window.location.hash))scrollToHash();
  });return()=>{active=false;};
 },[key]);
 useEffect(()=>{if(loadedKey!==key)return;try{localStorage.setItem(key,JSON.stringify(layout));queueMicrotask(()=>setStorageError(false));}catch{queueMicrotask(()=>setStorageError(true));}},[layout,key,loadedKey]);
 useEffect(()=>{
  const reveal=()=>{if(!goalHashDestination(window.location.hash))return;setLayout(current=>revealGoalsHash(current,window.location.hash));scrollToHash();};
  const follow=(event:MouseEvent)=>{if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const link=event.target instanceof Element?event.target.closest('a[href]') as HTMLAnchorElement|null:null;if(!link||link.target==='_blank')return;const url=new URL(link.href,window.location.href);if(url.origin!==location.origin||url.pathname!==location.pathname||!goalHashDestination(url.hash))return;event.preventDefault();if(location.hash!==url.hash)window.history.pushState(null,'',url.hash);reveal();};
  window.addEventListener('hashchange',reveal);document.addEventListener('click',follow);
  return()=>{window.removeEventListener('hashchange',reveal);document.removeEventListener('click',follow);};
 },[]);
 const setPanel=useCallback((id:GoalPanelId,next:SetStateAction<boolean>)=>setLayout(current=>({...current,collapsed:{...current.collapsed,[id]:typeof next==='function'?next(current.collapsed[id]??false):next}})),[]);
 const clearHash=()=>{if(goalHashDestination(window.location.hash))window.history.replaceState(null,'',window.location.pathname+window.location.search);};
 const changeTab=(tab:string)=>{clearHash();setLayout(current=>({...current,tab:tab as GoalTab}));};
 if(loadedKey!==key)return <section className="panel" role="status">Carregando sua visualização de Metas…</section>;
 return <Context.Provider value={{layout,setPanel}}><Tabs.Root className="goals-layout" value={layout.tab} onValueChange={changeTab}>
  <div className="panel goals-view-toolbar"><label className="form-field"><span>Mês das metas</span><input className="form-control" type="month" value={month} onChange={event=>{if(event.target.value)onMonthChange(event.target.value);}}/></label><p className="form-help">Aba e painéis são lembrados para seu usuário neste navegador.</p><button type="button" className="button button-neutral" onClick={()=>{clearHash();setLayout(defaultGoalsLayout());}}>Restaurar visualização</button></div>
  {storageError&&<p className="form-help" role="status">Este navegador não permitiu guardar a preferência. A visualização atual continua disponível.</p>}
  <Tabs.List className="goals-tabs-list" aria-label="Áreas de Metas"><Tabs.Trigger className="goals-tab-trigger" value="daily">Metas do dia</Tabs.Trigger><Tabs.Trigger className="goals-tab-trigger" value="planning">Planejamento</Tabs.Trigger><Tabs.Trigger className="goals-tab-trigger" value="history">Histórico e resumo</Tabs.Trigger></Tabs.List>
  <Tabs.Content className="goals-tab-content" value="planning" forceMount hidden={layout.tab!=='planning'}>{planning}</Tabs.Content>
  <Tabs.Content className="goals-tab-content" value="daily" forceMount hidden={layout.tab!=='daily'}>{daily}</Tabs.Content>
  <Tabs.Content className="goals-tab-content" value="history" forceMount hidden={layout.tab!=='history'}>{history}</Tabs.Content>
 </Tabs.Root></Context.Provider>;
}
