// The only clock is the server's monotonic clock, supplied by the existing time sync.
const realStage=typeof location!=='undefined'&&location.pathname==='/stage'&&!new URLSearchParams(location.search).has('hostPreview')&&!new URLSearchParams(location.search).has('studioPreview');
export const finaleStep=elapsed=>elapsed<0?-1:elapsed<2000?0:elapsed<5000?1:elapsed<8000?2:elapsed<12000?3:4;
let audio,track='',blocked=false,lastRoot,lastState,lastNow;
export function stopFinaleAudio(){audio?.pause();audio?.remove();audio=undefined;track='';blocked=false;lastRoot?.querySelector('.finale-audio-activate')?.remove();}
function sound(root,s,time){if(!realStage)return;lastRoot=root;lastState=s;lastNow=time;const f=s.finale,elapsed=f?.startedAt?Math.max(0,time-f.startedAt):16000;
 const cue=f&&['playing','complete'].includes(f.mode)&&elapsed>=8000&&elapsed<9400?'victory':'';
 if(!cue){if(audio)stopFinaleAudio();return;}const key=f.runId+':'+cue,target=(elapsed-(cue==='victory'?8000:0))/1000;
 if(key!==track){stopFinaleAudio();track=key;audio=document.createElement('audio');audio.dataset.finaleAudio=cue;audio.src='/assets/audio/finale-'+cue+'.wav';audio.preload='auto';audio.volume=.38;root.append(audio);}
 if(!audio.isConnected){root.append(audio);blocked=false;}if(blocked||audio.ended)return;
 if(audio.readyState&&Math.abs(audio.currentTime-target)>.5)audio.currentTime=target;
 const playingAudio=audio;if(audio.paused)audio.play().then(()=>{if(audio===playingAudio&&audio.readyState&&Math.abs(audio.currentTime-target)>.5)audio.currentTime=target;}).catch(()=>{if(audio!==playingAudio||blocked)return;blocked=true;if(root.querySelector('.finale-audio-activate'))return;const button=document.createElement('button');button.className='stage-media-activate finale-audio-activate';button.textContent='Geluid finale activeren';button.onclick=()=>{blocked=false;button.remove();sound(lastRoot,lastState,lastNow);};root.append(button);});
}
const confettiColors=['#ffd575','#b99aff','#69dec6','#ff91af'];
function confettiBurst(){
 return Array.from({length:48},(_,i)=>{
  const left=i<24,direction=left?1:-1,angle=.32+Math.random()*1.08,speed=17+Math.random()*35;
  const x=direction*Math.cos(angle)*speed,y=Math.sin(angle)*speed;
  return `<i style="--origin:${left?8:92}%;--launch:${58+Math.random()*8}%;--apex-x:${x.toFixed(2)}vw;--apex-y:${(-y).toFixed(2)}vh;--end-x:${(x*1.65).toFixed(2)}vw;--fall:${(12+Math.random()*28).toFixed(2)}vh;--delay:${(Math.random()*.16).toFixed(2)}s;--duration:${(1.25+Math.random()*.85).toFixed(2)}s;--turn:${Math.round((Math.random()-.5)*1400)}deg;--color:${confettiColors[i%4]}"></i>`;
 }).join('');
}
export function renderFinale(s,esc,avatars){const f=s.finale??{mode:'complete'},rows=s.stageData?.standings||[];
 if(f.mode==='board')return `<section class="finale-board"><span class="show-kicker">GRAND FINALE</span><h1>Het volledige klassement</h1><ol>${rows.map(p=>`<li><b>${p.rank}</b><span aria-hidden="true">${avatars[p.avatar]||'★'}</span><strong>${esc(p.name)}</strong><em>${p.score.toLocaleString('nl-NL')}</em></li>`).join('')||'<li class="finale-empty">Er hebben geen spelers meegedaan.</li>'}</ol><p>Bedankt voor het meespelen!</p></section>`;
 return `<section class="grand-finale" data-run="${esc(f.runId||'legacy')}" data-step="pending"><div class="finale-spotlights" aria-hidden="true"><i></i><i></i><i></i></div><div class="finale-heading"><span class="show-kicker">PARTY STUDIO</span><h1>GRAND FINALE</h1><p>${esc(s.title)}</p></div><div class="finale-podium">${[2,1,3].map(rank=>{const group=rows.filter(p=>p.rank===rank);return `<section class="finale-place place-${rank} ${group.length?'':'is-empty'}" data-place="${rank}" aria-hidden="true"><div class="finale-winners ${group.length>1?'shared-place':''}">${group.map(p=>`<div class="finale-winner"><div class="finale-avatar">${rank===1?'<span class="finale-crown" aria-hidden="true">♛</span>':''}<span aria-hidden="true">${avatars[p.avatar]||'★'}</span></div><h2 title="${esc(p.name)}">${esc(p.name)}</h2><strong>${p.score.toLocaleString('nl-NL')} <small>punten</small></strong></div>`).join('')}</div>${group.length>1?`<span class="finale-shared">Gedeelde ${rank}e plaats · ${group.length} spelers</span>`:''}<div class="finale-block"><b>${rank}</b></div></section>`;}).join('')}</div><p class="finale-announcement" role="status">${rows.length?(f.mode==='ready'?'De quizmaster start zo de ceremonie':'De grote onthulling komt eraan…'):'Bedankt voor deze spelavond!'}</p><div class="finale-confetti" aria-hidden="true">${rows.length?confettiBurst():''}</div></section>`;
}
export function tickFinale(root,s,serverNow){const scene=root.querySelector('.grand-finale');if(!scene){stopFinaleAudio();return;}const f=s.finale??{mode:'complete',startedAt:0},elapsed=f.mode==='ready'?-1:f.startedAt?Math.max(0,serverNow-f.startedAt):16000,step=finaleStep(elapsed);if(f.mode==='complete'&&elapsed>=15999)scene.classList.add('is-instant');
 if(scene.dataset.step!==String(step)){const initial=scene.dataset.step==='pending';if(initial&&elapsed>=12000)scene.classList.add('is-instant');scene.dataset.step=step;for(const rank of [3,2,1]){const node=scene.querySelector('[data-place="'+rank+'"]'),revealed=elapsed>=({3:2000,2:5000,1:8000}[rank]);if(initial&&revealed)node.classList.add('was-revealed');node.classList.toggle('is-revealed',revealed);node.setAttribute('aria-hidden',String(!revealed||node.classList.contains('is-empty')));}
 const rows=s.stageData?.standings||[],top=rows.filter(p=>p.rank===1),announcement=scene.querySelector('.finale-announcement');announcement.textContent=step<0?'De quizmaster start zo de ceremonie':step===0?'Wie belandt er op het podium?':step===1?'Brons is onthuld…':step===2?'En wie gaat er met het goud vandoor?':step===3?(top.length>1?'Samen op de eerste plaats!':top[0]?top[0].name+' wint!':'Bedankt voor het meespelen!'):'Bedankt voor het meespelen!';}
 if(s.stageData?.standings?.length)sound(root,s,serverNow);else stopFinaleAudio();
}
