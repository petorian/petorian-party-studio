// Stored media URLs stay canonical; these are presentation-only player parameters.
export function embedPlaybackUrl(src,{stage=false}={}){
 const url=new URL(src);
 if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error('Ongeldige videobron.');
 const youtube=url.hostname==='www.youtube-nocookie.com'&&/^\/embed\/[A-Za-z0-9_-]{11}$/.test(url.pathname),vimeo=url.hostname==='player.vimeo.com'&&/^\/video\/[0-9]+$/.test(url.pathname);
 if((!youtube&&!vimeo)||url.search||url.hash)throw Error('Ongeldige videobron.');
 if(stage&&youtube){for(const [key,value] of Object.entries({autoplay:'1',controls:'0',disablekb:'1',fs:'0',playsinline:'1',rel:'0'}))url.searchParams.set(key,value);}
 return url.href;
}
export function activateStageMedia(root,{prepare=false}={}){
 // A real click on the stage grants autoplay permission in browsers that require it.
 if(!prepare&&!root.querySelector('[data-stage-youtube]'))return;
 if(navigator.userActivation?.hasBeenActive)return;
 const button=document.createElement('button');button.className='stage-media-activate';button.type='button';button.textContent=prepare?'Stage activeren':'Beeld en geluid activeren';button.title='Eenmalig op dit stage-scherm klikken om automatisch afspelen met geluid toe te staan.';
 button.onclick=()=>{button.remove();root.querySelectorAll('[data-stage-youtube] iframe').forEach(frame=>{frame.src=frame.src;});};root.append(button);
}
