import {bindInputs, formatAnswer, inputView, questionTypes} from './shared/question-ui.js';
import {answerLabel, evaluateAnswer, solution, validateAnswer} from './shared/answer-mechanisms.js';

const questions = [
  {type:'choice', title:'Welke planeet noemen we de rode planeet?', options:['Venus','Mars','Jupiter','Saturnus'], correct:1, bots:[1,3]},
  {type:'multiple', title:'Welke dieren zijn zoogdieren?', options:['Dolfijn','Octopus','Vleermuis','Pinguïn'], correctValues:[0,2], bots:[[0],[0,2]]},
  {type:'ranking', title:'Zet de tijdseenheden van kort naar lang.', options:['Uur','Seconde','Minuut'], correctValues:[1,2,0], bots:[[1,2,0],[2,1,0]]}
];
const players = [
  {id:'you',name:'Jij',avatar:'🦊',score:0},
  {id:'nova',name:'Nova',avatar:'🦄',score:0},
  {id:'milo',name:'Milo',avatar:'🐸',score:0}
];
const stage=document.querySelector('#stage'), player=document.querySelector('#player'), host=document.querySelector('#host');
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let phase='lobby', index=0, session=0, answers=new Map();
const context=id=>({player:id,players:new Set(players.map(p=>p.id)),answers});

function render(focus){
  const q=questions[index];
  const sent=answers.get('you');
  const label=phase==='lobby'?'Lobby':phase==='final'?'Eindstand':`Vraag ${index+1} van ${questions.length}`;
  stage.innerHTML=`<p class="eyebrow">Podium · ${label}</p>`;
  player.innerHTML='<p class="eyebrow">Meespelen · Jij</p>';
  host.innerHTML='<p class="eyebrow">Quizmaster</p>';
  let action, title;
  if(phase==='lobby'){
    stage.innerHTML+='<h2>De grote demoquiz</h2><p>🦊 Jij · 🦄 Nova · 🐸 Milo</p>';
    player.innerHTML+='<p>Je zit in de lobby. Begin de quiz wanneer je klaar bent.</p>';
    action=start; title='Start de quiz';
  } else if(phase==='final'){
    const rows=[...players].sort((a,b)=>b.score-a.score);
    stage.innerHTML+=`<h2>Grand Finale</h2><ol class="scoreboard">${rows.map(p=>`<li value="${1+rows.filter(other=>other.score>p.score).length}">${p.avatar} ${p.name} · ${p.score} punten</li>`).join('')}</ol>`;
    player.innerHTML+=`<h2>${players[0].score} punten</h2><p>Bedankt voor het meespelen.</p>`;
    action=reset; title='Speel opnieuw';
  } else {
    stage.innerHTML+=`<h2>${esc(q.title)}</h2><p>${esc(questionTypes[q.type])}</p>`;
    if(phase==='reveal'){
      stage.innerHTML+=`<p class="result">Juiste antwoord · ${esc(answerLabel(q,solution(q)))}</p>`;
      player.innerHTML+=sent?`<p>Jouw antwoord · ${esc(formatAnswer(q,sent.value))}</p><p class="result">+${sent.points} punten</p>`:'<p>Je hebt deze vraag overgeslagen.</p>';
      action=next;title=index+1===questions.length?'Toon eindstand':'Volgende vraag';
    } else {
      stage.innerHTML+=`<p>${answers.size} van ${players.length} antwoorden binnen.</p>`;
      if(sent){
        player.innerHTML+=`<p>Antwoord binnen · ${esc(formatAnswer(q,sent.value))}</p>`;
      } else if(q.type==='choice'){
        player.innerHTML+=`<div class="options">${q.options.map((o,i)=>`<button data-choice="${i}">${esc(o)}</button>`).join('')}</div>`;
        player.querySelectorAll('[data-choice]').forEach(button=>button.onclick=()=>submit(Number(button.dataset.choice)));
      } else {
        const state={question:q,phase:'QUESTION_ACTIVE',session,round:index};
        player.innerHTML+=inputView(state,players[0],esc);
        bindInputs(player,state,players[0],{escape:esc,submit});
      }
      action=reveal;title='Onthul antwoord';
    }
  }
  const button=document.createElement('button');
  button.className='primary';button.textContent=title;button.onclick=action;host.append(button);
  if(focus==='answer') (player.querySelector('button')??button).focus();
  if(focus==='host') button.focus();
}
function start(){
  phase='active';
  answers=new Map(questions[index].bots.map((value,i)=>[players[i+1].id,{value}]));
  render('answer');
}
function submit(value){
  if(phase!=='active'||answers.has('you'))return;
  try{
    answers.set('you',{value:validateAnswer(questions[index],value,context('you'))});
    render('host');
  }catch(error){
    const status=player.querySelector('.type-error');
    if(status)status.textContent=error.message;
  }
}
function reveal(){
  if(phase!=='active')return;
  phase='reveal';
  for(const p of players){
    const result=answers.get(p.id);
    if(!result)continue;
    result.points=Math.round(1000*evaluateAnswer(questions[index],result.value,context(p.id)).fraction);
    p.score+=result.points;
  }
  render('host');
}
function next(){
  if(index+1===questions.length){phase='final';render('host');return;}
  index++;start();
}
function reset(){
  phase='lobby';index=0;session++;answers.clear();
  players.forEach(p=>{p.score=0;});
  render('host');
}
render();

