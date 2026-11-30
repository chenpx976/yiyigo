interface InstallPrompt extends Event {
  prompt():Promise<void>;
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>;
}
/** Registration is production-only. New versions wait for an explicit update. */
export function setupPwa(saveBeforeUpdate:()=>boolean){
  const install=document.getElementById('pwa-install') as HTMLButtonElement;
  const update=document.getElementById('pwa-update') as HTMLButtonElement;
  const status=document.getElementById('pwa-status')!;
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
  update.onclick=()=>{
    if(!registration?.waiting)return;
    if(!confirm('更新会保存自由对局并重新打开应用；教学和名局回放会回到初始页面。现在更新？'))return;
    if(!saveBeforeUpdate()){
      status.textContent='自由对局保存失败，已取消更新。请先返回自由对弈导出棋谱，再重试。';return;
    }
    if(!registration.waiting)return;
    reloading=true;registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});
  };
  if(!import.meta.env.PROD){status.textContent='开发预览不启用离线缓存；生产构建支持安装与离线使用。';return;}
  if(!('serviceWorker' in navigator)||!window.isSecureContext){status.textContent='当前浏览器或连接不支持离线安装，可继续在线下棋。';return;}
  window.addEventListener('online',describe);window.addEventListener('offline',describe);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloading)location.reload();});
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{
    registration=reg;
    const showUpdate=()=>{update.hidden=!reg.waiting;};
    const watch=(worker:ServiceWorker|null)=>worker?.addEventListener('statechange',()=>{
      showUpdate();
      if(worker.state==='redundant')status.textContent=ready?'更新未完成，仍可使用当前版本。':'离线资源未能准备好，请联网后重新打开重试。';
    });
    showUpdate();watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));
    return navigator.serviceWorker.ready;
  }).then(()=>{ready=true;describe();}).catch(()=>{status.textContent='离线资源未能准备好。当前仍可在线使用；联网后重新打开可重试。';});
}
