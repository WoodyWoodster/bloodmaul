import fs from 'fs';const mod=new WebAssembly.Module(fs.readFileSync(new URL('../out.wasm', import.meta.url)));let bad=0,runs_=0,ticks=0,wins=[0,0,0];
let s=12345;const R=n=>{s=(s*1103515245+12345)&0x7fffffff;return (s>>8)%n};const end=Date.now()+(+process.argv[2]||60)*1000;
while(Date.now()<end){const e=new WebAssembly.Instance(mod,{}).exports;e.__wasm_call_ctors?.();const P=n=>e.blood_alloc(n,16)>>>0;const hud=P(256),inst=P(64*14000),runs=P(8*e.bm_models()),light=P(66240),marks=P(48*6000),mats=P(256),cue=P(1024),st=P(197600),log=P(4*60000);
 const mode=R(3),seed=R(1e6),h=e.bm_open(mode,seed,R(5));let last='';
 try{for(let i=0;i<900;i++){const op=[1,1,1,1,2,2,3,4,5,6,7,8,9][R(13)],a=op===9?R(6):R(42),c=R(190);last=[op,a,c].join();e.bm_command(h,op,a,c);
  e.bm_window(h,200+R(1700),300+R(900),R(90),R(200),R(9)===0?1:0);if(R(2)){const f=()=>R(40)/10-2;e.bm_drag(h,f(),f(),f(),f(),0.5+R(20)/10,R(3)/100)}else e.bm_release(h);e.bm_look(h,mode===1?R(2):0,R(2));e.bm_ghost(h,0,R(3)?99:R(41),R(200));e.bm_pick(h,R(40)/10-2,R(40)/10-2);
  const n=R(200);last+=' step '+n;e.bm_step(h,n);ticks+=n;last='frame';e.bm_frame(h,0,i/7,R(9)/60,R(3),inst,224000,runs,2*e.bm_models(),marks,72000,mats,64,light,16560);e.bm_cues(h,cue,256);e.bm_hud(h,0,R(200),hud,64);if(R(20)===0)e.bm_stain(h,R(2),st,197600)}
  const H=new Float32Array(e.memory.buffer,hud,64);for(let i=0;i<30;i++)if(!isFinite(H[i]))throw Error('hud '+i);wins[H[1]]++;
  if(mode!==2){const n=e.bm_log(h,log,60000),H2=H.slice();const g=e.bm_replay(mode,seed,H2[29],H2[2],log,n);e.bm_hud(g,0,999,hud,64);const X=new Float32Array(e.memory.buffer,hud,30);for(const k of[2,3,4,5,8,9,21])if(X[k]!==H2[k])throw Error('replay differs at '+k+' '+X[k]+' vs '+H2[k]+' mode '+mode)}
 }catch(x){console.log('FAIL mode',mode,'seed',seed,last,x.message,'trap',new Uint32Array(e.memory.buffer,e.__blood_last_trap_ptr?.()??0,2));process.exitCode=1;if(process.exitCode&&++bad>4)break}runs_++}
console.log('games',runs_,'ticks',ticks,'hours played',(ticks/216000).toFixed(1),'over',wins.join('/'));
