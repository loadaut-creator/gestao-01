import {useEffect,useState} from 'react';
import {cloud,isCloud,saveCloud} from '../cloud/client';
import type {OtherSeller} from './others';
const key='visao308:sales-others:v1',event='visao308:sales-others-changed';
export function loadOtherSellers():OtherSeller[]{return isCloud()?cloud.data.salesOthers:JSON.parse(localStorage.getItem(key)||'[]');}
export async function saveOtherSellers(rows:OtherSeller[]){
 if(isCloud())await saveCloud('salesOthers',rows);else localStorage.setItem(key,JSON.stringify(rows));
 window.dispatchEvent(new Event(event));
}
export function useOtherSellers(){
 const [rows,setRows]=useState<OtherSeller[]>([]);
 useEffect(()=>{const refresh=()=>setRows(loadOtherSellers());queueMicrotask(refresh);window.addEventListener(event,refresh);const storage=(e:StorageEvent)=>{if(e.key===key||e.key===null)refresh();};window.addEventListener('storage',storage);return()=>{window.removeEventListener(event,refresh);window.removeEventListener('storage',storage);};},[]);
 return rows;
}
