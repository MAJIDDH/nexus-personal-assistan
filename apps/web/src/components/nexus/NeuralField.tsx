import { useEffect, useId, useRef, useState } from 'react';

export type AssistantState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'executing' | 'error';
export const STATE_LABELS: Record<AssistantState, string> = {
  idle: 'نکسوس آماده است', listening: 'آمادهٔ دریافت متن', thinking: 'در حال فکر کردن',
  speaking: 'در حال نمایش پاسخ', executing: 'در حال اجرای فرمان تأییدشده', error: 'ارتباط نیاز به بررسی دارد',
};

export function NexusRobot({ state = 'idle', onEngage }: { state?: AssistantState; onEngage: () => void }) {
  const id = useId().replace(/:/g, '');
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let visible = true;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => { setPaused(!visible || document.hidden); setReduced(media.matches); };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
    if (root.current) observer.observe(root.current);
    document.addEventListener('visibilitychange', update); media.addEventListener('change', update); update();
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); media.removeEventListener('change', update); };
  }, []);
  return <div ref={root} className="neural-presence robot-presence" data-neural-state={state} data-paused={paused} data-motion={reduced ? 'reduced' : 'full'}>
    <button type="button" className="core-engage" aria-label="ارتباط با نکسوس" onClick={onEngage}>
      <svg viewBox="0 0 440 520" data-core-renderer="svg-robot" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-silver`} x1="0" y1="0" x2=".8" y2="1"><stop stopColor="#fff"/><stop offset=".25" stopColor="#b9c9ea"/><stop offset=".48" stopColor="#f0f8ff"/><stop offset=".76" stopColor="#6c8db7"/><stop offset="1" stopColor="#c3e7ff"/></linearGradient>
          <linearGradient id={`${id}-side`}><stop stopColor="#243d60"/><stop offset=".4" stopColor="#bed5f5"/><stop offset=".68" stopColor="#f1faff"/><stop offset="1" stopColor="#29496d"/></linearGradient>
          <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f4fbff"/><stop offset=".32" stopColor="#b5cce9"/><stop offset=".66" stopColor="#5c82aa"/><stop offset="1" stopColor="#e7f8ff"/></linearGradient>
          <linearGradient id={`${id}-glass`} x1="0" y1="0" x2=".6" y2="1"><stop stopColor="#22344c"/><stop offset=".3" stopColor="#030b17"/><stop offset=".8" stopColor="#06121f"/><stop offset="1" stopColor="#1d4962"/></linearGradient>
          <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#e8f6ff" stopOpacity=".38"/><stop offset="1" stopColor="#d9f7ff" stopOpacity="0"/></linearGradient>
          <radialGradient id={`${id}-halo`}><stop stopColor="#31b7ff" stopOpacity=".3"/><stop offset="1" stopColor="#008bff" stopOpacity="0"/></radialGradient>
          <radialGradient id={`${id}-platform`}><stop stopColor="#c7ffff"/><stop offset=".15" stopColor="#33d4ff" stopOpacity=".75"/><stop offset=".55" stopColor="#0378d4" stopOpacity=".2"/><stop offset="1" stopColor="#0287ce" stopOpacity="0"/></radialGradient>
          <filter id={`${id}-led`} x="-60%" y="-70%" width="220%" height="240%"><feGaussianBlur stdDeviation="3"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <ellipse cx="220" cy="260" rx="193" ry="214" fill={`url(#${id}-halo)`}/>
        <g className="hologram-platform">
          <ellipse cx="220" cy="467" rx="210" ry="40" fill={`url(#${id}-platform)`}/>
          {[196,166,139,112,85].map((r,i)=><ellipse key={r} cx="220" cy="467" rx={r} ry={r*.19} fill="none" stroke={i%2?'#168fee':'#52d3ff'} strokeWidth={i===3?2:.8} opacity={.25+i*.12}/>)}
          <ellipse cx="220" cy="467" rx="155" ry="29" fill="none" stroke="#32bbff" strokeWidth="3" strokeDasharray="13 28" className="platform-dashes"/>
          <ellipse cx="220" cy="467" rx="72" ry="12" fill="#32caff" opacity=".12"/><ellipse cx="220" cy="468" rx="46" ry="6" fill="#74ecff" opacity=".5"/>
          <path d="M194 425L207 466H233L246 425" fill={`url(#${id}-shine)`} opacity=".5"/>
        </g>
        <g className="robot-float">
          <g className="robot-head">
            <ellipse cx="220" cy="88" rx="51" ry="14" fill="#395479" stroke="#c9e6ff" strokeWidth="4"/>
            <path d="M208 77L220 58L232 77M220 58V45" fill="none" stroke="#499fdb" strokeWidth="1.3"/>
            <circle cx="220" cy="45" r="4" fill="#95f7ff" filter={`url(#${id}-led)`}/>
            <rect x="85" y="159" width="27" height="91" rx="14" fill={`url(#${id}-side)`} stroke="#7bcaff" strokeWidth="2"/>
            <rect x="328" y="159" width="27" height="91" rx="14" fill={`url(#${id}-side)`} stroke="#7bcaff" strokeWidth="2"/>
            <path d="M220 78C147 78 98 126 96 198C93 269 127 302 220 302C313 302 347 269 344 198C342 126 293 78 220 78Z" fill={`url(#${id}-silver)`} stroke="#b3dfff" strokeWidth="2"/>
            <path d="M116 168C130 118 169 96 207 92M258 99C291 113 314 133 326 166" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="5" strokeLinecap="round"/>
            <path d="M220 130C193 130 181 119 153 136C126 153 114 179 116 219C118 267 145 284 220 284C295 284 322 267 324 219C326 179 314 153 287 136C259 119 247 130 220 130Z" fill="#17335a" stroke="#3ea5fa" strokeWidth="4"/>
            <path d="M220 136C190 135 181 126 155 142C132 156 123 182 124 218C125 258 148 276 220 276C292 276 315 258 316 218C317 182 308 156 285 142C259 126 250 135 220 136Z" fill={`url(#${id}-glass)`} stroke="#6ad5ff" strokeOpacity=".7" strokeWidth="1.5"/>
            <path d="M141 170C157 143 185 140 220 146C252 141 279 142 296 166C253 154 207 181 145 198Z" fill={`url(#${id}-shine)`} opacity=".44"/>
            <g className="robot-eyes" fill="none" stroke="#7cffff" strokeWidth="8" strokeLinecap="round" filter={`url(#${id}-led)`}>
              <path className="eye-left" d="M159 218C162 193 184 190 192 215"/><path className="eye-right" d="M247 215C255 190 277 193 280 218"/>
            </g>
            <path className="robot-mouth" d="M207 246Q220 253 233 246" fill="none" stroke="#54dfff" strokeWidth="2.5" strokeLinecap="round" opacity=".6"/>
            <path d="M125 266C149 289 293 292 315 265" fill="none" stroke="#7be7ff" strokeWidth="2" opacity=".75"/>
          </g>
          <g className="robot-body">
            <ellipse cx="220" cy="305" rx="58" ry="12" fill="#17314d" stroke="#6dcaff"/>
            <path d="M139 323C119 325 118 362 137 392L151 402L161 345Z" fill={`url(#${id}-side)`} stroke="#75bbeb" strokeWidth="1.5"/>
            <path d="M301 323C321 325 322 362 303 392L289 402L279 345Z" fill={`url(#${id}-side)`} stroke="#75bbeb" strokeWidth="1.5"/>
            <path d="M142 339L151 382M298 339L289 382" stroke="#163a5e" strokeWidth="7" strokeLinecap="round"/>
            <path d="M162 307C177 300 263 300 278 307C293 317 282 380 263 407C249 431 191 431 177 407C158 380 147 317 162 307Z" fill={`url(#${id}-body)`} stroke="#c1e9ff" strokeWidth="2"/>
            <path d="M161 315L180 358L193 392Q220 406 247 392L260 358L279 315" fill="none" stroke="#71d8ff" strokeWidth="2.5" filter={`url(#${id}-led)`}/>
            <path d="M184 318Q220 303 256 318L246 344Q220 364 194 344Z" fill="#153250" stroke="#8ec6ed" strokeWidth="1.5"/>
            <path className="chest-emblem" d="M208 341V321L231 341V321" stroke="#92ffff" strokeWidth="4" fill="none" strokeLinejoin="round" filter={`url(#${id}-led)`}/>
            <path d="M180 326L187 343M260 326L253 343" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".6"/>
            <path d="M201 406Q220 398 239 406L236 418Q220 426 204 418Z" fill="#b7ebff" stroke="#387ba4"/>
            <path className="robot-thruster" d="M206 428L220 456L234 428" fill={`url(#${id}-shine)`} stroke="#6eeaff" strokeWidth="1"/>
          </g>
        </g>
      </svg>
    </button>
    <p className="core-state" role="status"><span/>{STATE_LABELS[state]}</p>
  </div>;
}
