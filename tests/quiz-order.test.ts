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
