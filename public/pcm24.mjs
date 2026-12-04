export function pcm24(v,bytes,i){const x=Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;const n=Math.round(x<0?x*8388608:x*8388607);bytes[i]=n&255;bytes[i+1]=(n>>8)&255;bytes[i+2]=(n>>16)&255}
