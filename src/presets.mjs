export const presets=[
{name:"Susurro junto al oído",position:[-.16,0,-.015],detail:2.0,volume:.65,micro:.12},
{name:"Voz frontal suave",position:[0,0,-.38],detail:.5,volume:.7,micro:.05},
{name:"Arrullo cálido y estable",position:[-.22,0,-.18],detail:-1,volume:.55,micro:.04},
{name:"Atención personal",position:[.22,.025,-.16],detail:1.4,volume:.65,micro:.14},
{name:"Susurro lateral indirecto",position:[.28,0,.04],detail:.8,volume:.6,micro:.10},
{name:"Proximidad extrema sostenida",position:[-.115,0,0],detail:1.8,volume:.52,micro:.03},
{name:"Voz distante envolvente",position:[0,.10,-.65],detail:.2,volume:.65,micro:.12},
{name:"Descanso sin desplazamientos",position:[0,0,-.30],detail:-.5,volume:.5,micro:0}
];
export function constrain([x,y,z]){
 x=Math.max(-.9,Math.min(.9,x)); y=Math.max(-.5,Math.min(.5,y)); z=Math.max(-.9,Math.min(.9,z));
 const r=Math.hypot(x,y,z);
 if(r<.115){if(r<1e-6)return [0,0,-.115];return [x*.115/r,y*.115/r,z*.115/r]}
 return [x,y,z]
}
export function microOffset(t,amount){return [Math.sin(t*.73)*.006*amount+Math.sin(t*1.81)*.002*amount,Math.sin(t*.51)*.004*amount,Math.cos(t*.91)*.005*amount]}
