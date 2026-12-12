export const GOAL_TABS=['planning','daily','history'] as const;
export type GoalTab=typeof GOAL_TABS[number];
export const GOAL_PANELS=['allocation','distribution','overrides','sector-balcao','sector-perfumaria','sector-caixa','setup-sector-balcao','setup-sector-perfumaria','setup-sector-caixa','daily-sector-balcao','daily-sector-perfumaria','daily-sector-caixa','alerts','daily-performance','history','monthly-summary'] as const;
export type GoalPanelId=typeof GOAL_PANELS[number];
export type GoalsLayout={version:1;tab:GoalTab;collapsed:Partial<Record<GoalPanelId,boolean>>};
export function defaultGoalsLayout():GoalsLayout{return {version:1,tab:'daily',collapsed:{overrides:true}};}
export function parseGoalsLayout(value:unknown):GoalsLayout {
 const fallback=defaultGoalsLayout();
 if(!value||typeof value!=='object'||Array.isArray(value))return fallback;
 const item=value as Record<string,unknown>;
 if(item.version!==1)return fallback;
 const collapsed={...fallback.collapsed};
 if(item.collapsed&&typeof item.collapsed==='object'&&!Array.isArray(item.collapsed))for(const id of GOAL_PANELS){const field=(item.collapsed as Record<string,unknown>)[id];if(typeof field==='boolean')collapsed[id]=field;}
 return {version:1,tab:GOAL_TABS.includes(item.tab as GoalTab)?item.tab as GoalTab:fallback.tab,collapsed};
}
export function goalsLayoutKey(session:{mode:string;employeeId?:string;username?:string;email?:string}) {
 return `visao308:goals-layout:v1:${encodeURIComponent(session.mode)}:${encodeURIComponent(session.employeeId??session.username?.toLowerCase()??session.email?.toLowerCase()??'local')}`;
}
export function sectorPanelId(sector:string):GoalPanelId{return sector==='Balcão'?'sector-balcao':sector==='Perfumaria'?'sector-perfumaria':'sector-caixa';}
export function goalHashDestination(hash:string):{tab:GoalTab;panel:GoalPanelId}|null {
 const destinations:Record<string,{tab:GoalTab;panel:GoalPanelId}>={'#goal-alerts-title':{tab:'daily',panel:'alerts'},'#daily-performance-title':{tab:'daily',panel:'daily-performance'},'#performance-history-title':{tab:'history',panel:'history'},'#snapshot-correction-title':{tab:'history',panel:'history'},'#monthly-performance-title':{tab:'history',panel:'monthly-summary'}};
 return Object.hasOwn(destinations,hash)?destinations[hash]:null;
}
export function revealGoalsHash(layout:GoalsLayout,hash:string):GoalsLayout {
 const destination=goalHashDestination(hash);
 return destination?{...layout,tab:destination.tab,collapsed:{...layout.collapsed,[destination.panel]:false}}:layout;
}
