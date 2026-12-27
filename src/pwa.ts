import { confirmAction } from "./confirm-action";
interface InstallPrompt extends Event {
  prompt():Promise<void>;
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>;
}
/** Registration is production-only. New versions wait for an explicit update. */
export function setupPwa(saveBeforeUpdate:()=>boolean){
  const install=document.getElementById('pwa-install') as HTMLButtonElement;
  const update=document.getElementById('pwa-update') as HTMLButtonElement;
  const status=document.getElementById('pwa-status')!;
  const check=document.getElementById('pwa-check') as HTMLButtonElement;
  const updateStatus=document.getElementById('pwa-update-status')!;
  const version=new Intl.DateTimeFormat('sv-SE',{
    timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',
  }).format(new Date(import.meta.env.VITE_APP_BUILD)).replaceAll('-','.');
  document.getElementById('app-version')!.textContent=`${version}${import.meta.env.DEV?' · 开发版':''}`;
  const showUpdate=()=>{
    update.hidden=!(registration?.active && registration.waiting);
    if(!update.hidden)updateStatus.textContent='新版本已准备好，点击“更新并重新打开”应用更新。';
  };
  check.onclick=async()=>{
    if(!registration)return;
    if(!navigator.onLine){updateStatus.textContent='当前离线，请联网后检查更新。';return;}
    check.disabled=true;check.textContent='正在检查…';
    updateStatus.textContent='正在检查新版本…';
    try{
      await registration.update();
      const worker=registration.installing;
      if(worker){
        updateStatus.textContent='发现新版本，正在下载离线资源…';
        await new Promise<void>((resolve,reject)=>{
          const timer=window.setTimeout(()=>finish(new Error('timeout')),60000);
          const finish=(error?:Error)=>{
            clearTimeout(timer);worker.removeEventListener('statechange',changed);
            if(error)reject(error);else resolve();
          };
          const changed=()=>{
            if(worker.state==='installed'||worker.state==='activated')finish();
            else if(worker.state==='redundant')finish(new Error('installation failed'));
          };
          worker.addEventListener('statechange',changed);changed();
        });
      }
      updateStatus.textContent='当前已是最新版本。';showUpdate();
    }catch{
      updateStatus.textContent='检查或下载未完成，请确认网络连接后重试。';showUpdate();
    }finally{check.disabled=false;check.textContent='检查更新';}
  };
  let prompt:InstallPrompt|null=null,registration:ServiceWorkerRegistration|undefined,reloading=false;
  let ready=false;
  const describe=()=>{
    status.textContent=ready?(navigator.onLine?'离线资源已准备好，可离线对弈和查看教学；名局需联网打开过才能离线回看。':'当前离线：可继续对弈和教学；未缓存的名局需联网。'):'正在准备离线资源，请保持联网。';
  };
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();prompt=event as InstallPrompt;install.hidden=false;});
  window.addEventListener('appinstalled',()=>{prompt=null;install.hidden=true;status.textContent='已安装弈意。';});
  install.onclick=async()=>{
    if(!prompt)return;
    const request=prompt;prompt=null;install.hidden=true;
    try{await request.prompt();await request.userChoice;}catch{status.textContent='安装未完成，可稍后从浏览器菜单添加到桌面。';}
  };
  update.onclick=async()=>{
    if(!registration?.waiting)return;
    if(!(await confirmAction("更新弈意？","将保存自由对局并重新打开应用。教学和名局回放会回到初始页面。","保存并更新")))return;
    if(!saveBeforeUpdate()){
      status.textContent='自由对局保存失败，已取消更新。请先返回自由对弈导出棋谱，再重试。';return;
    }
    if(!registration.waiting)return;
    reloading=true;registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});
  };
  if(!import.meta.env.PROD){updateStatus.textContent='开发模式不检查更新。';status.textContent='开发预览不启用离线缓存；生产构建支持安装与离线使用。';return;}
  if(!('serviceWorker' in navigator)||!window.isSecureContext){updateStatus.textContent='当前环境不支持应用更新。';status.textContent='当前浏览器或连接不支持离线安装，可继续在线下棋。';return;}
  window.addEventListener('online',describe);window.addEventListener('offline',describe);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloading)location.reload();});
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{
    registration=reg;check.disabled=false;
    const watch=(worker:ServiceWorker|null)=>worker?.addEventListener('statechange',()=>{
      showUpdate();
      if(worker.state==='redundant')status.textContent=ready?'更新未完成，仍可使用当前版本。':'离线资源未能准备好，请联网后重新打开重试。';
    });
    showUpdate();watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));
    return navigator.serviceWorker.ready;
  }).then(()=>{ready=true;describe();}).catch(()=>{status.textContent='离线资源未能准备好。当前仍可在线使用；联网后重新打开可重试。';});
}
