"use client";
import {useEffect,useState} from "react";
import {businessDate} from "./dashboard";

// Recheck after sleep/backgrounding as well as across midnight in an open tab.
export function useBusinessDay() {
  const [day,setDay]=useState(businessDate);
  useEffect(()=>{
    const refresh=()=>setDay(businessDate());
    const timer=window.setInterval(refresh,30000);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    return()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  return day;
}
