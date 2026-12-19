// Client presentation metadata. Validation and scoring live in the server registry.
export const questionTypes={choice:'Meerkeuze',truefalse:'Waar of onwaar',multiple:'Meerdere juiste antwoorden',text:'Open antwoord',numeric:'Getal invoeren',estimate:'Schatting',ranking:'Zet in de juiste volgorde',vote:'Stem op een speler',poll:'Stem op een antwoord',majority:'Meerderheid',minority:'Minderheid',word:'Woordwolk',buzzer:'Buzzer Arena'};
export const isClassic=q=>['choice','truefalse','buzzer'].includes(q.type);
export const isInput=q=>!isClassic(q);
export function formatAnswer(q,value,players=[]){if(value===null||value===undefined)return '';if(Array.isArray(value))return value.map(i=>q.options[i]).join(q.type==='ranking'?' → ':' · ');if(q.type==='vote')return players.find(p=>p.id===value)?.name||'Deelnemer';if(typeof value==='number'&&!['numeric','estimate'].includes(q.type))return q.options[value]??'';return String(value)+(q.unit?' '+q.unit:'');}
const numberPattern=/^(?:\+|-)?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;
let draftKey='',draft,touched=false;
function getDraft(s){const key=s.session+':'+s.round;if(key!==draftKey){draftKey=key;touched=false;draft=s.question.type==='multiple'?[]:s.question.type==='ranking'?Array.from({length:s.question.options.length},(_,i)=>i):'';if(Array.isArray(draft)&&s.question.type==='ranking')for(let i=draft.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[draft[i],draft[j]]=[draft[j],draft[i]];}}return draft;}
export function getAnswerDraft(s){
 getDraft(s);
 const result=validateDraft(s.question,draft);
 return {...result,touched,valid:!result.error};
}
function validateDraft(q,draft){
 if(q.type==='multiple'&&!draft.length)return {error:'Kies minstens één antwoord.'};let value=draft;if(['numeric','estimate'].includes(q.type)){const text=String(value).trim();if(!numberPattern.test(text))return {error:'Vul een geldig getal in.'};value=Number(text.replace(',','.'));if(!Number.isFinite(value)||Math.abs(value)>1e15)return {error:'Dit getal is te groot.'};}else if(typeof value==='string'&&!value.trim())return {error:'Vul eerst je antwoord in.'};return {value:Array.isArray(value)?[...value]:value};
}
export function inputView(s,me,escape){const q=s.question,value=getDraft(s),disabled=s.phase!=='QUESTION_ACTIVE'?'disabled':'';
 if(q.type==='multiple')return `<div class="type-input"><p class="type-hint">Kies alle juiste antwoorden${q.partial?' · deels goed levert ook punten op':''}.</p><div class="options">${q.options.map((o,i)=>`<button type="button" class="answer-card answer-${i} ${value.includes(i)?'selected':''}" data-multiple="${i}" aria-pressed="${value.includes(i)}" ${disabled}><span class="answer-letter">${String.fromCharCode(65+i)}</span><span class="answer-text">${escape(o)}<small class="selection-label" aria-hidden="true">Gekozen</small></span><span class="multi-selection" aria-hidden="true">${value.includes(i)?'✓':''}</span></button>`).join('')}</div><button id="send-typed" class="primary type-submit" ${disabled}>Antwoorden insturen</button><p class="type-error" role="alert"></p></div>`;
 if(q.type==='ranking')return `<div class="type-input"><p class="type-hint" id="ranking-help">Sleep de antwoorden of gebruik de pijlen.</p><ol class="ranking-input">${value.map((id,i)=>`<li data-sort-id="${id}"><b>${i+1}</b><span>${escape(q.options[id])}</span>${[[-1,'omhoog','↑'],[1,'omlaag','↓']].map(([direction,label,icon])=>`<button type="button" data-rank-direction="${direction}" aria-label="${escape(q.options[id])} ${label}" aria-disabled="${i+direction<0||i+direction>=value.length}" ${disabled}>${icon}</button>`).join('')}<button type="button" class="ranking-grip" aria-label="Verplaats ${escape(q.options[id])}" aria-describedby="ranking-help" ${disabled}>⠿</button></li>`).join('')}</ol><p class="ranking-status" role="status" aria-live="polite"></p><button id="send-typed" class="primary type-submit" ${disabled}>Volgorde insturen</button><p class="type-error" role="alert"></p></div>`;
 if(q.type==='vote')return `<div class="type-input"><p class="type-hint">Stem anoniem op een speler.</p><div class="vote-input">${s.players.filter(p=>q.allowSelfVote||p.id!==me.id).map(p=>`<button data-vote="${escape(p.id)}" ${disabled}>${escape(p.name)}</button>`).join('')||'<p>Er is nog geen andere speler om op te stemmen.</p>'}</div></div>`;
 if(['majority','minority','poll'].includes(q.type))return `<div class="type-input"><p class="type-hint">${q.type==='poll'?'Stem anoniem op een antwoord.':q.type==='majority'?'Kies wat de meeste spelers kiezen.':'Kies een antwoord dat zo min mogelijk anderen kiezen.'}</p><div class="options">${q.options.map((o,i)=>`<button class="answer-card answer-${i}" data-answer="${i}" ${disabled}><span class="answer-letter">${String.fromCharCode(65+i)}</span><span>${escape(o)}</span></button>`).join('')}</div></div>`;
 const number=['numeric','estimate'].includes(q.type);return `<form class="type-input" id="typed-form"><label for="typed-answer">${q.type==='word'?'Jouw woord':q.type==='estimate'?'Jouw schatting':number?'Jouw antwoord'+(q.unit?' ('+escape(q.unit)+')':''):'Jouw antwoord'}<input id="typed-answer" type="text" ${number?`inputmode="text" pattern="\\s*(?:${numberPattern.source.slice(1,-1)})\\s*"`:`autocomplete="off" autocorrect="off" autocapitalize="${q.type==='word'?'none':'sentences'}"`} maxlength="${q.type==='word'?60:300}" value="${escape(value)}" required ${disabled}></label><p class="type-hint">${q.type==='estimate'?'Hoe dichterbij, hoe meer punten.':q.type==='word'?'Je inzending verschijnt straks op het podium.':q.manual?'De quizmaster beoordeelt je antwoord.':number?'Gebruik eventueel een komma voor decimalen.':''}</p><p class="type-error" role="alert"></p><button id="send-typed" class="primary type-submit" ${disabled}>${q.type==='word'?'Woord insturen':'Antwoord insturen'}</button></form>`;
}
export function bindInputs(root,s,me,{escape,submit}){const q=s.question;if(!q)return;getDraft(s);const error=text=>{const e=root.querySelector('.type-error');if(e)e.textContent=text;};
 root.querySelectorAll('[data-multiple]').forEach(button=>button.onclick=()=>{const id=Number(button.dataset.multiple);touched=true;draft=draft.includes(id)?draft.filter(i=>i!==id):[...draft,id];button.classList.toggle('selected',draft.includes(id));button.setAttribute('aria-pressed',String(draft.includes(id)));button.querySelector('.multi-selection').textContent=draft.includes(id)?'✓':'';});
 const order=root.querySelector('.ranking-input');if(order&&s.phase==='QUESTION_ACTIVE'){
  let drag;const announce=id=>{order.parentElement.querySelector('.ranking-status').textContent=`${q.options[id]} staat op plaats ${draft.indexOf(id)+1}.`;};
  const arrange=()=>{
   const nodes=new Map([...order.children].map(node=>[Number(node.dataset.sortId),node]));
   draft.forEach((id,i)=>{
    const node=nodes.get(id);
    node.querySelector('b').textContent=i+1;
    node.querySelector('[data-rank-direction="-1"]').setAttribute('aria-disabled',String(i===0));
    node.querySelector('[data-rank-direction="1"]').setAttribute('aria-disabled',String(i===draft.length-1));
    order.append(node);
   });
  };
  const move=(id,to)=>{const from=draft.indexOf(id);if(from===to||to<0||to>=draft.length)return false;touched=true;draft.splice(from,1);draft.splice(to,0,id);arrange();return true;};
  order.onpointerdown=e=>{const grip=e.target.closest('.ranking-grip');if(!grip||e.button!==0)return;e.preventDefault();const node=grip.closest('[data-sort-id]');drag={id:Number(node.dataset.sortId),before:[...draft],touched};node.classList.add('is-dragging');order.setPointerCapture(e.pointerId);};
  order.onpointermove=e=>{if(!drag||!order.hasPointerCapture(e.pointerId))return;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-sort-id]');if(target&&order.contains(target))move(drag.id,draft.indexOf(Number(target.dataset.sortId)));const rect=order.getBoundingClientRect();if(e.clientY<rect.top+24)order.scrollTop-=8;if(e.clientY>rect.bottom-24)order.scrollTop+=8;};
  const end=(e,cancel=false)=>{if(!drag)return;if(!order.isConnected){drag=undefined;return;}if(cancel){draft=drag.before;touched=drag.touched;arrange();}order.querySelector('.is-dragging')?.classList.remove('is-dragging');announce(drag.id);drag=undefined;if(order.hasPointerCapture(e.pointerId))order.releasePointerCapture(e.pointerId);};
  order.onpointerup=e=>end(e);order.onpointercancel=e=>end(e,true);
  const nudge=(control,direction)=>{
   const id=Number(control.closest('[data-sort-id]').dataset.sortId);
   if(move(id,draft.indexOf(id)+direction)){control.focus({preventScroll:true});announce(id);}
  };
  order.querySelectorAll('.ranking-grip').forEach(grip=>grip.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();nudge(grip,e.key==='ArrowUp'?-1:1);});
  order.querySelectorAll('[data-rank-direction]').forEach(button=>button.onclick=()=>nudge(button,Number(button.dataset.rankDirection)));
 }

 root.querySelectorAll('[data-vote]').forEach(button=>button.onclick=()=>submit(button.dataset.vote,false));
 const input=root.querySelector('#typed-answer');if(input)input.oninput=()=>{touched=true;draft=input.value;error('');};
 const send=event=>{event?.preventDefault();if(s.phase!=='QUESTION_ACTIVE')return;const answer=getAnswerDraft(s);if(answer.error){error(answer.error);return;}submit(answer.value,false);};
 if(root.querySelector('#typed-form'))root.querySelector('#typed-form').onsubmit=send;else if(root.querySelector('#send-typed'))root.querySelector('#send-typed').onclick=send;
}
