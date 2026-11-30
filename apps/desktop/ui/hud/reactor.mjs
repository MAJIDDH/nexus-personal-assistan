import {FrameGate} from './bridge.mjs';
export class Reactor{
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:true});this.gate=new FrameGate();this.motion=matchMedia('(prefers-reduced-motion: reduce)');this.paused=false;this.state='idle';this.frames=0;this.size=0;this.frame=this.frame.bind(this);this.resize=new ResizeObserver(()=>this.prepare());this.resize.observe(canvas);this.motion.addEventListener('change',()=>this.gate.invalidate());document.addEventListener('visibilitychange',()=>this.gate.invalidate());requestAnimationFrame(this.frame);}
 prepare(){const w=this.canvas.clientWidth,h=this.canvas.clientHeight;const dpr=Math.min(devicePixelRatio||1,1.25);this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.w=w;this.h=h;this.dpr=dpr;this.size=Math.min(w,h);this.layers=[this.layer(0),this.layer(1),this.layer(2)];this.gate.invalidate();}
 layer(index){const s=640,c=document.createElement('canvas');c.width=c.height=s;const x=c.getContext('2d');x.translate(s/2,s/2);const r=[278,227,172][index];x.lineCap='butt';
  for(let i=0;i<120;i++){const a=i*Math.PI/60;const long=i%5===0;x.strokeStyle=long?'#70c6d3a0':'#356a7b8a';x.lineWidth=long?1.5:.7;x.beginPath();x.moveTo(Math.cos(a)*(r-5),Math.sin(a)*(r-5));x.lineTo(Math.cos(a)*(r+(long?7:1)),Math.sin(a)*(r+(long?7:1)));x.stroke();}
  const arcs=index===0?[[.08,.78],[1.04,1.76],[2.2,2.97],[3.38,4.12],[4.48,5.23],[5.51,6.05]]:index===1?[[.2,1.4],[1.66,2.7],[3.34,4.61],[4.92,5.98]]:[[0,1.14],[1.32,2.46],[2.64,3.78],[3.96,5.10],[5.28,6.08]];
  x.shadowBlur=7;x.shadowColor='#49c6df66';for(const [a,b]of arcs){x.strokeStyle=index===2?'#8be4ebc9':'#59b7cc99';x.lineWidth=index===2?8:3;x.beginPath();x.arc(0,0,r-12,a,b);x.stroke();x.shadowBlur=0;x.strokeStyle='#32637a77';x.lineWidth=1;x.beginPath();x.arc(0,0,r-24,a+.03,b-.03);x.stroke();}
  if(index===1){x.strokeStyle='#5bbbd04d';x.lineWidth=1;for(let i=0;i<12;i++){x.save();x.rotate(i*Math.PI/6);x.strokeRect(r-39,-5,12,10);x.restore();}}
  if(index===0){x.fillStyle='#548c9d';x.font='8px Consolas';for(let i=0;i<12;i++){x.save();x.rotate(i*Math.PI/6);x.translate(0,-r-15);x.fillText(String(i*30).padStart(3,'0'),-7,0);x.restore();}}
  return c;
 }
 setState(value){this.state=value;this.gate.invalidate();}
 frame(t){requestAnimationFrame(this.frame);if(!this.layers||!this.gate.allow(t,document.hidden,this.paused||this.motion.matches))return;this.frames++;const x=this.ctx,w=this.w,h=this.h,r=this.size*.48;const seconds=this.motion.matches||this.paused?(this.phase??0):(this.phase=t/1000);x.setTransform(this.dpr,0,0,this.dpr,0,0);x.clearRect(0,0,w,h);x.translate(w/2,h/2);
  const glow=x.createRadialGradient(0,0,r*.1,0,0,r);glow.addColorStop(0,'#76e5ed0a');glow.addColorStop(.45,'#48bcd40d');glow.addColorStop(1,'#196a8500');x.fillStyle=glow;x.fillRect(-r,-r,r*2,r*2);
  this.layers.forEach((layer,i)=>{x.save();x.rotate(seconds*[.018,-.035,.047][i]);x.drawImage(layer,-r,-r,2*r,2*r);x.restore();});
  const core=r*.41;x.strokeStyle='#4c9aac';x.lineWidth=.7;for(const multiplier of[.98,1.05,1.13]){x.beginPath();x.arc(0,0,core*multiplier,0,Math.PI*2);x.stroke();}
  x.save();x.rotate(-seconds*.08);x.strokeStyle=this.state==='thinking'?'#dfc18c':this.state==='error'?'#e5aa83':'#a1eef2';x.lineWidth=2;for(let i=0;i<3;i++){x.beginPath();x.arc(0,0,core*.86,i*2.094,i*2.094+.68);x.stroke();}x.restore();
  x.strokeStyle='#3a809b4d';x.lineWidth=.6;for(let i=0;i<4;i++){const a=i*Math.PI/2;const len=r*.82;x.beginPath();x.moveTo(Math.cos(a)*r*.52,Math.sin(a)*r*.52);x.lineTo(Math.cos(a)*len,Math.sin(a)*len);x.stroke();}
  for(let i=0;i<8;i++){const a=i*.785+seconds*.055;const rr=r*(i%2?.86:.66);x.fillStyle=i%3===0?'#d4b67b':'#63b3c9';x.beginPath();x.arc(Math.cos(a)*rr,Math.sin(a)*rr,i%3===0?1.8:1,0,6.283);x.fill();}
 }
}
