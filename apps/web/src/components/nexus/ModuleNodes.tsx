import { useEffect, useId, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { MODULES, type ModuleId } from '@/lib/modules';

const SATELLITES: { id: ModuleId; slot: string; description: string; path: string }[] = [
  {id:'agents',slot:'agents',description:'دستیارهای تخصصی',path:'M434 100C540 110 472 250 620 250'},
  {id:'memory',slot:'memory',description:'اطلاعات و ترجیحات شما',path:'M350 290C472 270 462 410 625 340'},
  {id:'assistant',slot:'gallery',description:'گفتگوی فارسی با نکسوس',path:'M378 505C510 535 525 403 635 375'},
  {id:'tasks',slot:'tasks',description:'برنامه\u200cریزی و پیگیری کارها',path:'M966 100C860 110 928 250 780 250'},
  {id:'calendar',slot:'ideas',description:'موعد واقعی وظایف',path:'M1050 290C928 270 938 410 775 340'},
  {id:'settings',slot:'instagram',description:'کنترل\u200cهای محلی',path:'M1022 505C890 535 875 403 765 375'},
];
export function ModuleNodes({ active, onOpen }: { active: ModuleId; onOpen: (id: ModuleId) => void }) {
  const root = useRef<HTMLElement>(null);
  const [geometry, setGeometry] = useState<{ width: number; height: number; paths: string[] } | null>(null);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => {
      const bounds = element.getBoundingClientRect();
      const robot = element.parentElement?.querySelector<SVGSVGElement>('[data-core-renderer="svg-robot"]');
      const matrix = robot?.getScreenCTM();
      if (!matrix || !bounds.width || !bounds.height) return;
      const anchors = [[105,200],[125,280],[165,370],[335,200],[315,280],[275,370]];
      const paths = SATELLITES.map((item,index) => {
        const button = element.querySelector(`.satellite-${item.slot}`)!;
        const rect = button.getBoundingClientRect();
        const left = index < 3;
        const start = {x:(left ? rect.right : rect.left)-bounds.left,y:rect.top+rect.height/2-bounds.top};
        const target = new DOMPoint(anchors[index][0],anchors[index][1]).matrixTransform(matrix);
        const end = {x:target.x-bounds.left,y:target.y-bounds.top};
        const dx=end.x-start.x;
        return `M${start.x} ${start.y}C${start.x+dx*.65} ${start.y} ${end.x-dx*.55} ${end.y} ${end.x} ${end.y}`;
      });
      setGeometry({width:bounds.width,height:bounds.height,paths});
    };
    const observer = new ResizeObserver(measure); observer.observe(element); measure();
    return () => observer.disconnect();
  }, []);
  const [hover, setHover] = useState<ModuleId | null>(null);
  const id = useId().replace(/:/g,'');
  return <nav ref={root} className="presence-modules" aria-label="ابزارهای پیرامون هسته">
    <svg className="neural-cables" viewBox={geometry ? `0 0 ${geometry.width} ${geometry.height}` : "0 0 1400 600"} preserveAspectRatio="none" aria-hidden="true">
      <defs><filter id={`${id}-glow`} x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="3"/></filter></defs>
      {SATELLITES.map((item,index)=><g key={item.id} className={`energy-link ${active===item.id?'is-active':''} ${hover===item.id?'is-hovered':''}`}>
        <path d={geometry?.paths[index] ?? item.path} className="cable-aura" filter={`url(#${id}-glow)`}/>
        <path d={geometry?.paths[index] ?? item.path} className="cable-strand"/><path d={geometry?.paths[index] ?? item.path} className="cable-strand cable-offset" transform={`translate(0 ${index%2?6:-6})`}/>
        <path d={geometry?.paths[index] ?? item.path} pathLength="100" className="cable-pulse" style={{animationDelay:`${-index*.7}s`}}/>
        <path d={geometry?.paths[index] ?? item.path} pathLength="100" className="cable-sparks" transform="translate(0 -11)" style={{animationDelay:`${-index*1.3}s`}}/>
      </g>)}
    </svg>
    {SATELLITES.map(item=>{
      const module=MODULES.find(m=>m.id===item.id)!;const Icon=module.icon;
      return <button key={item.id} type="button" className={`satellite satellite-${item.slot}`} aria-label={module.label} aria-expanded={item.id==='assistant'?undefined:active===item.id} aria-controls={item.id==='assistant'?undefined:"context-tool"}
        onMouseEnter={()=>setHover(item.id)} onMouseLeave={()=>setHover(null)} onFocus={()=>setHover(item.id)} onBlur={()=>setHover(null)} onClick={()=>onOpen(item.id)}>
        <span className="module-orb"><Icon size={29} aria-hidden="true"/></span><span className="module-copy"><strong>{module.label}</strong><small>{item.description}</small></span><ChevronRight className="module-chevron" size={20} aria-hidden="true"/>
      </button>;
    })}
  </nav>;
}
