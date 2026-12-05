import {projectAudio,type Edit,type Track} from './project-api';
export class ProjectPlayer{
 ctx?:AudioContext;nodes=new Set<AudioBufferSourceNode>();generation=0;timer?:number;frame=0;playing=false;private anchor=0;private anchorFrame=0;
 stop(){this.generation++;this.playing=false;clearTimeout(this.timer);for(const node of this.nodes){try{node.stop()}catch{}node.disconnect()}this.nodes.clear();if(this.ctx){void this.ctx.close().catch(()=>{});this.ctx=undefined;}}
 async start(id:string,track:Track,edit:Edit,rate:number,start:number,total:number,onPosition:(n:number)=>void,onStop:()=>void,onError:(s:string)=>void,reader?:(offset:number,count:number)=>Promise<string>){
  this.stop();const generation=this.generation;if(start>=total)return;const ctx=this.ctx=new AudioContext({sampleRate:rate,latencyHint:'playback'});this.playing=true;this.frame=start;let next=start,scheduled=0;const channels=track==='voz'?1:2;
  const active=()=>generation===this.generation&&this.playing;
  try{await ctx.resume();if(!active())return;
   const pump=async()=>{if(!active())return;try{
    while(next<total&&(!scheduled||scheduled-ctx.currentTime<2.5)){
     const count=Math.min(rate,total-next),data=atob(await (reader?reader(next,count):projectAudio(id,track,edit,next,count)));if(!active())return;if(data.length!==count*channels*3)throw Error('PCM incompleto');
     const buf=ctx.createBuffer(channels,count,rate);for(let ch=0;ch<channels;ch++){const out=buf.getChannelData(ch);for(let i=0;i<count;i++){const j=(i*channels+ch)*3;out[i]=((data.charCodeAt(j)|(data.charCodeAt(j+1)<<8)|(data.charCodeAt(j+2)<<16))<<8>>8)/8388608;}}
     if(!scheduled||scheduled<ctx.currentTime){scheduled=ctx.currentTime+.05;this.anchor=scheduled;this.anchorFrame=next;}
     const n=ctx.createBufferSource();n.buffer=buf;n.connect(ctx.destination);this.nodes.add(n);n.onended=()=>{this.nodes.delete(n);n.disconnect()};n.start(scheduled);scheduled+=count/rate;next+=count;
    }
    this.frame=Math.min(next,total,this.anchorFrame+Math.max(0,Math.round((ctx.currentTime-this.anchor)*rate)));onPosition(this.frame);
    if(next>=total&&scheduled<=ctx.currentTime){this.stop();onPosition(total);onStop();return;}
    this.timer=window.setTimeout(()=>void pump(),80);
   }catch(e){if(active()){this.stop();onError(String(e));onStop();}}};
   await pump();
  }catch(e){if(active()){this.stop();onError(String(e));onStop();}}
 }
}
