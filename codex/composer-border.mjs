// 使用独立 SVG 图像文档，避免素材内部渐变 ID 与宿主或其他输入框冲突。
export const composerBorderScript=`(${installComposerBorder.toString()})();`;
function installComposerBorder(){
  if(window.__neriComposerBorder)return;
  let base='',enabled=false;
  const selector='[data-composer-surface-variant]';
  const nodes=new Set();
  const pieces={tl:'corner_tl',tr:'corner_tr',bl:'corner_bl',br:'corner_br',top:'top_crown',bottom:'bottom_lace'};
  function clean(e){e.querySelectorAll(':scope > .neri-composer-decor').forEach(n=>n.remove());e.classList.remove('neri-composer-wrap');e.removeAttribute('data-neri-composer-border');nodes.delete(e);}
  function decorate(composers){
    for(const e of composers){
      if(!e.isConnected||e.querySelector(':scope > .neri-composer-decor'))continue;
      const layer=document.createElement('div');layer.className='neri-composer-decor';layer.setAttribute('aria-hidden','true');
      for(const [key,file]of Object.entries(pieces)){
        const img=document.createElement('img');img.className=['tl','tr','bl','br'].includes(key)?'neri-c-corner neri-c-'+key:'neri-c-'+key;
        img.alt='';img.draggable=false;img.src=base+'composer/composer_'+file+'.svg';layer.append(img);
      }
      e.classList.add('neri-composer-wrap');e.setAttribute('data-neri-composer-border','');e.append(layer);nodes.add(e);
    }
  }
  const observer=new MutationObserver(records=>{
    for(const e of nodes)if(!e.isConnected||!e.matches(selector))clean(e);
    const composers=new Set();
    for(const {target,addedNodes,type} of records){
      if(target.matches?.(selector)&&(type==='attributes'||nodes.has(target)))composers.add(target);
      for(const node of addedNodes){
        if(node.nodeType!==Node.ELEMENT_NODE)continue;
        if(node.matches(selector))composers.add(node);
        for(const e of node.querySelectorAll(selector))composers.add(e);
      }
    }
    decorate(composers);
  });
  window.__neriComposerBorder={
    update(assetBase,on){
      const next=assetBase?assetBase.replace(/\/$/,'')+'/':'';
      const active=Boolean(on&&next);
      if(base===next&&enabled===active)return;
      observer.disconnect();
      for(const e of nodes)clean(e);
      base=next;enabled=active;
      if(!enabled)return;
      decorate(document.querySelectorAll(selector));
      observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-composer-surface-variant']});
    },
    destroy(){enabled=false;observer.disconnect();for(const e of [...nodes])clean(e);delete window.__neriComposerBorder;}
  };
}
