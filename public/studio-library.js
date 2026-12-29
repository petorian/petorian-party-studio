import {questionTypes} from './question-ui.js?v=studio-12';
import {templates,templateLabel} from './question-editor.js?v=studio-12';
const meta={choice:['☷','Kennis','Eén juist antwoord uit meerdere keuzes.'],truefalse:['◐','Kennis','Kies waar of onwaar.'],multiple:['☑','Kennis','Meer dan één antwoord kan juist zijn.'],text:['✎','Kennis','Vrije tekst, automatisch of zelf beoordelen.'],numeric:['#','Kennis','Een getal, met eenheid en toegestane afwijking.'],estimate:['↔','Kennis','Wie zit het dichtst bij de werkelijke waarde?'],ranking:['≡','Kennis','Zet de items in de juiste volgorde.'],buzzer:['ϟ','Reactie','Wie weet het? De quizmaster beoordeelt.'],vote:['♧','Party','Stem anoniem op een andere speler.'],poll:['◉','Party','Peil de meningen, zonder punten.'],majority:['⬡','Party','Kies wat de meeste spelers kiezen.'],minority:['◇','Party','Kies wat zo min mogelijk anderen kiezen.'],word:['☁','Party','Verzamel woorden op het podium.'],odd:['⊗','Kennis','Vind de uitzondering.'],higherlower:['↕','Kennis','Vergelijk: hoger of lager?'],picture:['▧','Media','Stel een vraag bij een foto of afbeelding.'],music:['♫','Media','Herken het muziekfragment.'],sound:['◖','Media','Luister goed: wat hoor je?'],video:['▷','Media','Bekijk een filmpje en geef antwoord.'],pixel:['▦','Media','Een afbeelding wordt steeds scherper.'],blur:['◌','Media','Van wazig naar scherp.'],zoom:['⌕','Media','Zoom uit en herken de afbeelding.']};
export const typeCatalog=Object.keys({...questionTypes,...templates}).map(id=>({id,label:templateLabel(id),icon:meta[id][0],category:meta[id][1],description:meta[id][2]}));
export const typeInfo=q=>typeCatalog.find(t=>t.id===(q.template||q.type))||typeCatalog[0];
export function showTypeLibrary(root,{escape,onChoose,selected}){
 const dialog=document.createElement('dialog');dialog.className='type-library';let category='Alle types';
 dialog.innerHTML=`<div class="library-heading"><div><span class="eyebrow">Vraagbibliotheek</span><h2>Wat gaan we spelen?</h2><p>Kies een vraagtype voor jouw volgende spelmoment.</p></div><button data-close aria-label="Sluiten">×</button></div><div class="library-categories" role="group" aria-label="Categorie">${['Alle types','Kennis','Media','Reactie','Party'].map(c=>`<button data-category="${c}" aria-pressed="${c===category}">${c}</button>`).join('')}</div><div class="type-tiles"></div>`;
 const draw=()=>{dialog.querySelector('.type-tiles').innerHTML=typeCatalog.filter(t=>category==='Alle types'||t.category===category).map(t=>`<button data-type="${t.id}" ${t.id===selected?'aria-current="true"':''}><span class="type-art" aria-hidden="true">${t.icon}</span><b>${escape(t.label)}</b><small>${escape(t.description)}</small></button>`).join('');dialog.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{dialog.close();onChoose(b.dataset.type);});};
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{category=b.dataset.category;dialog.querySelectorAll('[data-category]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));draw();});dialog.onclose=()=>dialog.remove();root.append(dialog);draw();dialog.showModal();
}
export function moveQuestion(questions,source,target,round){
 if(!Number.isInteger(source)||!Number.isInteger(target)||source<0||source>=questions.length||target<0||target>questions.length)return false;
 if(questions[source].round===round&&(target===source||target===source+1))return false;
 const [q]=questions.splice(source,1);q.round=round;questions.splice(target-(source<target?1:0),0,q);return true;
}

export function answerShuffleStatus(questions){
 const choices=questions.filter(q=>['choice','multiple','buzzer','truefalse','poll','majority','minority'].includes(q.type));
 const enabled=choices.filter(q=>q.shuffleAnswers!==false).length;
 return {total:choices.length,enabled,mode:enabled===choices.length?'on':enabled===0?'off':'mixed'};
}

export function renameRound(questions,round,value){
 const name=value.trim(),fold=value=>value.normalize('NFKC').toLocaleLowerCase('nl');
 if(!name||name.length>100)throw Error('Gebruik een rondenaam van 1 tot 100 tekens.');
 if(!questions.some(q=>q.round===round))throw Error('Deze ronde bestaat niet meer.');
 if(questions.some(q=>q.round!==round&&fold(q.round.trim())===fold(name)))throw Error('Deze rondenaam bestaat al. Kies een andere naam.');
 questions.forEach(q=>{if(q.round===round)q.round=name;});
 return name;
}

export function moveRound(questions,round,direction){
 const rounds=[...new Set(questions.map(q=>q.round))],index=rounds.indexOf(round),target=index+direction;
 if(![-1,1].includes(direction)||index<0||target<0||target>=rounds.length)return false;
 [rounds[index],rounds[target]]=[rounds[target],rounds[index]];
 const groups=new Map(rounds.map(name=>[name,[]]));
 questions.forEach(q=>groups.get(q.round).push(q));
 questions.splice(0,questions.length,...rounds.flatMap(name=>groups.get(name)));
 return true;
}

export function groupQuestionsByRound(questions){
 const groups=new Map();
 for(const question of questions){
  if(!groups.has(question.round))groups.set(question.round,[]);
  groups.get(question.round).push(question);
 }
 const ordered=[...groups.values()].flat();
 if(ordered.every((question,index)=>question===questions[index]))return false;
 questions.splice(0,questions.length,...ordered);
 return true;
}

export function insertQuestion(questions,question){
 groupQuestionsByRound(questions);
 const last=questions.findLastIndex(item=>item.round===question.round);
 const index=last<0?questions.length:last+1;
 questions.splice(index,0,question);
 return index;
}

export function questionDropIndex(items,pointerY){
 const next=items.find(item=>pointerY<item.top+item.height/2);
 return next?next.index:items.length?items[items.length-1].index+1:0;
}

export function shuffleQuestions(questions,random=Math.random){
 const rounds=new Map();
 questions.forEach((question,index)=>{
  if(!rounds.has(question.round))rounds.set(question.round,[]);
  rounds.get(question.round).push(index);
 });
 for(const positions of rounds.values()){
  const shuffled=positions.map(index=>questions[index]);
  for(let i=shuffled.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  positions.forEach((position,index)=>questions[position]=shuffled[index]);
 }
}
