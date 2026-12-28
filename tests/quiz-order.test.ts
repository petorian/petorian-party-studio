import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {Engine} from '../src/server/engine.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
import {shuffleQuizAnswers} from '../src/server/quiz-order.js';
import {shuffleQuestions} from '../public/studio-library.js';
import type {Quiz} from '../src/shared/contracts.js';
import {QuizSchema} from '../src/shared/contracts.js';

const question={...starterQuiz.questions[0],options:['Mars','Venus','Jupiter'],correct:0,base:500,bonus:0};
const quiz:Quiz={...starterQuiz,autoReveal:false,questions:[
 {...question,type:'choice'},
 {...question,id:'multiple',type:'multiple',correctValues:[0,2]},
 {...question,id:'ranking',type:'ranking',correctValues:[2,0,1]},
]};

test('antwoorden husselen behoudt oplossingen, vraagvolgorde en opgeslagen quiz',()=>{
 const original=structuredClone(quiz);
 const shuffled=shuffleQuizAnswers(quiz,()=>0);
 assert.deepEqual(quiz,original);
 assert.deepEqual(shuffled.questions.map(q=>q.id),quiz.questions.map(q=>q.id));
 assert.deepEqual(shuffled.questions[0].options,['Venus','Jupiter','Mars']);
 assert.equal(shuffled.questions[0].options[shuffled.questions[0].correct],'Mars');
 const multiple=shuffled.questions[1];
 assert.deepEqual(multiple.correctValues!.map(i=>multiple.options[i]),['Mars','Jupiter']);
 assert.deepEqual(shuffled.questions[2],quiz.questions[2]);
});

test('ook identieke antwoordteksten behouden hun eigen correcte index',()=>{
 const duplicate={...quiz,questions:[{...question,options:['Hetzelfde','Hetzelfde','Anders'],correct:1}]};
 const shuffled=shuffleQuizAnswers(duplicate,()=>0);
 assert.equal(shuffled.questions[0].correct,0);
 assert.equal(duplicate.questions[0].correct,1);
});

test('ongebruikte oplossingsvelden van oudere vragen blijven schema-geldig',()=>{
 const legacy=QuizSchema.parse({...quiz,questions:[
  {...question,type:'poll',correct:5,correctValues:[5]},
  {...question,type:'multiple',correct:5,correctValues:[0,2]},
 ]});
 const shuffled=shuffleQuizAnswers(legacy,()=>0);
 assert.doesNotThrow(()=>QuizSchema.parse(shuffled));
 assert.equal(shuffled.questions[0].correct,5);
 assert.deepEqual(shuffled.questions[0].correctValues,[5]);
 assert.equal(shuffled.questions[1].correct,5);
});

test('nieuwe spelavond husselt een eigen kopie; herstel behoudt antwoord en punten',()=>{
 const e=new Engine(quiz);
 const cmd=(action:any)=>e.command({id:randomUUID(),action});
 let restored:Engine|undefined;
 try{
  e.selectQuiz(quiz);
  const game=e.quiz,order=structuredClone(game);
  const player=e.join('Tester','a02');
  cmd('preview');cmd('start');
  e.submit(player.id,{id:randomUUID(),session:e.session,round:e.round,value:e.question.correct});
  cmd('lock');cmd('reveal');
  assert.equal(player.score,500);
  restored=restoreCheckpoint(checkpoint(e));
  assert.deepEqual(restored.quiz,order);
  assert.equal(restored.answers.get(player.id)!.value,e.question.correct);
  assert.equal(restored.players.get(player.id)!.score,500);
  cmd('finish');cmd('newGame');
  assert.notEqual(e.quiz,game);
  assert.equal(e.question.options[e.question.correct],'Mars');
  assert.deepEqual(quiz.questions[0].options,['Mars','Venus','Jupiter']);
 }finally{e.dispose();restored?.dispose();}
});

