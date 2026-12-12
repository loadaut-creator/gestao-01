"use client";
import {useCallback,useEffect,useState} from 'react';
import {api,isCloud} from '../cloud/client';
import type {GoalSnapshot} from './snapshot';
import {historyDates} from './history';
const EVENT='visao308:goal-snapshots-changed';
export function notifySnapshotChanged(){window.dispatchEvent(new Event(EVENT));}
export function useGoalSnapshots(start:string,end:string) {
 const [state,setState]=useState<{key:string;rows:GoalSnapshot[]}>({key:'',rows:[]}),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const refresh=useCallback(()=>setRevision(value=>value+1),[]),key=`${start}:${end}`;
 useEffect(()=>{
  if(!isCloud())return;
  try{historyDates(start,end);}catch{return;}
  let active=true,pending=false;
  const read=async(force=false)=>{if(pending||(!force&&document.hidden))return;pending=true;try{
   const rows=await api<GoalSnapshot[]>(`goal-snapshots?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`);
   if(active){setState({key,rows});setError('');}
  }catch{if(active)setError('Não foi possível consultar as metas históricas. Apenas registros já confirmados serão exibidos.');}finally{pending=false;}};
  const changed=()=>void read(true),focus=()=>void read(),timer=window.setInterval(focus,60000);
  void read(true);window.addEventListener(EVENT,changed);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
  return()=>{active=false;clearInterval(timer);window.removeEventListener(EVENT,changed);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[start,end,key,revision]);
 return {snapshots:state.key===key?state.rows:[],loading:isCloud()&&state.key!==key,error,refresh};
}
