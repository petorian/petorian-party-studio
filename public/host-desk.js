import {avatars} from './avatars.js?v=navigation-16';
import {questionTypes} from './question-ui.js?v=navigation-16';
import {openQuizLibrary} from './quiz-library-view.js?v=party-finale-23';

export function createHostDesk(root,{escape:esc,notice,command,network,networkPanel,lobby,leaderboard,review,bindTools,media,getDiagnostics,getQuestionResults}){
 const phaseLabels={LOBBY:'Lobby geopend',QUESTION_PREVIEW:'Volgende vraag klaar',QUESTION_ARMED:'Klaar voor de start',QUESTION_ACTIVE:'Antwoorden open',QUESTION_LOCKED:'Antwoorden gesloten',ANSWER_REVEAL:'Antwoordonthulling',LEADERBOARD:'Klassement',PAUSED:'Gepauzeerd',FINISHED:'Spel afgelopen'};
 let state,mode='choose',chosen,expected,frame,observer,splitObserver,disposed=false,rendered=false,serial=0,renderedPhase,previewExpanded=false,buzzerRosterOpen=false;
 let thumbnailSession,thumbnailSources;
 const showRundownThumbnails=()=>{
  if(!thumbnailSources)return;
  root.querySelectorAll('[data-cue-id]').forEach(cue=>{
   const src=thumbnailSources.get(cue.dataset.cueId);
   if(!src||cue.querySelector('.desk-cue-thumbnail'))return;
   const image=document.createElement('img');
   image.className='desk-cue-thumbnail';
   image.alt='';
   image.loading='lazy';
   image.addEventListener('error',()=>image.remove(),{once:true});
   image.src=src;
   cue.querySelector(':scope > span').prepend(image);
  });
 };
 const loadRundownThumbnails=async()=>{
  const {session,quizId}=state;
  if(thumbnailSession===session){showRundownThumbnails();return;}
  thumbnailSession=session;
  thumbnailSources=undefined;
  try{
   const response=await fetch('/api/quizzes/'+encodeURIComponent(quizId));
   if(!response.ok)return;
   const quiz=await response.json();
   if(disposed||state.session!==session||thumbnailSession!==session)return;
   thumbnailSources=new Map(quiz.questions.filter(question=>question.media?.kind==='image').map(question=>[question.id,question.media.src]));
   showRundownThumbnails();
  }catch{ /* The rundown remains usable without thumbnails. */ }
 };
 const sendPreview=()=>{if(!frame?.contentWindow||!state)return;const s={...state};for(const key of ['review','distribution','rundown','buzzOrder','next'])delete s[key];if(['LOBBY','QUESTION_PREVIEW','QUESTION_ARMED'].includes(s.phase))s.question=undefined;else if(s.question&&!['ANSWER_REVEAL','LEADERBOARD','FINISHED'].includes(s.phase)){s.question={...s.question};for(const key of ['correct','solution','solutionLabel','correctValues'])delete s.question[key];}frame.contentWindow.postMessage({type:'host:state',state:s},location.origin);};
 const receive=e=>{if(e.origin===location.origin&&e.source===frame?.contentWindow&&e.data?.type==='studio:ready')sendPreview();};window.addEventListener('message',receive);
 const attachPreview=()=>{observer?.disconnect();const holder=root.querySelector('#host-stage-preview');if(!holder)return;frame=document.createElement('iframe');frame.title='Live podiumpreview zonder geluid';frame.src='/stage?hostPreview=1';frame.setAttribute('sandbox','allow-scripts allow-same-origin');holder.append(frame);const size=()=>{const scale=Math.min(holder.clientWidth/1280,holder.clientHeight/720);frame.style.cssText=`width:1280px;height:720px;transform:translate(-50%,-50%) scale(${scale});`;};observer=new ResizeObserver(size);observer.observe(holder);size();sendPreview();};
 const bindSplitter=()=>{splitObserver?.disconnect();const workspace=root.querySelector('.desk-workspace'),splitter=root.querySelector('.desk-splitter');if(!workspace||!splitter)return;
  const apply=(value,persist=false)=>{const max=Math.max(250,Math.min(480,workspace.clientWidth-650));value=Math.max(250,Math.min(max,value));workspace.style.setProperty('--desk-side-width',value+'px');splitter.setAttribute('aria-valuemin','250');splitter.setAttribute('aria-valuemax',String(max));splitter.setAttribute('aria-valuenow',String(Math.round(value)));if(persist)try{localStorage.setItem('pps-host-sidebar-width',String(value));}catch{}};
  const initial=()=>{let value;try{value=Number(localStorage.getItem('pps-host-sidebar-width'));}catch{}apply(value>0?value:330);};initial();splitObserver=new ResizeObserver(initial);splitObserver.observe(workspace);
  splitter.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();splitter.setPointerCapture(e.pointerId);};
  splitter.onpointermove=e=>{if(splitter.hasPointerCapture(e.pointerId))apply(workspace.getBoundingClientRect().right-e.clientX);};
  splitter.onpointerup=e=>{if(splitter.hasPointerCapture(e.pointerId)){apply(Number(splitter.getAttribute('aria-valuenow')),true);splitter.releasePointerCapture(e.pointerId);}};
  splitter.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();apply(e.key==='Home'?0:e.key==='End'?Infinity:Number(splitter.getAttribute('aria-valuenow'))+(e.key==='ArrowLeft'?10:-10),true);};
  splitter.ondblclick=()=>{try{localStorage.removeItem('pps-host-sidebar-width');}catch{}initial();};
 };
 const heading=(label,title,extra='')=>`<div class="desk-heading"><div><span>${esc(label)}</span><h1>${esc(title)}</h1></div><div class="desk-heading-actions">${extra}</div></div>`;
 const choose=()=>{serial++;mode='choose';document.body.classList.remove('host-live');rendered=true;observer?.disconnect();splitObserver?.disconnect();frame=undefined;root.className='host-selection';void openQuizLibrary(root,{escape:esc,notice,selection:true,session:state,onChoose:prepare,onResume:()=>{if(!state.lobbyOpen&&state.phase!=='FINISHED'){choose();return;}mode='session';renderSession();}});};
 const prepare=async id=>{mode='preparing';document.body.classList.remove('host-live');root.className='host-preparation';root.innerHTML=heading('Voorbereiding','Quiz controleren…');const generation=++serial;
  try{const [qResponse,listResponse]=await Promise.all([fetch('/api/quizzes/'+encodeURIComponent(id)),fetch('/api/quizzes',{cache:'no-store'})]);if(!qResponse.ok||!listResponse.ok)throw Error('De quiz kon niet worden geladen.');const quiz=await qResponse.json(),list=await listResponse.json();if(generation!==serial||disposed)return;chosen={quiz,info:list.find(q=>q.id===id)};if(!chosen.info)throw Error('Deze quiz is niet meer beschikbaar.');mode='preparation';renderPreparation();}catch(e){if(generation===serial){notice(e.message);choose();}}
 };
 const openLobby=async replaceSession=>{const button=root.querySelector('#open-host-lobby');if(button)button.disabled=true;
  try{const response=await fetch('/api/quizzes/'+encodeURIComponent(chosen.quiz.id)+'/use',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({openLobby:true,...(replaceSession?{replaceSession}:state.phase==='FINISHED'?{replaceSession:state.session}:{})})}),data=await response.json();
   if(response.status===409&&data.needsConfirmation){const dialog=document.createElement('dialog');dialog.className='host-replace-dialog';dialog.innerHTML=`<h2>Er staat nog een spelavond open</h2><p>${esc(data.title)} · ${data.players} deelnemers</p><p>Wil je die afsluiten en deze lobby openen? Spelers melden zich daarna opnieuw aan.</p><div class="actions"><button data-cancel>Huidige sessie behouden</button><button class="primary" data-replace>Afsluiten en lobby openen</button></div>`;root.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.querySelector('[data-replace]').onclick=()=>{dialog.close();void openLobby(data.session);};dialog.showModal();return;}
   if(!response.ok)throw Error(data.error||'De lobby kon niet worden geopend.');expected=data.session;mode='joining';if(state.session===expected&&state.quizId===chosen.quiz.id&&state.lobbyOpen){mode='session';renderSession();}else root.innerHTML=heading('Lobby','Lobby wordt geopend…');
  }catch(e){notice(e.message);}finally{if(button?.isConnected)button.disabled=false;}
 };
 const renderPreparation=()=>{const {quiz,info}=chosen,local=quiz.questions.filter(q=>q.media?.src.startsWith('/media/')).length,external=quiz.questions.some(q=>q.media?.src.startsWith('https:'));root.className='host-preparation';root.innerHTML=heading('Quizmaster / voorbereiding',quiz.title,'<button id="back-host-choice">← Andere quiz kiezen</button>')+`<div class="preparation-card"><p class="prep-summary">${info.questions} vragen · ${info.rounds} rondes · circa ${info.estimatedMinutes} minuten</p><div class="prep-check"><span>☷</span><div><b>Quizinhoud</b><p>${info.valid?'Alle vragen zijn geldig':esc(info.issues.join(' '))}</p><details><summary>Vragen bekijken</summary><ol>${quiz.questions.map(q=>`<li><b>${esc(q.round)}</b> · ${esc(q.title)}</li>`).join('')}</ol></details></div><strong>${info.valid?'✓':'!'}</strong></div><div class="prep-check"><span>♫</span><div><b>Mediabestanden</b><p>${info.valid?`${local} lokale mediavragen beschikbaar`:'Controleer de ontbrekende bestanden.'}${external?' · Externe links hebben internet nodig.':''}</p></div><strong>${info.valid?'✓':'!'}</strong></div><div class="prep-check"><span>◉</span><div><b>Netwerk</b><p>Lokale server verbonden${network.interfaces.length?'':' · voor telefoons is een gedeeld netwerk nodig'}.</p><label>Verbindingsadres<select id="prep-interface">${(network.interfaces.length?network.interfaces:[{name:'Alleen deze laptop',address:'127.0.0.1'}]).map(n=>`<option value="${esc(n.address)}">${esc(n.name)} · ${esc(n.address)}</option>`).join('')}</select></label><div class="prep-phone-check"><img width="72" height="72" alt="QR-code voor het spelersscherm"><div><a></a><p role="status">Telefoonverbinding controleren…</p></div></div></div></div><div class="prep-check"><span>▣</span><div><b>Presentatiescherm</b><p>Open op de televisie en controleer het beeld.</p><label class="prep-confirm"><input type="checkbox"> Beeld gecontroleerd</label></div><a class="button" href="/stage?setup=1" target="_blank" rel="noopener">Openen ↗</a></div><div class="prep-check"><span>◖</span><div><b>Geluid</b><p>De testtoon speelt via de ingestelde geluidsuitvoer van deze laptop.</p><label class="prep-confirm"><input type="checkbox"> Geluid gecontroleerd</label></div><button id="host-sound-test">Testtoon</button></div><div class="prep-footer"><p>Spelers kunnen pas deelnemen nadat je de lobby opent.</p><button class="primary" id="open-host-lobby" ${info.valid?'':'disabled'}>Lobby openen →</button></div></div>`;
  root.querySelector('#back-host-choice').onclick=choose;root.querySelector('#open-host-lobby').onclick=()=>openLobby();const picker=root.querySelector('#prep-interface');const savedAddress=localStorage.getItem('pps-address');
  if([...picker.options].some(option=>option.value===savedAddress))picker.value=savedAddress;
  const phoneCheck=root.querySelector('.prep-phone-check'),status=phoneCheck.querySelector('[role="status"]');
  const updateAddress=()=>{
   const url=network.interfaces.find(item=>item.address===picker.value)?.url||`http://127.0.0.1:${network.port}/play`;
   phoneCheck.querySelector('img').src='/api/qr?address='+encodeURIComponent(picker.value);
   const link=phoneCheck.querySelector('a');
   link.href=url;
   link.textContent=url;
  };
  picker.onchange=()=>{localStorage.setItem('pps-address',picker.value);updateAddress();};
  updateAddress();
  const checkPhones=async()=>{
   if(disposed||mode!=='preparation'||!status.isConnected)return;
   const result=await getDiagnostics().catch(()=>null);
   if(disposed||mode!=='preparation'||!status.isConnected)return;
   const count=result?.ok?result.playerConnections:null;
   const label=!Number.isInteger(count)?'Telefoonverbinding kon niet worden gecontroleerd.':count===0?'0 telefoons verbonden — scan de QR-code of open het adres op je telefoon om te testen.':count===1?'1 telefoon verbonden ✓':`${count} telefoons verbonden ✓`;
   status.classList.toggle('is-connected',count>0);
   if(status.textContent!==label)status.textContent=label;
   setTimeout(checkPhones,2000);
  };
  void checkPhones();
  root.querySelector('#host-sound-test').onclick=async()=>{try{const context=new AudioContext(),oscillator=context.createOscillator(),gain=context.createGain();gain.gain.setValueAtTime(.08,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.4);oscillator.frequency.value=660;oscillator.connect(gain);gain.connect(context.destination);await context.resume();oscillator.start();oscillator.stop(context.currentTime+.4);oscillator.onended=()=>context.close();}catch{notice('Controleer de geluidsuitvoer en probeer opnieuw.');}};
 };
 const buttons=()=>{const p=state.phase,manual=state.review?.some(r=>r.needsJudgement);let actions=[];
  if(p==='LOBBY')actions=[['preview','Begin de quiz'],['lobbyLock',state.locked?'Aanmelden openen':'Aanmelden sluiten']];
  if(['QUESTION_PREVIEW','QUESTION_ARMED'].includes(p))actions=[['start',`Start vraag ${state.index+1}`]];
   if(p==='QUESTION_ACTIVE')actions=[['lock','Sluit antwoorden'],['pause','Pauzeren'],['addTime','+5 seconden']];
  if(p==='PAUSED')actions=[['resume','Hervatten'],['addTime','+5 seconden'],['lock','Sluit antwoorden']];
  if(p==='QUESTION_LOCKED')actions=[...(!manual?[['reveal','Onthul antwoord']]:[]),...(state.question?.type==='buzzer'?[['reopen','Nieuwe buzzerronde']]:[])];
  if(p==='ANSWER_REVEAL')actions=[['next',state.index+1===state.total?'Naar eindstand':'Volgende vraag klaarzetten'],['leaderboard','Toon klassement']];
  if(p==='LEADERBOARD')actions=[['next',state.index+1===state.total?'Naar eindstand':'Volgende vraag klaarzetten']];
   if(p==='FINISHED')actions=[['finaleStart',state.finale?.mode==='ready'?'Start ceremonie':'Opnieuw afspelen'],...(['ready','playing'].includes(state.finale?.mode)?[['finaleSkip','Ceremonie overslaan']]:[]),[state.finale?.mode==='board'?'finaleSkip':'finaleBoard',state.finale?.mode==='board'?'Toon podium':'Volledig klassement']];
   const icons={finaleStart:'♛',finaleSkip:'▷|',finaleBoard:'☷',preview:'▶',start:'▶',pause:'Ⅱ',resume:'▶',addTime:'◴',lock:'▣',reveal:'◎',reopen:'ϟ',next:'▷|',leaderboard:'♜',lobbyLock:state.locked?'○':'⊘'};
   const primary=p==='FINISHED'&&state.finale?.mode==='playing'?'finaleSkip':actions[0]?.[0];
   return actions.map(([action,label])=>`<button data-command="${action}" class="${primary===action?'primary':action==='lock'?'desk-action-reveal':''}"><span class="desk-action-icon" aria-hidden="true">${icons[action]||'◇'}</span><span>${esc(label)}</span></button>`).join('');
 };
 const tools=()=>`<label class="desk-guide-toggle" title="Een korte uitleg wanneer een vraagtype voor het eerst aan bod komt"><input type="checkbox" id="host-type-intros" ${state.explainTypes!==false?'checked':''}> Vraagtypes uitleggen</label><details data-host-panel="invite"><summary>▦ Uitnodigen / netwerk</summary><div class="desk-popover">${networkPanel()}</div></details><details data-host-panel="media"><summary>◖ Media</summary><div class="desk-popover" data-media-content>Open de mediacontrole om deze lokaal te bekijken.</div></details><details data-host-panel="tests"><summary>⚙ Testen / resultaten</summary><div class="desk-popover"><div class="actions">${[5,10,20,50].map(n=>`<button data-bots="${n}">+${n} bots</button>`).join('')}<button id="clearbots">Bots stoppen</button><button id="diag">Verbindingscontrole</button><button id="export">Resultaat downloaden</button></div><pre id="metrics"></pre></div></details>`;
 const liveAnswers=()=>{const q=state.question;if(!q)return '<p class="desk-empty">Er staat nog geen vraag klaar.</p>';if(!state.players.length)return '<div class="desk-answer-empty"><b>Wachten op de eerste spelers</b><p>Antwoorden verschijnen hier zodra er wordt meegespeeld.</p></div>';if(q.type==='buzzer')return `<h2>Buzzervolgorde <small>Reactietijd vanaf vraagstart</small></h2><ol class="desk-buzzers">${(state.buzzOrder||[]).map(b=>`<li class="${state.ties.includes(b.id)?'is-turn':''}"><b>${b.position}</b><span>${esc(state.players.find(p=>p.id===b.id)?.name||'Speler')}</span><time>${(b.reactionMs/1000).toLocaleString('nl-NL',{minimumFractionDigits:3,maximumFractionDigits:3})} s</time><small>+${b.offsetMs.toFixed(1)} ms</small>${state.phase==='QUESTION_LOCKED'&&state.ties.includes(b.id)&&!state.judged.includes(b.id)?`<button data-judge="${b.id}" data-correct="true">Goed</button><button data-judge="${b.id}" data-correct="false">Fout</button>`:state.judged.includes(b.id)?'<small>Beoordeeld</small>':''}</li>`).join('')||'<li>Wachten op de eerste buzzer…</li>'}</ol>`;
  if(['choice','truefalse','multiple'].includes(q.type)&&['QUESTION_ACTIVE','QUESTION_LOCKED','PAUSED'].includes(state.phase))return `<h2>Live antwoorden <small>Alleen quizmaster</small></h2><div class="desk-distribution">${q.options.map((o,i)=>{const count=state.distribution?.[i]||0,total=Math.max(1,state.answerCount);return `<div class="answer-${i}"><b>${String.fromCharCode(65+i)}</b><span title="${esc(o)}">${esc(o)}</span><i><em style="width:${100*count/total}%"></em></i><strong>${count}</strong></div>`;}).join('')}</div>`;
   if(['QUESTION_PREVIEW','QUESTION_ARMED'].includes(state.phase))return '<p class="desk-empty">Inzendingen verschijnen zodra je de vraag start.</p>';
   return review();
 };
 const participants=()=>{const rows=new Map((state.review||[]).map(r=>[r.id,r])),revealed=['ANSWER_REVEAL','LEADERBOARD','FINISHED'].includes(state.phase);return `<div class="desk-participants-heading"><h2>Deelnemers</h2><span class="desk-person-count"><span data-awaiting></span> ${state.players.length?`${state.question?.type==='buzzer'?state.buzzCount:state.answerCount} / ${state.players.length}`:'Nog geen spelers'}</span></div><div class="desk-participant-grid">${state.players.map(p=>{const r=rows.get(p.id),received=r?.submitted||r?.buzzed,label=!p.online?'Offline':r?.eligible===false?'Volgende vraag':revealed&&r?.isCorrect===true?'Goed':revealed&&r?.isCorrect===false?'Fout':received?'Binnen':['QUESTION_ACTIVE','PAUSED'].includes(state.phase)?'Wachten':['QUESTION_LOCKED','ANSWER_REVEAL','LEADERBOARD','FINISHED'].includes(state.phase)?'Geen antwoord':'Klaar',status=!p.online?'offline':r?.isCorrect===false&&revealed?'wrong':received?'received':'waiting';return `<div class="desk-participant ${status}" title="${esc(p.name+' · '+label)}" aria-label="${esc(p.name+' · '+label)}"><span aria-hidden="true">${avatars[p.avatar]||'★'}</span><b>${esc(p.name)}</b><small>${status==='wrong'?'✕':received?'✓':!p.online?'○':'◷'} ${label}</small></div>`;}).join('')||'<p class="desk-empty">Zodra spelers deelnemen, verschijnen ze hier.</p>'}</div>`;};
 const updateParticipants=()=>{const node=root.querySelector('#host-participants');if(node)node.innerHTML=participants();};
 const updateWaiting=()=>{const node=root.querySelector('[data-awaiting]');if(!node)return;const waiting=(state.review||[]).filter(r=>r.online&&r.eligible!==false&&!r.submitted&&!r.buzzed).length;node.textContent=['QUESTION_ACTIVE','PAUSED'].includes(state.phase)?`${waiting} wachtend ·`:'';};
 let resultsDialog;
 const showResults=(initialId)=>{
  const session=state.session;
  const items=(state.rundown||[]).map((question,index)=>({...question,index}));
  const completed=items.filter(question=>question.status);
  resultsDialog?.close();
  const dialog=document.createElement('dialog');
  resultsDialog=dialog;
  dialog.className='host-results-dialog';
  dialog.setAttribute('aria-labelledby','host-results-title');
  dialog.innerHTML=`<form method="dialog" class="desk-stage-title"><h2 id="host-results-title">Quizresultaten</h2><button aria-label="Resultaten sluiten">Sluiten</button></form><label>Vraag<select id="host-results-question">${items.map(q=>`<option value="${esc(q.id)}" ${q.status?'':'disabled'}>${q.index+1}. ${esc(q.title)}${q.status?'':' (niet gespeeld)'}</option>`).join('')}</select></label><div class="host-result-content" aria-live="polite"></div>`;
  const select=dialog.querySelector('select'),content=dialog.querySelector('.host-result-content');
  select.disabled=!completed.length;
  select.value=initialId??completed[0]?.id??'';
  let latest=0;
  const load=async()=>{
   const requestId=++latest;
   if(!select.value){content.textContent='Er zijn nog geen opgeslagen vraagresultaten.';return;}
   content.textContent='Resultaten laden…';
   try{
    const response=await getQuestionResults(select.value);
    if(requestId!==latest||!dialog.open||state.session!==session)return;
    if(!response.ok){content.textContent=response.error;return;}
    const {status,rows}=response.result;
    const note={skipped:'Deze vraag is overgeslagen.',invalid:'Deze vraag is ongeldig verklaard en telt niet mee.',unfinished:'Deze vraag was nog niet afgerond toen het spel eindigde.'}[status];
    content.innerHTML=(note?`<p>${esc(note)}</p>`:'')+(rows.length?`<div class="table-scroll"><table><thead><tr><th>Speler</th><th>Antwoord</th><th>Beoordeling</th><th>Punten</th></tr></thead><tbody>${rows.map(row=>{
     const verdict=status==='invalid'?'Telt niet mee':!row.submitted?'Geen antwoord':row.correct===true?'Goed':row.correct===false?(row.points>0?'Deels goed':'Fout'):'—';
     return `<tr><td>${esc(row.name)}</td><td>${esc(row.label)}</td><td>${verdict}</td><td>${esc(row.points)}</td></tr>`;
    }).join('')}</tbody></table></div>`:status==='skipped'?'':'<p>Geen inzendingen beschikbaar.</p>');
   }catch{if(requestId===latest&&dialog.open)content.textContent='Resultaten konden niet worden geladen. Probeer het opnieuw.';}
  };
  select.onchange=()=>void load();
  dialog.onclose=()=>{dialog.remove();if(resultsDialog===dialog)resultsDialog=undefined;};
  dialog.dataset.session=session;
  document.body.append(dialog);
  dialog.showModal();
  void load();
 };
 const rundownItem=(item,index)=>{
  const current=index===state.index&&state.phase!=='FINISHED';
  const statusLabel={played:'Afgerond',skipped:'Overgeslagen',invalid:'Ongeldig',unfinished:'Niet afgerond'}[item.status];
  const tag=item.status?'button':'div';
  return `<${tag} data-cue-id="${esc(item.id)}" class="desk-cue ${current?'current':item.status?'completed':'upcoming'}" ${item.status?'type="button" data-cue-results':''} ${current?'aria-current="step"':''}><b>${current?'●':item.status==='played'?'✓':item.status?'–':'○'}<small>${String(index+1).padStart(2,'0')}</small></b><span>${esc(item.title)}<small>${esc(item.round)} · ${esc(questionTypes[item.type]||'Vraag')}${statusLabel?' · '+statusLabel:''}</small></span></${tag}>`;
 };
 const questionMenu=()=>{
  const action=['QUESTION_PREVIEW','QUESTION_ARMED'].includes(state.phase)?'skipQuestion':['QUESTION_ACTIVE','PAUSED','QUESTION_LOCKED'].includes(state.phase)?'invalidateQuestion':null;
  return action?`<details data-host-panel="question"><summary aria-label="Vraagacties">⋮ Vraagacties</summary><div class="desk-popover"><button type="button" data-question-action="${action}">${action==='skipQuestion'?'Vraag overslaan':'Vraag ongeldig verklaren'}</button></div></details>`:'';
 };
 const bind=()=>{root.querySelector('#host-results')?.addEventListener('click',()=>showResults());
  root.querySelectorAll('[data-cue-results]').forEach(button=>button.onclick=()=>showResults(button.dataset.cueId));
  root.querySelectorAll('[data-question-action]').forEach(button=>button.onclick=()=>{button.closest('details').open=false;void command(button.dataset.questionAction,{round:state.round});});
  const roster=root.querySelector('.desk-buzzer-roster');if(roster)roster.ontoggle=()=>{buzzerRosterOpen=roster.open;};const guide=root.querySelector('#host-type-intros');if(guide)guide.onchange=()=>command('typeIntros',{enabled:guide.checked});const full=root.querySelector('#host-preview-fullscreen');if(full){full.onclick=()=>{const expanded=previewExpanded=root.querySelector('.desk-stage-card').classList.toggle('is-expanded');full.setAttribute('aria-expanded',String(expanded));full.setAttribute('aria-label',expanded?'Stagepreview verkleinen':'Stagepreview vergroten');full.textContent=expanded?'✕':'⛶';};root.querySelector('.desk-stage-card').onkeydown=e=>{if(e.key==='Escape'&&full.getAttribute('aria-expanded')==='true'){full.click();full.focus();}};}root.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>command(b.dataset.command));root.querySelectorAll('[data-judge]').forEach(b=>b.onclick=()=>command('judge',{player:b.dataset.judge,correct:b.dataset.correct==='true'}));if(root.querySelector('#host-choose'))root.querySelector('#host-choose').onclick=choose;if(root.querySelector('#host-prepare-again'))root.querySelector('#host-prepare-again').onclick=()=>prepare(state.quizId);if(root.querySelector('#buzzer-mode'))root.querySelector('#buzzer-mode').onchange=e=>command('buzzerMode',{mode:e.target.value});bindTools(root);const mediaPanel=root.querySelector('[data-host-panel=media]');if(mediaPanel)mediaPanel.ontoggle=e=>{if(e.target.open){const node=e.target.querySelector('[data-media-content]');if(!node.dataset.loaded){node.dataset.loaded='1';node.innerHTML=state.question?.media?media(state.question.media):'<p>Deze vraag heeft geen media.</p>';}}else{e.target.querySelectorAll('audio,video').forEach(node=>node.pause());const node=e.target.querySelector('[data-media-content]');node.innerHTML='Open de mediacontrole om deze lokaal te bekijken.';delete node.dataset.loaded;}};};
 const standings=()=>{let position=0;return `<ol class="desk-leaderboard">${state.players.map((p,i)=>{if(!i||state.players[i-1].score!==p.score)position=i+1;return `<li><b class="desk-position">${position}</b><span class="desk-avatar" aria-hidden="true">${avatars[p.avatar]||'★'}</span><span class="desk-player-name">${esc(p.name)}</span><strong>${p.score.toLocaleString('nl-NL')}</strong></li>`;}).join('')||'<li class="desk-empty"><span>Het klassement verschijnt zodra spelers deelnemen.</span></li>'}</ol>`;};
 const renderSession=()=>{
  if(resultsDialog&&resultsDialog.dataset.session!==state.session)resultsDialog.close();
  const focusedCommand=document.activeElement?.closest('.desk-main-actions [data-command]')?.dataset.command;
  const openPanels=renderedPhase===state.phase?[...root.querySelectorAll('details[data-host-panel][open]')].map(e=>e.dataset.hostPanel):[];renderedPhase=state.phase;rendered=true;root.className='host-session';const p=state.phase,q=state.question,live=p!=='LOBBY';document.body.classList.toggle('host-live',live);root.innerHTML=heading(live?`${phaseLabels[p]}${q?.round?' · '+q.round:''}`:'Lobby',state.title,'<button id="host-choose">Andere quiz kiezen</button><a class="button" href="/stage" target="_blank" rel="noopener">Presentatiescherm ↗</a>')+(!live?`<div class="host-lobby-layout"><section class="desk-panel lobby-invite"><h2>Spelers uitnodigen</h2>${networkPanel()}</section><section class="desk-panel lobby-roster"><h2><span data-online>${state.players.filter(p=>p.online).length}</span> spelers verbonden</h2>${lobby()}<label>Buzzerregels<select id="buzzer-mode"><option value="queue" ${state.buzzerMode==='queue'?'selected':''}>Iedereen mag buzzeren tot de tijd stopt</option><option value="first" ${state.buzzerMode==='first'?'selected':''}>Stop na de eerste buzzers</option></select></label><p>De vraag verschijnt pas nadat jij op Start vraag drukt.</p></section></div>`:`<div class="desk-stats"><span class="desk-phase" data-phase="${p}"><b>${esc(phaseLabels[p])}</b>${esc(q?.round||'De volgende vraag')}</span><span><b>${state.index+1} / ${state.total}</b>Vraag</span><span><b data-online>${state.players.filter(p=>p.online).length}</b>Spelers verbonden</span><span><b id="counts">${q?.type==='buzzer'?state.buzzCount:state.answerCount}</b>${q?.type==='buzzer'?'Buzzers':'Geantwoord'}</span><span><b class="timer" id="timer"></b>Resterend</span></div><div class="desk-workspace"><aside class="desk-rundown"><h2>Draaiboek</h2>${(state.rundown||[]).map(rundownItem).join('')}</aside><section class="desk-center"><section class="desk-question-panel"><div class="desk-question-heading"><h2>Huidige vraag</h2><span>${esc(questionTypes[q?.type]||'Vraag')}</span></div><h3 class="desk-question-title">${esc(q?.title||'De volgende vraag staat klaar')}</h3><p class="desk-correct"><span aria-hidden="true">${q?.manual?'✎':'✓'}</span> ${esc(q?.manual?'Handmatig beoordelen':q?.solutionLabel||'Uitslag volgt uit de inzendingen')}</p><div id="host-live-answers">${p==='FINISHED'&&state.finale?.mode==='ready'?'<p class="desk-guide-note"><b>De finale staat klaar</b><span>Klik onderaan op Start ceremonie. Ook met één speler verschijnt de winnaar na acht seconden.</span></p>':''}${state.typeIntro?`<p class="desk-guide-note"><b>Uitleg op het podium: ${esc(state.typeIntro.title)}</b><span>De uitleg blijft staan tot je de vraag start. De tijd loopt nog niet.</span></p>`:''}${liveAnswers()}</div></section>${q?.type==='buzzer'?`<details class="desk-buzzer-roster" ${buzzerRosterOpen?'open':''}><summary>Deelnemers <span>${state.players.length}</span></summary><section id="host-participants" class="desk-participants-panel">${participants()}</section></details>`:`<section id="host-participants" class="desk-participants-panel">${participants()}</section>`}</section><div class="desk-splitter" role="separator" tabindex="0" aria-label="Breedte van podium en klassement" aria-orientation="vertical" aria-controls="host-stage-preview"></div><aside class="desk-sidebar"><section class="desk-stage-card${previewExpanded?' is-expanded':''}"><div class="desk-stage-title"><h2>Live podium</h2><button type="button" id="host-preview-fullscreen" aria-label="${previewExpanded?'Stagepreview verkleinen':'Stagepreview vergroten'}" aria-expanded="${previewExpanded}">${previewExpanded?'✕':'⛶'}</button></div><div id="host-stage-preview"></div><small>Preview zonder geluid</small></section><section class="desk-standings"><h2>Klassement</h2>${standings()}</section> ${state.next&&p!=='FINISHED'?`<section class="desk-next"><h2>Hierna · Vraag ${state.index+2}</h2><p>${esc(state.next)}</p></section>`:''}</aside></div>`)+`<footer class="desk-bottom"><div class="desk-main-actions">${buttons()}</div><div class="desk-utilities">${p==='FINISHED'?'<button id="host-results" class="primary">Bekijk resultaten</button><button id="host-prepare-again">Opnieuw voorbereiden</button>':''}${questionMenu()}${tools()}${p!=='FINISHED'?'<button data-command="finish" class="desk-finish">Spel beëindigen</button>':''}</div></footer>`;bind();root.querySelectorAll('details[data-host-panel]').forEach(e=>{e.open=openPanels.includes(e.dataset.hostPanel);});root.onclick=e=>{if(!e.target.closest('details[data-host-panel]'))root.querySelectorAll('details[data-host-panel]').forEach(e=>e.open=false);};if(live){bindSplitter();attachPreview();updateWaiting();void loadRundownThumbnails();}
  if(focusedCommand){const actions=root.querySelector('.desk-main-actions');(actions?.querySelector('[data-command="'+focusedCommand+'"]')||actions?.querySelector('.primary'))?.focus({preventScroll:true});}root.querySelector('.desk-cue.current')?.scrollIntoView({block:'nearest'});};
 return {update(s){state=s;if(mode==='joining'){if(s.session===expected&&s.quizId===chosen.quiz.id&&s.lobbyOpen){mode='session';renderSession();}return;}if(mode==='session'){renderSession();return;}if(!rendered){const id=new URLSearchParams(location.search).get('prepare');rendered=true;if(id)void prepare(id);else choose();}},answers(data){if(!state||data.round!==state.round)return;Object.assign(state,{review:data.review,distribution:data.distribution,buzzOrder:data.buzzOrder,answerCount:data.review.filter(r=>r.submitted).length,buzzCount:data.review.filter(r=>r.buzzed).length});const countNode=root.querySelector('#counts');if(countNode)countNode.textContent=String(state.question?.type==='buzzer'?state.buzzCount:state.answerCount);const target=root.querySelector('#host-live-answers');if(target){target.innerHTML=liveAnswers();bind();}const actions=root.querySelector('.desk-main-actions');if(actions&&state.phase!=='FINISHED'){const markup=buttons();if(actions.innerHTML!==markup)actions.innerHTML=markup;}updateParticipants();updateWaiting();bind();},counts(data){if(!state||data.round!==state.round)return;Object.assign(state,data);const node=root.querySelector('#counts');if(node)node.textContent=String(state.question?.type==='buzzer'?state.buzzCount:state.answerCount);frame?.contentWindow?.postMessage({type:'host:counts',data},location.origin);},dispose(){disposed=true;serial++;observer?.disconnect();splitObserver?.disconnect();window.removeEventListener('message',receive);}};
}
