export function monitorGains(enabled,mode,voice,objects,master,voiceLevel=1,objectLevel=1){
 const clamp=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;const m=enabled?clamp(master):0;
 return {voice:mode==='mix'&&voice?m*clamp(voiceLevel):0,objects:mode==='mix'&&objects?m*clamp(objectLevel):0,raw:mode==='raw'?m:0,residual:mode==='residual'?m:0};
}
