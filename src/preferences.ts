import { useEffect, useState } from 'react';
import {restorePreferences,type Preferences} from './settings';
export type {Preferences} from './settings';
export function usePreferences() {
  const [value,setValue]=useState<Preferences>(()=>{
    try{return restorePreferences(localStorage.getItem('protocol-archive-v1'));}catch{return restorePreferences(null);}
  });
  useEffect(()=>{try { localStorage.setItem('protocol-archive-v1',JSON.stringify(value)); } catch { /* Storage can be disabled. */ }},[value]);
  function update<K extends keyof Preferences>(key: K, next: Preferences[K]) {
    setValue(previous=>({...previous,[key]:next}));
  }
  return [value,update] as const;
}