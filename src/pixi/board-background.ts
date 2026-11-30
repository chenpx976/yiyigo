import { Sprite, Texture } from 'pixi.js';
import type { InfluenceTransition } from '../influence-transition';

/** Two owned textures: static wood/coordinates, low-resolution smooth influence. */
export class BoardBackground {
  private wood = document.createElement('canvas');
  private field = document.createElement('canvas');
  private woodTexture: Texture;
  private fieldTexture: Texture;
  readonly base: Sprite;
  readonly influence: Sprite;
  private lastN=0;
  private lastView='';
  private lastTarget: Float32Array | null=null;
  private lastAmount=NaN;
  private view=[-1,-1,20,20];
  constructor(){
    this.wood.width=this.wood.height=1024;this.field.width=this.field.height=128;
    this.woodTexture=Texture.from(this.wood);this.fieldTexture=Texture.from(this.field);
    this.base=new Sprite(this.woodTexture);this.influence=new Sprite(this.fieldTexture);
  }
  resize(size:number){this.base.width=this.base.height=size;this.influence.width=this.influence.height=size;}
  setView(n:number,view:number[]){
    const key=view.join(',');if(n===this.lastN&&key===this.lastView)return;
    this.lastN=n;this.lastView=key;this.view=view;this.lastAmount=NaN;
    const ctx=this.wood.getContext('2d')!,size=this.wood.width;
    const gradient=ctx.createLinearGradient(0,0,size,size);gradient.addColorStop(0,'#dfc18c');gradient.addColorStop(1,'#caa46e');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,size,size);
    for(let x=0;x<size;x+=2){ctx.strokeStyle=`rgba(111,76,32,${.012+.012*(1+Math.sin(x*1.77))})`;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+3,size*.3,x-5,size*.6,x+1,size);ctx.stroke();}
    const scale=size/view[2];ctx.fillStyle='#796343';ctx.font=`${Math.max(22,size/(n+1)*.24)}px system-ui`;ctx.textAlign='center';ctx.textBaseline='middle';
    for(let i=0;i<n;i++){
      const x=(i-view[0])*scale,y=(i-view[1])*scale;
      ctx.fillText('ABCDEFGHJKLMNOPQRST'[i],x,(-view[1]-.65)*scale);
      ctx.fillText(String(n-i),(-view[0]-.65)*scale,y);
    }
    this.woodTexture.source.update();
  }
  update(field:InfluenceTransition,time:number){
    const amount=field.amount(time);
    if(this.lastTarget===field.to&&amount===this.lastAmount)return;
    this.lastTarget=field.to;this.lastAmount=amount;
    const n=field.n;if(!n)return;
    const ctx=this.field.getContext('2d')!,image=ctx.createImageData(128,128),pixels=image.data;
    const channel=(x:number,y:number,c:number)=>{const i=(y*n+x)*4+c;return field.from[i]+(field.to[i]-field.from[i])*amount;};
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const gx=Math.max(0,Math.min(n-1,this.view[0]+(x+.5)/128*this.view[2]));
      const gy=Math.max(0,Math.min(n-1,this.view[1]+(y+.5)/128*this.view[3]));
      const x0=Math.floor(gx),y0=Math.floor(gy),x1=Math.min(n-1,x0+1),y1=Math.min(n-1,y0+1),tx=gx-x0,ty=gy-y0;
      const sample=(c:number)=>(channel(x0,y0,c)*(1-tx)+channel(x1,y0,c)*tx)*(1-ty)+(channel(x0,y1,c)*(1-tx)+channel(x1,y1,c)*tx)*ty;
      const b=sample(0),w=sample(1),difference=w-b,contest=Math.min(b,w);
      const i=(y*128+x)*4,light=difference>=0;
      pixels[i]=light?255:36;pixels[i+1]=light?247:38;pixels[i+2]=light?218:27;
      pixels[i+3]=Math.min(65,Math.abs(difference)*48+contest*5);
    }
    ctx.putImageData(image,0,0);this.fieldTexture.source.update();
  }
  destroy(){this.base.destroy();this.influence.destroy();this.woodTexture.destroy(true);this.fieldTexture.destroy(true);}
}
