import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Engine,now} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
const cmd=(e:Engine,action:any,extra={})=>e.command({id:randomUUID(),action,...extra});
const answer=(e:Engine,id:string)=>e.submit(id,{id:randomUUID(),session:e.session,round:e.round,value:e.question.correct},now());
test('iedereen klaar stopt tijd en onthult automatisch met eenmalige scores',()=>{
 const e=new Engine({...starterQuiz,autoReveal:true});try{
 const a=e.join('A','star'),b=e.join('B','moon');cmd(e,'preview');cmd(e,'start');
 answer(e,a.id);e.completeIfAnswered();assert.equal(e.phase,'QUESTION_ACTIVE');assert.equal(e.snapshot().question?.correct,undefined);
 answer(e,b.id);e.completeIfAnswered();assert.equal(e.phase,'ANSWER_REVEAL');const score=a.score;assert.ok(score>=500);
 assert.equal(answer(e,a.id).duplicate,true);e.completeIfAnswered();assert.equal(a.score,score);assert.throws(()=>cmd(e,'reveal'));assert.throws(()=>e.revealQuestion());assert.equal(a.score,score);
 }finally{e.dispose();}
});
test('handmatig onthullen: iedereen klaar sluit tijd maar houdt antwoorden verborgen',()=>{
 const e=new Engine({...starterQuiz,autoReveal:false});try{
 const p=e.join('A','star');cmd(e,'preview');cmd(e,'start');answer(e,p.id);e.completeIfAnswered();assert.equal(e.phase,'QUESTION_LOCKED');assert.equal(e.snapshot().question?.correct,undefined);assert.equal(p.score,0);assert.ok(e.remaining>0);
 const restored=restoreCheckpoint(checkpoint(e));try{assert.equal(restored.autoReveal,false);assert.equal(restored.participants.size,1);cmd(restored,'reveal');assert.ok(restored.players.get(p.id)!.score>=500);}finally{restored.dispose();}
 }finally{e.dispose();}
});
test('disconnect verkleint de verwachte antwoordgroep niet; bestaande offline speler telt niet mee',()=>{
 const e=new Engine({...starterQuiz,autoReveal:true});try{
 const a=e.join('A','star'),b=e.join('B','moon'),offline=e.join('Offline','star');offline.online=false;cmd(e,'preview');cmd(e,'start');
 assert.equal(e.participants.size,2);answer(e,a.id);b.online=false;e.completeIfAnswered();assert.equal(e.phase,'QUESTION_ACTIVE');b.online=true;answer(e,b.id);e.completeIfAnswered();assert.equal(e.phase,'ANSWER_REVEAL');
 }finally{e.dispose();}
});
test('timeout onthult automatisch; buzzer wacht eerst op beoordeling',async()=>{
 const e=new Engine({...starterQuiz,autoReveal:true,questions:[{...starterQuiz.questions[0],seconds:.02}]});
 const b=new Engine({...starterQuiz,autoReveal:true,questions:[{...starterQuiz.questions[0],type:'buzzer'}]});
 try{cmd(e,'preview');cmd(e,'start');await new Promise(r=>setTimeout(r,60));assert.equal(e.phase,'ANSWER_REVEAL');
 const p=b.join('A','star');cmd(b,'preview');cmd(b,'start');b.submit(p.id,{id:randomUUID(),session:b.session,round:b.round},now(),true);b.completeIfAnswered();assert.equal(b.phase,'QUESTION_LOCKED');cmd(b,'judge',{player:p.id,correct:true});assert.equal(b.phase,'ANSWER_REVEAL');assert.equal(p.score,500);
 }finally{e.dispose();b.dispose();}
});
