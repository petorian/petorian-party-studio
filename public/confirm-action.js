export function confirmAction({title,text,label}){
 if(document.querySelector('#action-confirmation'))return Promise.resolve(false);
 const previous=document.activeElement;
 const dialog=document.createElement('dialog');
 dialog.id='action-confirmation';
 dialog.setAttribute('aria-labelledby','action-confirmation-title');
 dialog.setAttribute('aria-describedby','action-confirmation-text');
 dialog.innerHTML='<form method="dialog"><h2 id="action-confirmation-title"></h2><p id="action-confirmation-text"></p><div class="actions"><button value="cancel" autofocus>Annuleren</button><button class="primary" value="confirm"></button></div></form>';
 dialog.querySelector('h2').textContent=title;
 dialog.querySelector('p').textContent=text;
 dialog.querySelector('[value=confirm]').textContent=label;
 dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const box=dialog.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close('cancel');
 });
 document.body.append(dialog);
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{
   const confirmed=dialog.returnValue==='confirm';
   dialog.remove();
   if(previous?.isConnected)previous.focus();
   resolve(confirmed);
  },{once:true});
  dialog.showModal();
 });
}
