import { useCallback, useRef, useState } from 'react';
import { NexusRobot, type AssistantState } from './components/nexus/NeuralField';
import { ModuleNodes } from './components/nexus/ModuleNodes';
import { NavRail, TopBar, ContextPanel, CommandBar } from './components/nexus/Shell';
import { MemorySessionProvider } from './components/nexus/MemorySession';
import type { ModuleId } from './lib/modules';

export default function App() {
  const [chatRequest,setChatRequest]=useState(0);
  const [active, setActive] = useState<ModuleId>('assistant');
  const [state, setState] = useState<AssistantState>('idle');
  const input = useRef<HTMLInputElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const open = useCallback((id: ModuleId) => { origin.current = document.activeElement as HTMLElement; setActive(id); if(id==='assistant')setChatRequest(n=>n+1); }, []);
  const close = useCallback(() => { setActive('assistant'); requestAnimationFrame(()=>origin.current?.focus()); }, []);
  return <MemorySessionProvider><main className="presence-shell" dir="rtl">
    <div className="presence-top"><TopBar onSettings={()=>open('settings')} onSearch={()=>input.current?.focus()}/><NavRail active={active} onSelect={open}/></div>
    <section className="presence-stage" aria-label="حضور نکسوس">
      <NexusRobot state={state} onEngage={()=>input.current?.focus()}/>
      <ModuleNodes active={active} onOpen={open}/>
    </section>
    <CommandBar chatRequest={chatRequest} onStateChange={setState} inputRef={input} onOpenMemory={()=>open('memory')}/>
    {active !== 'assistant' && <ContextPanel onSelectModule={open} active={active} onClose={close} onOpenMemory={()=>open('memory')}/>}
  </main></MemorySessionProvider>;
}
