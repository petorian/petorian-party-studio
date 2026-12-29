import {confirmAction} from './confirm-action.js?v=review-3';
import {attachPreview} from './studio-preview.js?v=studio-layout-1';
import {showTypeLibrary,typeInfo,moveQuestion,shuffleQuestions,groupQuestionsByRound,insertQuestion,questionDropIndex,answerShuffleStatus,renameRound,moveRound} from './studio-library.js?v=round-settings';
import {questionTypes} from './question-ui.js?v=navigation-16';
import {templates,templateLabel,editorFields,scoreFields,presetField,bindEditorFields,configureType} from './question-editor.js?v=review-6';
export function mediaFromLink(value){
 const u=new URL(value.trim());
 if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Gebruik een volledige https-link.');
 let id;
 if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(u.hostname)){
  id=u.hostname==='youtu.be'?u.pathname.slice(1):u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.split('/')[2];
  if(!/^[A-Za-z0-9_-]{11}$/.test(id??''))throw Error('Deze YouTube-link is niet geldig.');
  return {kind:'embed',src:'https://www.youtube-nocookie.com/embed/'+id};
 }
 if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(u.hostname)){
  id=u.pathname.split('/').filter(Boolean).at(-1);if(!/^[0-9]+$/.test(id??''))throw Error('Deze Vimeo-link is niet geldig.');
  return {kind:'embed',src:'https://player.vimeo.com/video/'+id};
 }
 return {kind:'image',src:u.href};
}
export async function openStudio(root,{uuid,escape,notice}){
 document.querySelector('#connection').textContent='● Verbonden';
 let quiz,library=[],selected=0,dirty=false,busy=false,message='',conflict,busyControls=[],preview,panelObserver,collapsedRounds=new Set();
 const defaultLayout={mode:'combined',outline:'rows',rounds:true,properties:true,roundsWidth:null,propertiesWidth:null};
 const layout={...defaultLayout};
 const panels={rounds:{id:'studio-rounds',label:'Rondes',edge:9},properties:{id:'studio-properties',label:'Eigenschappen',edge:15}};
 const panelIcon=panel=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M${panels[panel].edge} 4v16"/></svg>`;
 const panelToggle=(panel,rail=false)=>`<button type="button" class="${rail?'studio-rail':'studio-panel-toggle'}" data-studio-panel="${panel}" aria-controls="${panels[panel].id}">${panelIcon(panel)}</button>`;
 const panelSplitter=panel=>`<div class="studio-panel-splitter" data-studio-split="${panel}" role="separator" aria-label="Breedte ${panels[panel].label.toLowerCase()}" aria-controls="${panels[panel].id}" aria-orientation="vertical" tabindex="0"></div>`;
 try {
  const saved=JSON.parse(localStorage.getItem('pps-studio-layout')||'null');
  if(['edit','combined','test'].includes(saved?.mode))layout.mode=saved.mode;
  if(saved?.outline==='tiles')layout.outline='tiles';
  for(const panel of Object.keys(panels)){
   if(typeof saved?.[panel]==='boolean')layout[panel]=saved[panel];
   const width=saved?.[panel+'Width'];
   if(Number.isFinite(width)&&width>0)layout[panel+'Width']=width;
  }
 } catch { /* The editor also works without stored preferences. */ }
 const applyLayout=()=>{
  const workspace=root.querySelector('.creative-workspace');
  workspace.dataset.studioMode=layout.mode;
  workspace.dataset.outline=layout.outline;
  for(const [panel,{id,label}] of Object.entries(panels)){
   workspace.querySelector('#'+id).hidden=!layout[panel];
   workspace.querySelector('[data-studio-split="'+panel+'"]').hidden=!layout[panel];
   const width=layout[panel+'Width'];
   if(width===null)workspace.style.removeProperty('--studio-'+panel+'-width');
   else workspace.style.setProperty('--studio-'+panel+'-width',width+'px');
   workspace.querySelectorAll('[data-studio-panel="'+panel+'"]').forEach(button=>{
    if(button.classList.contains('studio-rail'))button.hidden=layout[panel];
    const description=label+(layout[panel]?' inklappen':' openen');
    button.setAttribute('aria-expanded',String(layout[panel]));
    button.setAttribute('aria-label',description);
    button.title=description;
   });
  }
  root.querySelectorAll('[data-studio-mode-button]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.studioModeButton===layout.mode)));
  root.querySelector('[data-studio-outline]').setAttribute('aria-pressed',String(layout.outline==='tiles'));
  if(layout.mode==='edit')preview?.pause();
 };
 const rememberLayout=()=>{
  try {localStorage.setItem('pps-studio-layout',JSON.stringify(layout));} catch { /* Apply for this page. */ }
 };
 const bindPanelSplitters=workspace=>{
  panelObserver?.disconnect();
  const updates=[];
  workspace.querySelectorAll('[data-studio-split]').forEach(splitter=>{
   const panel=splitter.dataset.studioSplit;
   const aside=workspace.querySelector('#'+panels[panel].id);
   const direction=panel==='rounds'?1:-1;
   const limits=()=>{
    const css=getComputedStyle(workspace);
    const min=parseFloat(css.getPropertyValue('--studio-'+panel+'-min'));
    const cap=parseFloat(css.getPropertyValue('--studio-'+panel+'-max'));
    const share=parseFloat(css.getPropertyValue('--studio-panel-share'))/100;
    return [min,Math.max(min,Math.floor(Math.min(cap,workspace.clientWidth*share)))];
   };
   const announce=()=>{
    const [min,max]=limits();
    splitter.setAttribute('aria-valuemin',min);
    splitter.setAttribute('aria-valuemax',max);
    splitter.setAttribute('aria-valuenow',Math.round(aside.getBoundingClientRect().width)||min);
   };
   updates.push(announce);
   const resize=value=>{
    const [min,max]=limits();
    const width=Math.round(Math.max(min,Math.min(max,value)));
    layout[panel+'Width']=width;
    workspace.style.setProperty('--studio-'+panel+'-width',width+'px');
    announce();
   };
   let drag;
   splitter.onpointerdown=e=>{
    if(e.button!==0||drag)return;
    e.preventDefault();
    splitter.focus({preventScroll:true});
    drag={id:e.pointerId,x:e.clientX,width:aside.getBoundingClientRect().width};
    splitter.setPointerCapture(e.pointerId);
    workspace.classList.add('is-panel-resizing');
   };
   splitter.onpointermove=e=>{if(drag?.id===e.pointerId)resize(drag.width+(e.clientX-drag.x)*direction);};
   splitter.onlostpointercapture=()=>{
    if(!drag)return;
    drag=null;
    workspace.classList.remove('is-panel-resizing');
    rememberLayout();
   };
   splitter.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const width=aside.getBoundingClientRect().width;
    resize(e.key==='Home'?0:e.key==='End'?Infinity:width+(e.key==='ArrowRight'?10:-10)*direction);
    rememberLayout();
   };
  });
  panelObserver=new ResizeObserver(()=>updates.forEach(update=>update()));
  panelObserver.observe(workspace);
  workspace.querySelectorAll('.round-panel,.properties-panel').forEach(panel=>panelObserver.observe(panel));
 };
 const emptyQuestion=(round='Ronde 1')=>({id:uuid(),round,title:'',type:'choice',options:['',''],correct:0,seconds:20,base:500,bonus:500});
 const fresh=()=>({id:uuid(),title:'Mijn quiz',autoReveal:true,questions:[emptyQuestion()]});
 const api=async(url,options)=>{const response=await fetch(url,options);const value=await response.json();if(!response.ok){const error=Error(value.error||'Dit is niet gelukt. Probeer opnieuw.');error.detail=value;throw error;}return value;};
 const changed=()=>{dirty=true;message='';root.querySelector('#save-status').textContent='Wijzigingen nog niet bewaard';const summary=root.querySelector('#quiz-settings-name');if(summary)summary.textContent=quiz.title;updateOutline();updatePreview();updateValidation();};
 const updateOutline=()=>{
  root.querySelectorAll('[data-question]').forEach(button=>{const i=Number(button.dataset.question);button.querySelector('.thumb-title').textContent=quiz.questions[i].title||'Nieuwe vraag';});
 };
 const updatePreview=()=>preview?.update();
 const setBusy=value=>{busy=value;if(value){busyControls=[...root.querySelectorAll('button,input,textarea,select')].map(element=>[element,element.disabled]);busyControls.forEach(([element])=>element.disabled=true);}else{busyControls.forEach(([element,disabled])=>{if(element.isConnected)element.disabled=disabled;});busyControls=[];}};
 const render=()=>{
 const previewRatio=root.querySelector('.creative-workspace')?.dataset.previewRatio||'';const outlineScroll=root.querySelector('.round-panel')?.scrollTop||0;
 const activeId=quiz.questions[selected].id;
 if(groupQuestionsByRound(quiz.questions)){
  selected=quiz.questions.findIndex(question=>question.id===activeId);
  dirty=true;
  message='Volgorde per ronde hersteld · nog niet bewaard';
 }
 const q=quiz.questions[selected];if(q.type==='ranking')q.correctValues=q.options.map((_,i)=>i);const rounds=[...new Set(quiz.questions.map(q=>q.round).filter(Boolean))];
 const info=typeInfo(q),canShuffle=['choice','multiple','buzzer','truefalse','poll','majority','minority'].includes(q.type);preview?.dispose();
 root.innerHTML=`<div class="studio-toolbar"><a class="back-library" href="/studio">← Mijn quizzen</a><div class="studio-brand"><div><b>Quiz bewerken</b><span id="quiz-settings-name">${escape(quiz.title)}</span></div></div><div class="studio-toolbar-actions"><span id="save-status" role="status">${escape(message||(dirty?'Niet bewaard':'Klaar om te bewerken'))}</span><button id="quiz-settings-button" aria-label="Quizinstellingen">⚙ Quiz</button><button id="save-quiz">Bewaren</button><button class="primary" id="start-quiz">Bewaren en starten →</button></div></div>
 <div class="creative-workspace" data-preview-ratio="${previewRatio}">
 ${panelToggle('rounds',true)}${panelToggle('properties',true)}
 ${panelSplitter('rounds')}${panelSplitter('properties')}
 <aside class="round-panel" id="studio-rounds"><div class="panel-caption studio-panel-header">${panelToggle('rounds')}<b>Rondes</b><button id="new-round" aria-label="Ronde toevoegen">＋ Ronde</button></div><label class="library-picker">Quizbibliotheek<select id="quiz-picker" aria-label="Mijn quizzen"><option value="">Open een quiz…</option>${library.map(item=>`<option value="${escape(item.id)}" ${item.id===quiz.id?'selected':''}>${escape(item.title)}</option>`).join('')}</select></label><button id="new-quiz">Nieuwe quiz</button><div class="studio-outline-tools"><button id="studio-add-question">＋ Vraag</button><button data-studio-outline>Miniaturen</button><button type="button" id="shuffle-questions" title="Vragen binnen elke ronde husselen" ${quiz.questions.length<2?'disabled':''}>⇄ Husselen</button></div><nav class="round-list" aria-label="Vragen">${rounds.map((round,ri)=>`<div class="studio-round-group"><details class="studio-round" data-round="${escape(round)}" ${collapsedRounds.has(round)?'':'open'}><summary><span>${String(ri+1).padStart(2,'0')} · ${escape(round)}</span><small>${quiz.questions.filter(item=>item.round===round).length}</small></summary><div class="round-questions">${quiz.questions.map((item,i)=>item.round!==round?'':`<div class="question-tile"><button draggable="true" data-question="${i}" data-type="${typeInfo(item).id}" class="question-thumbnail ${i===selected?'current':''}" ${i===selected?'aria-current="step"':''} title="${escape(item.title||'Nieuwe vraag')}"><span class="thumb-meta"><b>${i+1}</b> ${typeInfo(item).icon} ${escape(templateLabel(item.template||item.type))}</span><span class="thumb-art">${item.media?.kind==='image'?`<img src="${escape(item.media.src)}" alt="" loading="lazy">`:`<i aria-hidden="true">${typeInfo(item).icon}</i>`}<span class="thumb-title">${escape(item.title||'Nieuwe vraag')}</span></span></button><details class="question-context"><summary aria-label="Acties voor vraag ${i+1}">⋮</summary><div><button data-duplicate-question="${i}">⧉ Dupliceren</button><button data-delete-question="${i}" ${quiz.questions.length<2?'disabled':''}>⌫ Verwijderen</button><button data-shift-question="${i}" data-direction="-1" ${i===0?'disabled':''}>↑ Omhoog</button><button data-shift-question="${i}" data-direction="1" ${i===quiz.questions.length-1?'disabled':''}>↓ Omlaag</button></div></details></div>`).join('')}</div><button data-add-round="${escape(round)}" class="round-add">＋ Vraag</button></details><details class="question-context round-context"><summary aria-label="Acties voor ronde ${escape(round)}" title="Ronde beheren">⋮</summary><div><button type="button" data-rename-round="${ri}">✎ Naam wijzigen</button><button type="button" data-shift-round="${ri}" data-direction="-1" ${ri===0?'disabled':''}>↑ Omhoog verplaatsen</button><button type="button" data-shift-round="${ri}" data-direction="1" ${ri===rounds.length-1?'disabled':''}>↓ Omlaag verplaatsen</button></div></details></div>`).join('')}</nav></aside>
 <section class="studio-center"><div class="center-caption studio-panel-header"><div class="studio-question-heading"><h1>Vraag ${selected+1}</h1><span>${escape(info.label)}</span></div>
 <div class="studio-heading-controls"><div class="studio-segmented" role="group" aria-label="Werkmodus"><button type="button" data-studio-mode-button="edit">Bewerken</button><button type="button" data-studio-mode-button="combined">Gecombineerd</button><button type="button" data-studio-mode-button="test">Testen</button></div>
 <details class="studio-view-menu"><summary title="Weergave" aria-label="Weergave">⋯</summary><div><button type="button" id="studio-reset-layout">Standaardindeling herstellen</button></div></details></div></div><div id="interactive-preview"></div><div class="preview-splitter" role="separator" aria-label="Preview en vraagbewerking verdelen" aria-orientation="horizontal" aria-valuemin="25" aria-valuemax="65" aria-valuenow="43" tabindex="0"><span></span></div><section class="question-content"><div class="panel-caption"><h2>Vraaginhoud</h2><span>${escape(q.round)}</span></div><label class="sr-only" for="question-title">Wat wil je vragen?</label><textarea id="question-title" rows="2" maxlength="500" placeholder="Wat wil je vragen?">${escape(q.title)}</textarea>${editorFields(q,escape)}<details class="editor-extra" ${!q.media&&templates[q.template]?.kind?'open':''}><summary>Afbeelding, video of geluid <small>${q.media?'✓ toegevoegd':templates[q.template]?.kind?'verplicht':'optioneel'}</small></summary><label>Upload een bestand<input id="media-file" type="file" accept="image/png,image/jpeg,image/gif,image/webp,audio/mpeg,audio/wav,audio/ogg,video/mp4,video/webm"></label><small>Maximaal 50 MB. Uploads werken ook zonder internet.</small><details class="media-link-extra"><summary>Of gebruik een link</summary><label>Afbeelding, YouTube of Vimeo<input id="media-link" type="url" placeholder="https://…"></label><button id="add-media-link">Link toevoegen</button><p class="muted">Links hebben internet nodig. Media verschijnt op het grote scherm.</p></details>${q.media?`<p>✓ ${q.media.kind==='image'?'Afbeelding':q.media.kind==='audio'?'Audio':'Video'} toegevoegd · <a href="${escape(q.media.src)}" target="_blank" rel="noopener">Bekijken ↗</a></p><button id="remove-media">Media verwijderen</button>`:''}</details><details class="editor-extra answer-detail-editor" ${q.explanation||q.answerImage?'open':''}><summary>Bij het juiste antwoord <small>${q.explanation||q.answerImage?'✓ toegevoegd':'optioneel'}</small></summary><p class="muted">Verschijnt pas bij de antwoordonthulling op het podium.</p><label for="answer-explanation">Uitleg</label><textarea id="answer-explanation" rows="3" maxlength="1000" placeholder="Waarom is dit het juiste antwoord?">${escape(q.explanation||'')}</textarea><label>Afbeelding uploaden<input id="answer-image-file" type="file" accept="image/png,image/jpeg,image/gif,image/webp"></label><small>Maximaal 50 MB. Uploads werken ook zonder internet.</small><details class="media-link-extra"><summary>Of gebruik een afbeeldingslink</summary><label>HTTPS-afbeelding<input id="answer-image-link" type="url" placeholder="https://…"></label><button type="button" id="add-answer-image-link">Afbeelding toevoegen</button></details>${q.answerImage?`<figure class="answer-image-preview"><img src="${escape(q.answerImage.src)}" alt="Afbeelding bij het antwoord" loading="lazy"></figure><button type="button" id="remove-answer-image">Afbeelding verwijderen</button>`:''}</details><div class="question-navigation"><button id="previous-question" ${selected===0?'disabled':''}>← Vorige</button><button id="next-question">${selected<quiz.questions.length-1?'Volgende →':'＋ Nieuwe vraag'}</button></div></section></section>
 <aside class="properties-panel" id="studio-properties"><div class="panel-caption studio-panel-header"><h2>Eigenschappen</h2>${panelToggle('properties')}</div><section><label>Vraagtype</label><button id="question-type" data-type="${info.id}" class="type-property"><span>${info.icon}</span><b>${escape(info.label)}</b><small>Wijzigen ›</small></button></section><section><label>Ronde<select id="round-picker">${rounds.map(r=>`<option ${r===q.round?'selected':''} value="${escape(r)}">${escape(r)}</option>`).join('')}<option value="__new__">＋ Nieuwe ronde…</option></select></label><div id="new-round-area" hidden><label>Nieuwe rondenaam<input id="new-round-name" maxlength="100"></label><button id="add-round">Ronde gebruiken</button></div><label>Speeltijd <span class="unit">seconden</span><input id="question-seconds" type="number" min="1" max="300" value="${q.seconds}"></label>${presetField("time-preset","Speeltijd kiezen",[10,20,30,60],"s")}</section>${canShuffle?`<section><label class="editor-check"><input id="shuffle-answers" type="checkbox" ${q.shuffleAnswers!==false?'checked':''} aria-describedby="shuffle-answers-help"> Antwoorden husselen</label><small id="shuffle-answers-help">Per nieuwe spelavond. Uit: behoud de volgorde uit Studio.</small></section>`:''}<section>${scoreFields(q).replace('<details class="editor-extra">','<details class="editor-extra" open>')}</section>${['pixel','blur','zoom'].includes(q.presentation)?`<section class="effect-properties"><h3>${escape(info.label)}</h3><label>Beginsterkte<input id="effect-strength" type="range" min="0" max="1" step="0.05" value="${q.effect?.strength??1}"></label><label>Onthullingssnelheid<input id="effect-speed" type="range" min="0.25" max="3" step="0.25" value="${q.effect?.speed??1}"></label><small>Probeer het effect met de tijdlijn onder de preview.</small></section>`:''}<p class="studio-validation" role="status">${q.title.trim()&&(!templates[q.template]?.kind||q.media)?'✓ Vraag ingevuld · probeer je preview':'○ Vul je vraag en eventuele media aan'}</p><small class="preview-disclaimer">Testen verandert niets aan de actieve spelavond.</small></aside></div>
 <dialog id="quiz-settings-dialog"><form method="dialog"><div class="panel-caption"><h2>Quizinstellingen</h2><button aria-label="Sluiten">×</button></div><label>Quiznaam<input id="quiz-title" maxlength="120" value="${escape(quiz.title)}"></label><label>Antwoord onthullen<select id="reveal-mode"><option value="auto" ${quiz.autoReveal!==false?'selected':''}>Automatisch</option><option value="manual" ${quiz.autoReveal===false?'selected':''}>Door de quizmaster</option></select></label><p class="muted">Automatisch zodra iedereen klaar is of de tijd om is. Bij buzzer en handmatige tekst beoordeelt de quizmaster eerst.</p><label>Antwoorden husselen<select id="shuffle-mode" aria-describedby="shuffle-all-status shuffle-mode-help"><option value="on">Aan bij alle keuzevragen</option><option value="off">Uit bij alle keuzevragen</option><option value="mixed" disabled>Verschilt per vraag</option></select></label><p class="muted" id="shuffle-mode-help">Een keuze voor alle vragen past de bestaande keuzevragen aan. Je kunt daarna per vraag afwijken bij Eigenschappen.</p><p id="shuffle-all-status" class="muted" role="status"></p><button class="primary">Gereed</button></form></dialog>`;
  const byId=id=>root.querySelector('#'+id);
  const workspace=root.querySelector('.creative-workspace');
  workspace.addEventListener('click',e=>{
   const button=e.target.closest('button');
   if(!button)return;
   const panel=button.dataset.studioPanel;
   if(button.id==='studio-reset-layout'){
    Object.assign(layout,defaultLayout);
    preview?.resetLayout();
    const menu=button.closest('details');
    menu.open=false;
    menu.querySelector('summary').focus();

   }else if(button.dataset.studioModeButton)layout.mode=button.dataset.studioModeButton;
   else if(panel)layout[panel]=!layout[panel];
   else return;
   applyLayout();rememberLayout();
   if(panel){
    const toolbarButton=workspace.querySelector('.studio-panel-toggle[data-studio-panel="'+panel+'"]');
    const railButton=workspace.querySelector('.studio-rail[data-studio-panel="'+panel+'"]');
    (toolbarButton.getClientRects().length?toolbarButton:railButton).focus({preventScroll:true});
   }
  });
  root.querySelector('[data-studio-outline]').onclick=()=>{layout.outline=layout.outline==='tiles'?'rows':'tiles';applyLayout();rememberLayout();};
  applyLayout();
  bindPanelSplitters(workspace);
 root.querySelector('.back-library').onclick=e=>{if(!dirty)return;e.preventDefault();const dialog=document.createElement('dialog');dialog.className='library-dialog';dialog.innerHTML='<h2>Wijzigingen nog niet bewaard</h2><p>Wil je je wijzigingen bewaren voordat je teruggaat naar Mijn quizzen?</p><div class="actions"><button data-stay>Verder bewerken</button><button data-discard>Niet bewaren</button><button class="primary" data-save-back>Bewaren en terug</button></div>';root.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-stay]').onclick=()=>dialog.close();dialog.querySelector('[data-discard]').onclick=()=>{dirty=false;location.href='/studio';};dialog.querySelector('[data-save-back]').onclick=async()=>{await save(false);if(!dirty)location.href='/studio';};dialog.showModal();};
 const shuffleStatus=()=>{const {total,enabled,mode}=answerShuffleStatus(quiz.questions);byId('shuffle-mode').value=mode;byId('shuffle-mode').disabled=!total;byId('shuffle-all-status').textContent=total?`Antwoorden husselen staat aan bij ${enabled} van de ${total} keuzevragen.`:'Deze quiz heeft nog geen keuzevragen.';};
 shuffleStatus();
 byId('quiz-settings-button').onclick=()=>byId('quiz-settings-dialog').showModal();
 if(byId('shuffle-answers'))byId('shuffle-answers').onchange=e=>{q.shuffleAnswers=e.target.checked;shuffleStatus();changed();};
 byId('shuffle-mode').onchange=e=>{const enabled=e.target.value==='on';quiz.questions.forEach(item=>{if(['choice','multiple','buzzer','truefalse','poll','majority','minority'].includes(item.type))item.shuffleAnswers=enabled;});if(byId('shuffle-answers'))byId('shuffle-answers').checked=enabled;shuffleStatus();changed();};
 byId('reveal-mode').onchange=e=>{quiz.autoReveal=e.target.value==='auto';changed();};
 byId('quiz-title').oninput=e=>{quiz.title=e.target.value;changed();};
 byId('question-title').oninput=e=>{q.title=e.target.value;changed();};
 byId('answer-explanation').oninput=e=>{if(e.target.value.trim())q.explanation=e.target.value;else delete q.explanation;changed();};
 byId('answer-image-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(file.size>50*1024*1024||!['image/png','image/jpeg','image/gif','image/webp'].includes(file.type)){notice('Kies een PNG-, JPG-, GIF- of WebP-afbeelding van maximaal 50 MB.');return;}setBusy(true);try{const image=await api('/api/media',{method:'POST',headers:{'Content-Type':file.type},body:file});if(image.kind!=='image')throw Error('Kies een afbeelding.');q.answerImage=image;dirty=true;message='Afbeelding toegevoegd. Bewaar je quiz.';}catch(error){notice(error.message);}finally{busy=false;render();}};
 byId('add-answer-image-link').onclick=()=>{try{const image=mediaFromLink(byId('answer-image-link').value);if(image.kind!=='image')throw Error('Gebruik een afbeeldingslink, geen video.');q.answerImage=image;dirty=true;render();}catch(error){notice(error.message);}};
 if(byId('remove-answer-image'))byId('remove-answer-image').onclick=()=>{delete q.answerImage;dirty=true;render();};
 byId('question-type').onclick=()=>showTypeLibrary(root,{escape,selected:q.template||q.type,onChoose:type=>{configureType(q,type);dirty=true;render();}});
 bindEditorFields(root,q,{changed,render});
 byId('round-picker').onchange=e=>{if(e.target.value==='__new__'){byId('new-round-area').hidden=false;byId('new-round-name').focus();}else{q.round=e.target.value;byId('new-round-area').hidden=true;changed();}};
 byId('add-round').onclick=()=>{const name=byId('new-round-name').value.trim();if(!name){notice('Geef je ronde een naam.');return;}q.round=rounds.find(r=>r.toLocaleLowerCase('nl')===name.toLocaleLowerCase('nl'))||name;dirty=true;render();};
 root.querySelectorAll('[data-option]').forEach(input=>input.oninput=e=>{q.options[Number(input.dataset.option)]=e.target.value;changed();});
 root.querySelectorAll('[data-correct]').forEach(input=>input.onchange=()=>{const i=Number(input.dataset.correct);if(q.type==='multiple')q.correctValues=input.checked?[...(q.correctValues||[]),i]:(q.correctValues||[]).filter(n=>n!==i);else q.correct=i;changed();});
 root.querySelectorAll('[data-remove-option]').forEach(button=>button.onclick=()=>{const i=Number(button.dataset.removeOption);q.options.splice(i,1);q.correct=q.correct===i?0:q.correct>i?q.correct-1:q.correct;if(q.correctValues)q.correctValues=q.correctValues.filter(n=>n!==i).map(n=>n>i?n-1:n);dirty=true;render();});
 if(byId('add-option'))byId('add-option').onclick=()=>{q.options.push('');dirty=true;render();};
  byId('question-seconds').oninput=e=>{q.seconds=Number(e.target.value);changed();};
  for(const [id,presetId] of [['question-seconds','time-preset'],['score-base','base-preset'],['score-bonus','bonus-preset']]){
   const preset=byId(presetId),field=byId(id);
   if(!preset||!field)continue;
   const chips=[...preset.querySelectorAll('button')];
   const sync=()=>chips.forEach(chip=>chip.setAttribute('aria-pressed',String(field.value!==''&&Number(field.value)===Number(chip.value))));
   sync();
   field.addEventListener('input',sync);
   chips.forEach(chip=>chip.onclick=()=>{
    field.value=chip.value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
   });
  }
 const addQuestion=(round=q.round)=>{if(quiz.questions.length>=200){notice('Een quiz heeft maximaal 200 vragen.');return;}showTypeLibrary(root,{escape,onChoose:type=>{const added=emptyQuestion(round);configureType(added,type);selected=insertQuestion(quiz.questions,added);collapsedRounds.delete(round);if(layout.mode==='test'){layout.mode='combined';rememberLayout();}dirty=true;render();byId('question-title').focus();}});};
 root.querySelectorAll('[data-add-round]').forEach(b=>b.onclick=()=>addQuestion(b.dataset.addRound));
 byId('studio-add-question').onclick=()=>addQuestion();
  byId('next-question').onclick=()=>{if(selected<quiz.questions.length-1){selected++;render();}else addQuestion();};
 byId('shuffle-questions').onclick=()=>{
  const active=q.id;
  shuffleQuestions(quiz.questions);
  selected=quiz.questions.findIndex(question=>question.id===active);
  dirty=true;
  message='Vragen gehusseld binnen de rondes · nog niet bewaard';
  render();
  byId('shuffle-questions').focus();
 };
 byId('previous-question').onclick=()=>{selected--;render();};
 root.querySelectorAll('[data-question]').forEach(button=>button.onclick=()=>{selected=Number(button.dataset.question);message='';render();});
 byId('new-quiz').onclick=async()=>{if(dirty&&!await confirmAction({title:'Nieuwe quiz openen?',text:'Je wijzigingen zijn nog niet bewaard.',label:'Nieuwe quiz openen'}))return;quiz=fresh();history.replaceState(null,'','/studio?new=1');selected=0;dirty=false;message='';render();};
 byId('quiz-picker').onchange=async e=>{if(!e.target.value)return;if(dirty&&!await confirmAction({title:'Andere quiz openen?',text:'Je wijzigingen zijn nog niet bewaard.',label:'Andere quiz openen'})){e.target.value=library.some(item=>item.id===quiz.id)?quiz.id:'';return;}try{quiz=await api('/api/quizzes/'+encodeURIComponent(e.target.value));if(quiz.id==='demo'){quiz.id=uuid();quiz.title+=' — mijn kopie';}history.replaceState(null,'',quiz.id==='demo'?'/studio?new=1':'/studio?quiz='+encodeURIComponent(quiz.id));selected=0;dirty=false;message='';render();}catch(error){notice(error.message);}};
 byId('save-quiz').onclick=()=>save(false);byId('start-quiz').onclick=()=>save(true);
 byId('media-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(file.size>50*1024*1024){notice('Kies een bestand van maximaal 50 MB.');return;}setBusy(true);try{q.media=await api('/api/media',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream'},body:file});dirty=true;message='Media toegevoegd. Bewaar je quiz.';}catch(error){notice(error.message);}finally{busy=false;render();}};
 byId('add-media-link').onclick=()=>{try{q.media=mediaFromLink(byId('media-link').value);dirty=true;render();}catch(error){notice(error.message);}};
 if(byId('remove-media'))byId('remove-media').onclick=()=>{delete q.media;dirty=true;render();};
 let draggedQuestion=null,dropTarget=null;
 const clearDropTarget=()=>{
  root.querySelectorAll('.drop-before,.drop-after').forEach(element=>element.classList.remove('drop-before','drop-after'));
  dropTarget=null;
 };
 const showDropTarget=(round,pointerY)=>{
  clearDropTarget();
  const tiles=[...round.querySelectorAll('.question-tile')];
  const items=tiles.map(tile=>{
   const box=tile.getBoundingClientRect();
   return {index:Number(tile.querySelector('[data-question]').dataset.question),top:box.top,height:box.height};
  });
  const index=questionDropIndex(items,pointerY);
  const next=tiles.find(tile=>Number(tile.querySelector('[data-question]').dataset.question)===index);
  const marker=next||tiles.at(-1)||round.querySelector('[data-add-round]');
  marker.classList.add(next||!tiles.length?'drop-before':'drop-after');
  dropTarget={index:items.length?index:quiz.questions.length,round:round.dataset.round};
 };
 root.querySelectorAll('.studio-round').forEach(round=>{
  round.ontoggle=()=>round.open?collapsedRounds.delete(round.dataset.round):collapsedRounds.add(round.dataset.round);
  round.ondragover=e=>{
   if(draggedQuestion===null)return;
   e.preventDefault();
   e.dataTransfer.dropEffect='move';
   if(!round.open){round.open=true;collapsedRounds.delete(round.dataset.round);}
   showDropTarget(round,e.clientY);
  };
  round.ondragleave=e=>{
   if(!(e.relatedTarget instanceof Node)||!round.contains(e.relatedTarget))clearDropTarget();
  };
  round.ondrop=e=>{
   if(draggedQuestion===null)return;
   e.preventDefault();
   e.stopPropagation();
   showDropTarget(round,e.clientY);
   const source=draggedQuestion,target=dropTarget,active=q.id;
   clearDropTarget();
   draggedQuestion=null;
   if(moveQuestion(quiz.questions,source,target.index,target.round)){
    selected=quiz.questions.findIndex(question=>question.id===active);
    dirty=true;
    message='';
    render();
   }
  };
 });
 root.querySelectorAll('[data-question]').forEach(button=>{
  button.ondragstart=e=>{
   draggedQuestion=Number(button.dataset.question);
   e.dataTransfer.setData('text/plain',button.dataset.question);
   e.dataTransfer.effectAllowed='move';
   button.classList.add('is-dragging');
  };
  button.ondragend=()=>{
   draggedQuestion=null;
   clearDropTarget();
   button.classList.remove('is-dragging');
  };
 });
 const removeQuestion=async index=>{if(quiz.questions.length<2||!await confirmAction({title:'Deze vraag verwijderen?',text:'De vraag wordt uit je quiz gehaald.',label:'Vraag verwijderen'}))return;quiz.questions.splice(index,1);selected=Math.min(selected>index?selected-1:selected,quiz.questions.length-1);dirty=true;render();};
 const duplicateQuestion=index=>{if(quiz.questions.length>=200){notice('Een quiz heeft maximaal 200 vragen.');return;}const copy=structuredClone(quiz.questions[index]);copy.id=uuid();quiz.questions.splice(index+1,0,copy);selected=index+1;dirty=true;render();};
 root.querySelectorAll('[data-duplicate-question]').forEach(b=>b.onclick=()=>duplicateQuestion(Number(b.dataset.duplicateQuestion)));
 root.querySelectorAll('[data-delete-question]').forEach(b=>b.onclick=()=>removeQuestion(Number(b.dataset.deleteQuestion)));
 root.querySelectorAll('[data-shift-question]').forEach(b=>b.onclick=()=>{selected=Number(b.dataset.shiftQuestion);const target=selected+Number(b.dataset.direction),item=quiz.questions[selected];item.round=quiz.questions[target].round;[quiz.questions[selected],quiz.questions[target]]=[quiz.questions[target],item];selected=target;dirty=true;render();});
 root.querySelectorAll('[data-rename-round]').forEach(button=>button.onclick=()=>{
  const round=rounds[Number(button.dataset.renameRound)],dialog=document.createElement('dialog');
  button.closest('details').open=false;
  dialog.className='round-name-dialog';dialog.setAttribute('aria-labelledby','round-name-title');
  dialog.innerHTML=`<form><h2 id="round-name-title">Rondenaam wijzigen</h2><label>Rondenaam<input name="round" maxlength="100" required value="${escape(round)}" autofocus></label><p class="muted">De naam wordt voor alle vragen in deze ronde gewijzigd.</p><p class="round-name-error" role="alert"></p><div class="actions"><button type="button" data-cancel>Annuleren</button><button class="primary">Naam wijzigen</button></div></form>`;
  root.append(dialog);dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>{dialog.remove();if(button.isConnected)button.closest('details').querySelector('summary').focus();};
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();try{const name=renameRound(quiz.questions,round,dialog.querySelector('input').value);if(name===round){dialog.close();return;}if(collapsedRounds.delete(round))collapsedRounds.add(name);dialog.close();dirty=true;message='';render();root.querySelector(`[data-rename-round="${rounds.indexOf(round)}"]`).closest('details').querySelector('summary').focus();}catch(error){dialog.querySelector('.round-name-error').textContent=error.message;}};
  dialog.showModal();dialog.querySelector('input').select();
 });
 root.querySelectorAll('[data-shift-round]').forEach(button=>button.onclick=()=>{const index=Number(button.dataset.shiftRound),direction=Number(button.dataset.direction),active=quiz.questions[selected].id;if(!moveRound(quiz.questions,rounds[index],direction))return;selected=quiz.questions.findIndex(q=>q.id===active);dirty=true;message='';render();const menu=root.querySelector(`[data-rename-round="${index+direction}"]`).closest('details');menu.querySelector('summary').focus();});
 root.querySelectorAll('.question-context').forEach(menu=>menu.ontoggle=()=>{if(menu.open){root.querySelectorAll('.question-context').forEach(other=>{if(other!==menu)other.open=false;});const popup=menu.querySelector('div');popup.style.top='26px';popup.style.bottom='auto';if(popup.getBoundingClientRect().bottom>root.querySelector('.round-panel').getBoundingClientRect().bottom){popup.style.top='auto';popup.style.bottom='26px';}}});
 root.querySelectorAll('[data-question]').forEach(button=>button.oncontextmenu=e=>{e.preventDefault();const menu=button.closest('.question-tile').querySelector('.question-context');menu.open=true;menu.querySelector('summary').focus();});
 root.onclick=e=>{if(!e.target.closest('.question-context'))root.querySelectorAll('.question-context').forEach(menu=>menu.open=false);};
 byId('new-round').onclick=()=>{const dialog=document.createElement('dialog');dialog.innerHTML='<form><h2>Nieuwe ronde</h2><label>Rondenaam<input name="round" maxlength="100" required autofocus></label><div class="actions"><button type="button" data-cancel>Annuleren</button><button class="primary">Vraag toevoegen →</button></div></form>';root.append(dialog);dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const name=dialog.querySelector('input').value.trim();if(!name)return;dialog.close();addQuestion(rounds.find(r=>r.toLocaleLowerCase('nl')===name.toLocaleLowerCase('nl'))||name);};dialog.showModal();};
 for(const [id,key] of [['effect-strength','strength'],['effect-speed','speed']])if(byId(id))byId(id).oninput=e=>{q.effect??={strength:1,speed:1};q.effect[key]=Number(e.target.value);changed();};
  const outline=root.querySelector('.round-panel');
  outline.scrollTop=outlineScroll;
  if(!outline.hidden)root.querySelector('[data-question].current')?.scrollIntoView({block:'nearest'});
 preview=attachPreview(byId('interactive-preview'),()=>quiz.questions[selected],()=>({index:selected,total:quiz.questions.length,roundNumber:rounds.indexOf(q.round)+1}));updateValidation();
 };
 const validationError=()=>{
 if(!quiz.title.trim())return {index:selected,text:'Geef je quiz een naam.',settings:true};
 for(let i=0;i<quiz.questions.length;i++){const q=quiz.questions[i];if(!q.title.trim())return {index:i,text:`Vul de tekst van vraag ${i+1} in.`};if(!q.round.trim())return {index:i,text:`Kies een ronde voor vraag ${i+1}.`};if(q.type==='multiple'&&!q.correctValues?.length)return {index:i,text:'Kies minimaal één juist antwoord.'};if(q.accepted&&(q.accepted.length>30||q.accepted.some(a=>a.length>300)))return {index:i,text:'Gebruik maximaal 30 geldige antwoorden van elk maximaal 300 tekens.'};if(q.type==='text'&&!q.manual&&!q.accepted?.length)return {index:i,text:'Vul geldige antwoorden in of kies handmatig beoordelen.'};if(q.numeric&&(!Number.isFinite(q.numeric.answer)||!Number.isFinite(q.numeric.tolerance)||q.numeric.tolerance<0))return {index:i,text:'Controleer het juiste getal en de tolerantie.'};if(templates[q.template]?.kind&&(!q.media||(templates[q.template].kind==="video"?!['video','embed'].includes(q.media.kind):q.media.kind!==templates[q.template].kind)))return {index:i,text:'Voeg het bij deze vraag passende mediabestand toe.'};if(q.options.some(o=>!o.trim()))return {index:i,text:`Vul alle antwoorden bij vraag ${i+1} in, of verwijder de lege antwoordvelden.`};if(!Number.isFinite(q.base)||!Number.isFinite(q.bonus)||q.base<0||q.bonus<0||q.base>100000||q.bonus>100000)return {index:i,text:'Kies punten tussen 0 en 100000.'};if(!Number.isFinite(q.seconds)||q.seconds<1||q.seconds>300)return {index:i,text:`Kies bij vraag ${i+1} een speeltijd van 1 tot 300 seconden.`};}
 };
 const launch=async()=>{location.href='/host?prepare='+encodeURIComponent(quiz.id);};
 const showConflict=()=>{
 root.querySelector('#launch-dialog')?.remove();
 root.insertAdjacentHTML('beforeend',`<dialog id="launch-dialog"><h2>Er staat nog een spelavond open</h2><p><strong>${escape(conflict.title)}</strong> · ${conflict.players} deelnemers</p><p>Wil je die voortzetten, of afsluiten en jouw quiz starten? Het huidige spel wordt afgesloten. Voor een nieuwe avond melden spelers zich opnieuw aan.</p><div class="actions"><a class="button" href="/host">Terug naar huidig spel</a><button id="cancel-launch">Annuleren</button><button class="primary" id="replace-launch">Afsluiten en nieuwe quiz starten</button></div></dialog>`);
 const dialog=root.querySelector('#launch-dialog');dialog.showModal();root.querySelector('#cancel-launch').onclick=()=>dialog.close();root.querySelector('#replace-launch').onclick=async()=>{const session=conflict.session;dialog.close();setBusy(true);try{await launch(session);}finally{setBusy(false);}};
 };
 const updateValidation=()=>{const el=root.querySelector('.studio-validation');if(!el)return;const issue=validationError();const current=issue&&issue.index===selected;el.textContent=current?'○ '+issue.text:'✓ Vraag klaar om te testen';el.classList.toggle('needs-attention',!!current);};
 const bySettings=()=>root.querySelector('#quiz-settings-dialog').showModal();
 const save=async start=>{
 if(busy)return;const error=validationError();if(error){selected=error.index;message=error.text;if(layout.mode==='test')layout.mode='combined';layout.properties=true;render();if(error.settings)bySettings();notice(error.text);return;}
 setBusy(true);
 try{
  await api('/api/quizzes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(quiz)});
 }catch(error){
  message='Opslaan mislukt: '+error.message;
  root.querySelector('#save-status').textContent=message;
  notice(message);
  setBusy(false);
  return;
 }
 dirty=false;
 history.replaceState(null,'','/studio?quiz='+encodeURIComponent(quiz.id));
 message='Opgeslagen om '+new Intl.DateTimeFormat('nl-NL',{hour:'2-digit',minute:'2-digit'}).format(new Date());
 try{library=await api('/api/quizzes');}catch(error){notice(error.message);}
 setBusy(false);
 render();
 if(start){setBusy(true);try{await launch();}catch(error){notice(error.message);}finally{setBusy(false);}}
 };
 library=await api('/api/quizzes');const openId=new URLSearchParams(location.search).get('quiz');quiz=openId?await api('/api/quizzes/'+encodeURIComponent(openId)):fresh();if(quiz.id==='demo'){quiz.id=uuid();quiz.title+=' — mijn kopie';}render();
 window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
}
