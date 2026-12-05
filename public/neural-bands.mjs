export function bandIndex(hz){return hz<180?0:hz<400?1:hz<900?2:hz<1800?3:hz<3500?4:hz<6500?5:hz<12000?6:7}

export function bandGuidance(raw,wet,amount,protect,band,activity,valid=true){
 const clip=x=>Math.max(0,Math.min(1,x));
 if(!valid||!Number.isFinite(raw)||!Number.isFinite(wet)||raw<1e-10||wet<0)return 1;
 const reduction=clip(1-Math.sqrt(wet/raw));
 const texture=band>=3?1:.35;
 return 1+.85*clip(amount)*reduction*(1-.72*clip(protect)*texture)*(1-.8*clip(activity));
}

export function updateNoise(base,current,power,quietFrames,rate,hop){
 if(quietFrames*hop/rate<2||base<1e-12||!Number.isFinite(power))return current;
 const target=Math.max(base*.5,Math.min(base*2,power));return current+(target-current)*Math.min(.002,hop/rate/8);
}

export function spectralGain(ratio,strength,protect,guide,activity,hz){
 const clip=x=>Math.max(0,Math.min(1,x));
 const tex=hz>=900&&hz<=16000?protect:protect*.25;
 const floor=Math.max(.22,1-clip(strength)*(.82-.38*clip(tex))*Math.max(1,Math.min(1.85,guide))*(1-.65*clip(activity)));
 const probability=clip((5-ratio)/4);
 return floor+(1-floor)*(1-probability);
}