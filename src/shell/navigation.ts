import type {ComponentType} from 'react';
import {LabIconHome,LabIconIntake,LabIconSearch,LabIconWorksheet,LabIconReports,LabIconLibrary,LabIconDossier,LabIconShared,LabIconAssistant,LabIconSettings,type LabIconProps} from '../components/LabIcons';

export type NavGroup = 'work' | 'outputs' | 'team' | 'system';
export type RouteKey = 'overview'|'intake'|'samples'|'worksheet'|'reports'|'oos'|'library'|'shared'|'assistant'|'settings';
export interface NavItem { key: RouteKey; path: string; label: string; group: NavGroup; icon: ComponentType<LabIconProps>; adminOnly?: boolean; dock?: boolean; rail: boolean }

export const GROUP_LABELS: Record<NavGroup,string> = {work:'Work',outputs:'Outputs',team:'Team',system:'System'};

// Intake is not in the rail: "Log sample" is the top bar's primary action.
export const NAV_ITEMS: readonly NavItem[] = [
  {key:'overview',path:'/',label:'Overview',group:'work',icon:LabIconHome,dock:true,rail:true},
  {key:'intake',path:'/new',label:'Log sample',group:'work',icon:LabIconIntake,dock:true,rail:false},
  {key:'samples',path:'/samples',label:'Samples',group:'work',icon:LabIconSearch,dock:true,rail:true},
  {key:'worksheet',path:'/worksheet',label:'Worksheet',group:'work',icon:LabIconWorksheet,rail:true},
  {key:'reports',path:'/reports',label:'Results & Reports',group:'outputs',icon:LabIconReports,dock:true,rail:true},
  {key:'oos',path:'/oos',label:'OOS Maker',group:'outputs',icon:LabIconDossier,rail:true},
  {key:'library',path:'/library',label:'File Library',group:'outputs',icon:LabIconLibrary,rail:true},
  {key:'shared',path:'/shared',label:'Shared tools',group:'team',icon:LabIconShared,rail:true},
  {key:'assistant',path:'/assistant',label:'Smart Assistant',group:'team',icon:LabIconAssistant,rail:true},
  {key:'settings',path:'/settings',label:'Settings',group:'system',icon:LabIconSettings,adminOnly:true,rail:true},
];

export function routeKeyFor(pathname: string): RouteKey | null {
  if(pathname==='/')return 'overview';
  return NAV_ITEMS.find(item=>item.path!=='/'&&(pathname===item.path||pathname.startsWith(item.path+'/')))?.key??null;
}
