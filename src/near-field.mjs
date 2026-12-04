export function nearField(position,amount=1){
 const [x,y,z]=position,r=Math.max(.115,Math.hypot(x,y,z)),side=x/r,near=Math.max(0,Math.min(1,(.5-r)/.385));
 const delta=4*near*side*Math.max(0,Math.min(1,amount));
 return [-delta/2,delta/2];
}
