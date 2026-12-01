import { ellipsoidDistance, stoneProfile } from './stone-profile';
import { cutEnvelope } from './connection-motion';

// Fixed stone bodies; a connection extends the exact side cross-section and
// tangent. One whole edge owns its waist, even during unequal endpoint growth.
const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const attachmentRoot = (solid: boolean, visibility=1) => {
 const base=solid ? .36 : .42;
 return base+(stoneProfile.radius-.0001-base)*(1-clamp(visibility))**2;
};
const smooth=(u:number)=>{const t=clamp(u);return t*t*(3-2*t)};
export const neckProfile = Object.freeze({ solidWidth: .205, solidTop: .225, solidBottom: .045, virtualWidth: .012, virtualStrength: .022 });
function taper(start: number, end: number, slope: number, span: number, u: number) {
 const ratio = -slope * span / Math.max(1e-8, start-end);
 const denominator = ratio < 1 ? (1+(ratio/2-1)*u)**2 : 1+(ratio-2)*u;
 return end+(start-end)*(1-u)**2/Math.max(1e-8, denominator);
}
export interface ConnectionSection { width: number; halfHeight: number; centerHeight: number }
export function wholeConnectionSection(x: number, length: number, solid: boolean, strength=1, lifeA=1, lifeB=1, visibility=1, pressure=0): ConnectionSection {
 const endpoint = x <= length/2 ? lifeA : lifeB;
 const local = x <= length/2 ? x : length-x;
 const waistLife = Math.min(lifeA, lifeB), root = attachmentRoot(solid,visibility);
 const span = Math.max(.00001, length/2-root*endpoint), u = clamp((local-root*endpoint)/span);
 const half = stoneProfile.height/2, width = Math.sqrt(stoneProfile.radius**2-root**2);
 const slope = -root/width, height = half*width/stoneProfile.radius, verticalSlope = half*slope/stoneProfile.radius;
 const waist = (solid ? neckProfile.solidWidth : (neckProfile.virtualWidth+neckProfile.virtualStrength*strength)*(1-.25*pressure))*waistLife*visibility;
 const waistTop = solid ? neckProfile.solidTop*waistLife*visibility : .018*waistLife*visibility+waist*.96;
 const waistBottom = (solid ? neckProfile.solidBottom : .018)*waistLife*visibility;
 const top = taper((half+height)*endpoint, waistTop, verticalSlope, span, u);
 // A short, tangent-matched rise at the lower root joins a positive, sagging
 // section. Exponential damping prevents inverted bellies on long/landing edges.
 const rawBottom = (2*u*u*u-3*u*u+1)*(half-height)*endpoint
  +(u*u*u-2*u*u+u)*span*(-verticalSlope)*Math.exp(-span*u/Math.max(.00001,.065*endpoint))
  +(-2*u*u*u+3*u*u)*waistBottom;
 const bottom = Math.min(rawBottom, top-Math.max(.000002,waist*.35));
 return { width: taper(width*endpoint,waist,slope,span,u), halfHeight: (top-bottom)/2, centerHeight: (top+bottom)/2 };
}
export interface WholeConnection {
 a:[number,number]; b:[number,number]; solid:boolean; strength?:number;
 lifeA?:number;lifeB?:number;visibility?:number;pressure?:number;gap?:number;cut?:number;
 crossings?: { t:number; amount:number }[];
}
export function wholeConnectionDistance(p:[number,number,number],edge:WholeConnection){
 const aLife=edge.lifeA??1,bLife=edge.lifeB??1,visibility=edge.visibility??1;
 if(Math.min(aLife,bLife,visibility)<.001)return 5;
 const dx=edge.b[0]-edge.a[0],dy=edge.b[1]-edge.a[1],len=Math.hypot(dx,dy);
 const ax=dx/len,ay=dy/len,qx=p[0]-edge.a[0],qy=p[1]-edge.a[1];
 const x=qx*ax+qy*ay,root=attachmentRoot(edge.solid,visibility);
 if(x<root*aLife||x>len-root*bLife)return 5;
 const s=wholeConnectionSection(x,len,edge.solid,edge.strength??1,aLife,bLife,visibility,edge.pressure??0);
 const t=x/len,cutOffset=(t-(edge.cut??.5))*len,sever=edge.solid?{neck:1,opening:0}:cutEnvelope(edge.gap??0,cutOffset,len);
 const endpoint=x<=len/2?aLife:bLife,local=x<=len/2?x:len-x;
 const influence=smooth((local-root*endpoint)/Math.max(.00001,len/2-root*endpoint));
 let crossingOpening=-1,crossingNeck=1;
 for(const crossing of edge.solid?[]:(edge.crossings??[])){
  const offset=Math.abs(x-crossing.t*len),amount=clamp(crossing.amount);
  crossingNeck=Math.min(crossingNeck,1-amount*Math.exp(-((offset/.11)**2)));
  crossingOpening=Math.max(crossingOpening,.025*amount*amount-offset);
 }
 const scale=1-influence*(1-sever.neck*crossingNeck);
 const across=-qx*ay+qy*ax;
 let d=ellipsoidDistance(0,across,p[2]-s.centerHeight,s.width*Math.max(.001,scale),s.width*Math.max(.001,scale),s.halfHeight*Math.max(.001,scale));
 if(!edge.solid&&sever.opening>0)d=Math.max(d,sever.opening-Math.abs(cutOffset)-.015);
 return Math.max(d,crossingOpening);
}
export function wholeSurfaceDistance(p:[number,number,number],stones:{at:[number,number];life?:number}[],edges:WholeConnection[]){
 let body=5,attachments=5;
 for(const stone of stones){const l=stone.life??1;if(l<.001)continue;const d=ellipsoidDistance(p[0]-stone.at[0],p[1]-stone.at[1],p[2]-.175*l,.455*l,.455*l,.175*l);body=Math.min(body,d)}
 for(const edge of edges)attachments=Math.min(attachments,wholeConnectionDistance(p,edge));
 // Exact tangency supplies the join: a smoothing radius would add a collar.
 return Math.min(body,attachments);
}
