import {questionIntro,questionIntroKey} from '../shared/question-intros.js';
import {validateAnswer,evaluateAnswer,solution,answerLabel,type RegisteredAnswer} from './answer-mechanisms.js';
import {lastQuestionRecord,questionHistory,recordQuestion} from './question-results.js';
import {stagePresentation} from './stage-presentation.js';
import {buzzerOrder,nextBuzzerGroup} from './buzzer.js';
import {shuffleQuizAnswers} from './quiz-order.js';
import {randomUUID,randomBytes} from 'node:crypto';
import {EventEmitter} from 'node:events';
import type {Quiz,Phase,Action,Command} from '../shared/contracts.js';
export const now=()=>Number(process.hrtime.bigint())/1e6;
export type Player={id:string;token:string;name:string;avatar:string;score:number;online:boolean;eligibleFromIndex?:number};
export class Engine extends EventEmitter{
 instance=randomUUID();session=randomUUID();code=randomBytes(3).toString('hex').toUpperCase();phase:Phase='LOBBY';seq=0;index=0;round=randomUUID();locked=false;players=new Map<string,Player>();answers=new Map<string,RegisteredAnswer>();buzzes=new Map<string,number>();ties:string[]=[];judged=new Set<string>();history:unknown[]=[];deadline=0;started=0;remaining=0;duration=0;tieWindow=20;timer?:NodeJS.Timeout;tieTimer?:NodeJS.Timeout;previous:Phase='QUESTION_ACTIVE';commands=new Set<string>();
 finale={mode:'ready' as 'ready'|'playing'|'complete'|'board',runId:randomUUID() as string,startedAt:0};finaleTimer?:NodeJS.Timeout;
 scheduleFinale(){clearTimeout(this.finaleTimer);if(this.finale.mode!=='playing')return;this.finaleTimer=setTimeout(()=>{if(this.phase==='FINISHED'&&this.finale.mode==='playing'){this.finale.mode='complete';this.changed();}},Math.max(0,12000-(now()-this.finale.startedAt)));}
 finaleSnapshot(){return {...this.finale,elapsed:this.finale.startedAt?Math.min(16000,Math.max(0,now()-this.finale.startedAt)):0};}
 lobbyOpen=true;explainTypes=true;seenTypes=new Set<string>();
 get typeIntro(){return this.explainTypes&&['QUESTION_PREVIEW','QUESTION_ARMED'].includes(this.phase)&&!this.seenTypes.has(questionIntroKey(this.question))?questionIntro(this.question):undefined;}
 buzzerMode:'first'|'queue'='queue';buzzerSolved=false;
 participants=new Set<string>();
 get autoReveal(){return this.quiz.autoReveal!==false;}
 constructor(public quiz:Quiz){super();}
 selectQuiz(quiz:Quiz){if(this.phase!=='LOBBY')throw Error('Rond eerst je spelavond af.');this.quiz=shuffleQuizAnswers(quiz);this.seenTypes.clear();this.index=0;this.round=randomUUID();this.answers.clear();this.buzzes.clear();this.ties=[];this.judged.clear();this.buzzerSolved=false;this.changed();}
 closeQuestion(){
  if(!['QUESTION_ACTIVE','PAUSED'].includes(this.phase))return;
  const remaining=this.phase==='PAUSED'?this.remaining:Math.max(0,this.deadline-now());clearTimeout(this.timer);this.finalizeTies();this.remaining=remaining;this.phase='QUESTION_LOCKED';
  if(this.question.type!=='buzzer'&&!(this.question.type==='text'&&this.question.manual)&&this.autoReveal)this.revealQuestion();
 }
 revealQuestion(){
  if(this.phase!=='QUESTION_LOCKED')throw Error('Deze vraag is al afgerond.');
  if(this.question.type==='text'&&this.question.manual&&[...this.answers.keys()].some(id=>!this.judged.has(id)))throw Error('Beoordeel eerst alle open antwoorden.');
  this.finalizeTies();for(const [id,r] of this.answers){if(this.question.type!=='buzzer'){
   const verdict=this.question.type==='text'&&this.question.manual?{fraction:r.isCorrect?1:0,correct:r.isCorrect}:evaluateAnswer(this.question,r.value,{player:id,players:new Set(this.players.keys()),answers:this.answers});
   r.fraction=verdict.fraction;r.isCorrect=verdict.correct;r.points=Math.round((this.question.base+(['vote','word','majority','minority','estimate'].includes(this.question.type)?0:this.question.bonus*Math.max(0,Math.min(1,r.at/this.duration))))*verdict.fraction);this.players.get(id)!.score+=r.points;
  }}
  this.history.push(recordQuestion(this));this.phase='ANSWER_REVEAL';
 }
 completeIfAnswered(){
  if(this.phase!=='QUESTION_ACTIVE'||!this.participants.size)return;
  const received=this.question.type==='buzzer'?this.buzzes:this.answers;
  if([...this.participants].every(id=>received.has(id))){this.closeQuestion();this.changed();}
 }
 get question(){return this.quiz.questions[this.index];}
 changed(scope:'all'|'host'|'roster'='all'){this.seq++;this.emit('change',scope);}
 join(name:string,avatar:string){if(this.phase==='FINISHED')throw Error('Deze quiz is afgelopen. Wacht op een nieuwe spelavond.');if(this.locked)throw Error('De quizmaster heeft aanmelden gesloten.');if([...this.players.values()].some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('Deze naam is al gekozen. Kies een andere naam.');if(this.players.size>=100)throw Error('Deze quiz zit vol. Vraag de quizmaster om hulp.');const p={id:randomUUID(),token:randomBytes(32).toString('hex'),name,avatar,score:0,online:true,eligibleFromIndex:this.index+(['LOBBY','QUESTION_PREVIEW','QUESTION_ARMED'].includes(this.phase)?0:1)};this.players.set(p.id,p);this.changed('roster');return p;}
 schedule(){clearTimeout(this.timer);this.timer=setTimeout(()=>{if(this.phase==='QUESTION_ACTIVE'){if(now()<this.deadline){this.schedule();return;}this.closeQuestion();this.changed();}},Math.max(0,this.deadline-now()));}
 command(c:Command){if(this.commands.has(c.id))return;if(this.commands.size>=10000)throw Error('Actielimiet bereikt');const a=c.action,wasFinished=this.phase==='FINISHED';
 const requirePhase=(...phases:Phase[])=>{if(!phases.includes(this.phase))throw Error('Deze stap is nu niet beschikbaar.');};
 if(['finaleStart','finaleSkip','finaleBoard'].includes(a)){requirePhase('FINISHED');clearTimeout(this.finaleTimer);if(a==='finaleStart'){this.finale={mode:'playing',runId:randomUUID(),startedAt:now()};this.scheduleFinale();}else this.finale={...this.finale,mode:a==='finaleBoard'?'board':'complete',startedAt:now()-16000};}
 if(a==='typeIntros'){if(typeof c.enabled!=='boolean')throw Error('Kies of je vraaguitleg wilt tonen.');this.explainTypes=c.enabled;}
 if(a==='buzzerMode'){requirePhase('LOBBY');if(!c.mode)throw Error('Kies hoe je de buzzer wilt gebruiken.');this.buzzerMode=c.mode;}
 if(a==='newGame'){requirePhase('FINISHED');this.quiz=shuffleQuizAnswers(this.quiz);this.session=randomUUID();this.code=randomBytes(3).toString('hex').toUpperCase();this.index=0;this.round=randomUUID();this.locked=false;this.players.clear();this.participants.clear();this.answers.clear();this.buzzes.clear();this.ties=[];this.judged.clear();this.buzzerSolved=false;this.history=[];this.deadline=0;this.remaining=0;this.duration=0;this.phase='LOBBY';this.lobbyOpen=false;this.seenTypes.clear();this.explainTypes=true;}
 if(a==='preview'){requirePhase('LOBBY');this.phase='QUESTION_PREVIEW';}
 if(a==='arm'){requirePhase('QUESTION_PREVIEW');this.phase='QUESTION_ARMED';}
 if(a==='start'){requirePhase('QUESTION_PREVIEW','QUESTION_ARMED');this.seenTypes.add(questionIntroKey(this.question));this.participants=new Set([...this.players.values()].filter(p=>p.online&&(p.eligibleFromIndex??0)<=this.index).map(p=>p.id));this.started=now();this.duration=this.question.seconds*1000;this.deadline=this.started+this.duration;this.phase='QUESTION_ACTIVE';this.schedule();}
 if(a==='pause'){requirePhase('QUESTION_ACTIVE');if(this.buzzes.size)throw Error('Wacht op de buzzeruitslag');this.remaining=Math.max(0,this.deadline-now());clearTimeout(this.timer);this.phase='PAUSED';}
 if(a==='resume'){requirePhase('PAUSED');this.deadline=now()+this.remaining;this.phase='QUESTION_ACTIVE';this.schedule();}
 if(a==='addTime'){requirePhase('QUESTION_ACTIVE','PAUSED');if(this.phase==='PAUSED')this.remaining+=5000;else{this.deadline+=5000;this.schedule();}}
 if(a==='lock'){requirePhase('QUESTION_ACTIVE','PAUSED');this.closeQuestion();}
 if(a==='reveal'){requirePhase('QUESTION_LOCKED');this.revealQuestion();}
 if(a==='judge'&&this.question.type==='text'&&!this.question.manual)throw Error('Deze vraag wordt automatisch beoordeeld.');
 if(a==='judge'&&this.question.type==='text'&&this.question.manual){requirePhase('QUESTION_LOCKED');if(!c.player||typeof c.correct!=='boolean'||!this.answers.has(c.player)||this.judged.has(c.player))throw Error('Kies een nog niet beoordeeld antwoord.');this.judged.add(c.player);this.answers.get(c.player)!.isCorrect=c.correct;if(this.autoReveal&&this.judged.size===this.answers.size)this.revealQuestion();}
 if(a==='judge'&&this.question.type!=='text'){requirePhase('QUESTION_LOCKED');if(this.question.type!=='buzzer'||!c.player||typeof c.correct!=='boolean'||!this.ties.includes(c.player)||this.judged.has(c.player))throw Error('Kies iemand die nu aan de beurt is en nog niet beoordeeld is.');this.judged.add(c.player);const p=this.players.get(c.player)!;const points=c.correct?this.question.base:0;p.score+=points;this.history.push({round:this.round,question:this.question.id,player:p.id,points,correct:c.correct,manual:true});if(c.correct)this.buzzerSolved=true;if(!this.buzzerSolved&&this.ties.every(id=>this.judged.has(id)))this.ties=nextBuzzerGroup(this.buzzes,this.judged,this.tieWindow);if(this.autoReveal&&(!this.ties.length||this.ties.every(id=>this.judged.has(id))))this.revealQuestion();}
 if(a==='reopen'){requirePhase('QUESTION_LOCKED');if(this.question.type!=='buzzer')throw Error('Alleen buzzer');clearTimeout(this.tieTimer);this.history.push({question:this.question.id,buzzes:[...this.buzzes]});this.ties=[];this.buzzes.clear();this.buzzerSolved=false;this.round=randomUUID();this.started=now();this.deadline=this.started+this.question.seconds*1000;this.phase='QUESTION_ACTIVE';this.schedule();}
 if(a==='skipQuestion'||a==='invalidateQuestion'){
  if(c.round!==this.round)throw Error('Deze vraag is inmiddels voorbij.');
  if(a==='skipQuestion')requirePhase('QUESTION_PREVIEW','QUESTION_ARMED');
  else requirePhase('QUESTION_ACTIVE','PAUSED','QUESTION_LOCKED');
  if(a==='invalidateQuestion'){
   // Buzzers can award points before the reveal, including across reopened attempts.
   const history=questionHistory(this.history);
   const prior=lastQuestionRecord(history);
   for(const row of history.slice(prior+1))if(row.manual&&row.player&&!row.voided){
    const player=this.players.get(row.player);
    if(player)player.score-=row.points??0;
    row.voided=true;
   }
  }
  this.history.push(recordQuestion(this,a==='skipQuestion'?'skipped':'invalid'));
  clearTimeout(this.timer);clearTimeout(this.tieTimer);
  this.deadline=0;this.remaining=0;this.answers.clear();this.buzzes.clear();this.ties=[];this.judged.clear();this.buzzerSolved=false;
 }
 if(a==='next'||a==='skipQuestion'||a==='invalidateQuestion'){if(a==='next')requirePhase('ANSWER_REVEAL','LEADERBOARD');if(this.index+1>=this.quiz.questions.length)this.phase='FINISHED';else{this.index++;this.participants.clear();this.round=randomUUID();this.answers.clear();this.buzzes.clear();this.ties=[];this.judged.clear();this.buzzerSolved=false;this.phase='QUESTION_PREVIEW';}}
 if(a==='leaderboard'){requirePhase('ANSWER_REVEAL');this.phase='LEADERBOARD';}
 if(a==='finish'){if(['QUESTION_ACTIVE','PAUSED','QUESTION_LOCKED'].includes(this.phase))this.history.push(recordQuestion(this,'unfinished'));clearTimeout(this.timer);clearTimeout(this.tieTimer);this.phase='FINISHED';}
 if(a==='lobbyLock'){if(this.phase==='FINISHED')throw Error('Deze quiz is afgelopen.');this.locked=!this.locked;}
 if(this.phase==='FINISHED'&&!wasFinished){clearTimeout(this.finaleTimer);this.finale={mode:'ready',runId:randomUUID(),startedAt:0};}
 if(a==='newGame'){clearTimeout(this.finaleTimer);this.finale={mode:'ready',runId:randomUUID(),startedAt:0};}
 this.commands.add(c.id);this.changed(a==='judge'&&this.question.type==='text'&&this.question.manual&&this.phase==='QUESTION_LOCKED'&&[...this.answers.keys()].some(id=>!this.judged.has(id))?'host':'all');if(a==='resume')this.completeIfAnswered();}
 submit(player:string,a:Action,received=now(),buzz=false){if(a.session!==this.session||a.round!==this.round)throw Error('Deze vraag is voorbij. Wacht op de volgende vraag.');if(!this.players.has(player))throw Error('Meld je opnieuw aan om mee te spelen.');if((this.players.get(player)!.eligibleFromIndex??0)>this.index)throw Error('Je doet vanaf de volgende vraag mee.');if(buzz!== (this.question.type==='buzzer'))throw Error('Gebruik de antwoordknoppen voor deze vraag.');if(buzz&&this.buzzes.has(player))return {duplicate:true};if(!buzz&&this.answers.has(player)){if(JSON.stringify(this.answers.get(player)!.value)===JSON.stringify(validateAnswer(this.question,a.value,{player,players:new Set(this.players.keys()),answers:this.answers})))return {duplicate:true};throw Error('Je antwoord staat al vast.');}if(this.phase!=='QUESTION_ACTIVE'||received>this.deadline)throw Error('Je kunt nu geen antwoord geven.');if(buzz){this.buzzes.set(player,received);if(this.buzzes.size===1){this.tieTimer=setTimeout(()=>{this.finalizeTies();if(this.buzzerMode==='first'){clearTimeout(this.timer);this.phase='QUESTION_LOCKED';}this.changed();},this.tieWindow);}return {duplicate:false};}const value=validateAnswer(this.question,a.value,{player,players:new Set(this.players.keys()),answers:this.answers});this.answers.set(player,{value,at:this.deadline-received,points:0});return {duplicate:false};}
 finalizeTies(){clearTimeout(this.tieTimer);if(!this.ties.length)this.ties=nextBuzzerGroup(this.buzzes,this.judged,this.tieWindow);}
 buzzerOrder(){return buzzerOrder(this.buzzes);}
 playerFeedback(id:string){
  if(!this.players.has(id))return undefined;
  const answer=this.answers.get(id),revealed=['ANSWER_REVEAL','LEADERBOARD','FINISHED'].includes(this.phase);
  let verdict:{points:number;correct?:boolean}|undefined;
  if(this.question.type==='buzzer'&&this.judged.has(id))for(let i=this.history.length-1;i>=0;i--){const r=this.history[i] as {round?:string;player?:string;manual?:boolean;points:number;correct?:boolean}|null;if(r?.round===this.round&&r?.player===id&&r.manual){verdict=r;break;}}

  return {session:this.session,round:this.round,eligible:(this.players.get(id)!.eligibleFromIndex??0)<=this.index,submitted:!!answer,buzzed:this.buzzes.has(id),selected:answer?.value,
   ...(revealed?{correct:solution(this.question),correctLabel:answerLabel(this.question,solution(this.question),this.players),selectedLabel:answer?answerLabel(this.question,answer.value,this.players):undefined,isCorrect:answer?(answer.isCorrect??(['choice','truefalse'].includes(this.question.type)?answer.value===this.question.correct:undefined)):verdict?.correct??(verdict&&this.question.base>0?verdict.points>0:undefined),fraction:answer?.fraction,points:answer?.points??verdict?.points??0}:{})};
 }
 answerReview(){
  const revealed=['ANSWER_REVEAL','LEADERBOARD','FINISHED'].includes(this.phase);
  return [...this.players.values()].map(p=>{const f=this.playerFeedback(p.id)!;return {id:p.id,name:p.name,online:p.online,eligible:f.eligible,submitted:f.submitted,buzzed:f.buzzed,needsJudgement:this.phase==='QUESTION_LOCKED'&&this.question.type==='text'&&!!this.question.manual&&f.submitted&&!this.judged.has(p.id),...((this.question.type==='text'&&this.question.manual&&this.phase==='QUESTION_LOCKED'&&this.answers.has(p.id))?{selectedLabel:answerLabel(this.question,this.answers.get(p.id)?.value,this.players)}:{}),...(revealed?{selected:['vote','poll'].includes(this.question.type)?undefined:f.selected,selectedLabel:['vote','poll'].includes(this.question.type)&&f.submitted?'Anonieme stem':f.selectedLabel,isCorrect:f.isCorrect,points:f.points}:{})};});
 }
 hostDistribution(){const counts=this.question.options.map(()=>0);if(['choice','truefalse','multiple'].includes(this.question.type))for(const answer of this.answers.values())for(const value of Array.isArray(answer.value)?answer.value:[answer.value])if(typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<counts.length)counts[value]++;return counts;}
 hostBuzzOrder(){return this.buzzerOrder().map(b=>({...b,reactionMs:Math.max(0,this.buzzes.get(b.id)!-this.started)}));}
 questionRundown(){
  const completed=new Map(questionHistory(this.history).filter(row=>row.question&&Array.isArray(row.answers)).map(row=>[row.question,row.status??'played']));
  return this.quiz.questions.map(q=>({id:q.id,title:q.title,round:q.round,type:q.type,status:completed.get(q.id)}));
 }
 snapshot(host=false,includeMedia=false){const q=this.question,finalResults=this.phase==='FINISHED'?stagePresentation(this).standings?.map(p=>({id:p.id,rank:p.rank,score:p.score,correctAnswers:p.correctAnswers})):undefined;return {instance:this.instance,session:this.session,code:this.code,seq:this.seq,title:this.quiz.title,lobbyOpen:this.lobbyOpen,quizId:this.quiz.id,autoReveal:this.autoReveal,typeIntro:this.typeIntro,...(this.phase==='FINISHED'?{finale:this.finaleSnapshot(),finalResults}:{}),phase:this.phase,index:this.index,total:this.quiz.questions.length,round:this.round,locked:this.locked,remaining:['PAUSED','QUESTION_LOCKED','ANSWER_REVEAL'].includes(this.phase)?this.remaining:Math.max(0,this.deadline-now()),deadline:this.deadline,serverNow:now(),question:!host && ['LOBBY','QUESTION_PREVIEW','QUESTION_ARMED'].includes(this.phase) ? undefined : {id:q.id,round:q.round,title:q.title,type:q.type,options:q.options,unit:q.numeric?.unit,manual:q.manual,partial:q.partial,allowSelfVote:q.allowSelfVote,...(includeMedia||host?{presentation:q.presentation,effect:q.effect,memorySeconds:q.memorySeconds}:{}),...(host||includeMedia?{media:q.media}:{}),...(host||['ANSWER_REVEAL','LEADERBOARD','FINISHED'].includes(this.phase)?{correct:q.correct,solution:solution(q),solutionLabel:answerLabel(q,solution(q),this.players),correctValues:q.correctValues,...(host||includeMedia?{explanation:q.explanation,answerImage:q.answerImage}:{})}: {})},players:[...this.players.values()].map(({token,...p})=>p).sort((a,b)=>b.score-a.score),answerCount:this.answers.size,buzzCount:this.buzzes.size,ties:this.ties,buzzerMode:this.buzzerMode,buzzerSolved:this.buzzerSolved,judged:[...this.judged],...(includeMedia||host?{stageData:stagePresentation(this)}:{}),...(host?{explainTypes:this.explainTypes,review:this.answerReview(),distribution:this.hostDistribution(),buzzOrder:this.hostBuzzOrder(),rundown:this.questionRundown(),next:this.quiz.questions[this.index+1]?.title}: {})};}
 dispose(){clearTimeout(this.finaleTimer);clearTimeout(this.timer);clearTimeout(this.tieTimer);}
}

