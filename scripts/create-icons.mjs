import {chromium} from 'playwright';
import {writeFileSync,mkdirSync} from 'node:fs';
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 mkdirSync(new URL('../public/icons/',import.meta.url),{recursive:true});
 for(const [name,size] of [['icon-192',192],['icon-512',512],['maskable-512',512],['apple-touch-icon',180]]){
  const data=await page.evaluate(size=>{
   const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');g.scale(size/512,size/512);
   g.fillStyle='#102421';g.fillRect(0,0,512,512);
   g.fillStyle='#ceb781';g.beginPath();g.roundRect(96,96,320,320,32);g.fill();
   g.strokeStyle='#937c4c';g.lineWidth=3;
   for(const p of [160,256,352]){g.beginPath();g.moveTo(128,p);g.lineTo(384,p);g.moveTo(p,128);g.lineTo(p,384);g.stroke();}
   for(const [x,y,white] of [[256,256,false],[352,160,true]]){
    g.shadowColor='#0006';g.shadowBlur=9;g.shadowOffsetY=6;
    const gradient=g.createRadialGradient(x-15,y-18,3,x,y,43);
    gradient.addColorStop(0,white?'#ffffff':'#56605c');gradient.addColorStop(1,white?'#d6ddcc':'#101a1a');
    g.fillStyle=gradient;g.beginPath();g.arc(x,y,43,0,Math.PI*2);g.fill();g.shadowBlur=0;g.shadowOffsetY=0;
   }
   return c.toDataURL('image/png').split(',')[1];
  },size);
  writeFileSync(new URL(`../public/icons/${name}.png`,import.meta.url),Buffer.from(data,'base64'));
 }
}finally{await browser.close();}
