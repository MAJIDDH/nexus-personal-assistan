import {createContext,useCallback,useContext,useState,type ReactNode} from 'react';
import type {ChatMessage} from '@/lib/chat';
type Restored={id:string;messages:ChatMessage[]};
type Session={key:string;unlock:(key:string)=>void;enabled:boolean;setEnabled:(value:boolean)=>void;snapshot:ChatMessage[];setSnapshot:(value:ChatMessage[])=>void;restored:Restored|null;restore:(value:Restored)=>void};
const Context=createContext<Session|null>(null);
export function MemorySessionProvider({children}:{children:ReactNode}){
 const[key,setKey]=useState(''),[enabled,setEnabled]=useState(false),[snapshot,setSnapshot]=useState<ChatMessage[]>([]),[restored,setRestored]=useState<Restored|null>(null);
 const unlock=useCallback((value:string)=>{setKey(value);setEnabled(false);setSnapshot([]);setRestored(null)},[]);
 return <Context.Provider value={{key,unlock,enabled,setEnabled,snapshot,setSnapshot,restored,restore:setRestored}}>{children}</Context.Provider>;
}
export function useMemorySession(){const value=useContext(Context);if(!value)throw new Error('Memory session provider is required');return value;}