test('Studio husselt vragen binnen hun ronde en behoudt complete vraagobjecten',()=>{
 const a={id:'a',round:'Ronde 1',media:{src:'voorbeeld'}},b={id:'b',round:'Ronde 2'},c={id:'c',round:'Ronde 1'},d={id:'d',round:'Ronde 2'};
 const questions=[a,b,c,d];
 shuffleQuestions(questions,()=>0);
 assert.deepEqual(questions,[c,d,a,b]);
 assert.equal(questions[2],a);
 assert.deepEqual(questions.map(q=>q.round),['Ronde 1','Ronde 2','Ronde 1','Ronde 2']);
 const single=[a];shuffleQuestions(single);assert.equal(single[0],a);
});

test('husselen staat standaard aan; uit behoudt alle ingestelde opties en oplossingen',()=>{
 const input=QuizSchema.parse({...quiz,questions:[
  {...question,id:'default'},
  {...question,id:'on',shuffleAnswers:true},
  ...(['choice','multiple','buzzer','truefalse','poll','majority','minority'] as const).map(type=>({...question,id:type,type,options:type==='truefalse'?['Waar','Onwaar']:question.options,shuffleAnswers:false,...(type==='multiple'?{correctValues:[0,2]}:{})})),
 ]});
 const original=structuredClone(input),game=shuffleQuizAnswers(input,()=>0);
 assert.deepEqual(input,original);
 assert.deepEqual(game.questions[0].options,['Venus','Jupiter','Mars']);
 assert.deepEqual(game.questions[1].options,game.questions[0].options);
 assert.deepEqual(game.questions.slice(2),input.questions.slice(2));
 assert.notEqual(game.questions[2],input.questions[2]);
 assert.equal(QuizSchema.safeParse({...input,questions:[{...question,shuffleAnswers:'false'}]}).success,false);
});

test('aan en uit scoren hetzelfde bij meerkeuze, meerdere juiste antwoorden, waar/onwaar en buzzer',()=>{
 for(const shuffleAnswers of [false,true])for(const type of ['choice','multiple','truefalse','buzzer'] as const){
  const q={...question,type,shuffleAnswers,bonus:200,options:type==='truefalse'?['Waar','Onwaar']:question.options,...(type==='multiple'?{correctValues:[0,2]}:{})};
  const saved={...quiz,questions:[q]},e=new Engine(saved);
  try{
   e.selectQuiz(saved);const actual=e.question;
   if(!shuffleAnswers)assert.deepEqual(actual.options,q.options);
   if(type==='multiple')assert.deepEqual(actual.correctValues!.map(i=>actual.options[i]),['Mars','Jupiter']);
   else assert.equal(actual.options[actual.correct],q.options[q.correct]);
   const right=e.join('Goed','star'),wrong=type==='buzzer'?undefined:e.join('Fout','moon');
   const cmd=(action:any,extra={})=>e.command({id:randomUUID(),action,...extra});cmd('preview');cmd('start');
   const send=(id:string,value?:number|number[])=>e.submit(id,{id:randomUUID(),session:e.session,round:e.round,value},e.started+e.duration/2,type==='buzzer');
   send(right.id,type==='multiple'?actual.correctValues:actual.correct);
   if(wrong)send(wrong.id,type==='multiple'?[actual.options.findIndex((_,i)=>!actual.correctValues!.includes(i))]:(actual.correct+1)%actual.options.length);
   cmd('lock');if(type==='buzzer')cmd('judge',{player:right.id,correct:true});cmd('reveal');
   assert.equal(right.score,type==='buzzer'?500:600,`${type}, husselen ${shuffleAnswers}`);
   if(wrong)assert.equal(wrong.score,0);
   const restored=restoreCheckpoint(checkpoint(e));try{assert.equal(restored.question.shuffleAnswers,shuffleAnswers);assert.deepEqual(restored.question.options,actual.options);assert.equal(restored.players.get(right.id)!.score,right.score);}finally{restored.dispose();}
   cmd('finish');cmd('newGame');assert.equal(e.question.shuffleAnswers,shuffleAnswers);if(!shuffleAnswers)assert.deepEqual(e.question.options,q.options);
  }finally{e.dispose();}
 }
});
