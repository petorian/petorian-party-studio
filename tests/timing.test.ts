import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Engine,now} from '../src/server/engine.js';
import {starterQuiz as originalQuiz} from '../src/server/starter-quiz.js';
const starterQuiz={...originalQuiz,autoReveal:false};
test('buzzer gelijkspelvenster, oude acties en veilige onthulling',async()=>{
 const e=new Engine({...starterQuiz,questions:[{...starterQuiz.questions[0],type:'buzzer'}]});
 const c=(action:any)=>e.command({id:randomUUID(),action});
 try{
 const a=e.join('A','star'),b=e.join('B','moon');const payload=()=>({id:randomUUID(),session:e.session,round:e.round});
 assert.throws(()=>e.submit(a.id,payload(),now(),true));c('preview');c('start');
 const t=now();e.submit(a.id,payload(),t,true);e.submit(b.id,payload(),t+3,true);assert.equal(e.submit(a.id,payload(),t+4,true).duplicate,true);
 c('lock');assert.deepEqual(e.ties,[a.id,b.id]);
 c('reveal');await new Promise(r=>setTimeout(r,30));assert.equal(e.phase,'ANSWER_REVEAL');
 assert.throws(()=>c('preview'));assert.throws(()=>c('reveal'));
 }finally{e.dispose();}
});
test('pauze, hervatten, extra tijd en automatische deadline',async()=>{
 const e=new Engine({...starterQuiz,questions:[{...starterQuiz.questions[0],seconds:.03}]});
 const c=(action:any)=>e.command({id:randomUUID(),action});
 try{
 const p=e.join('A','star');c('preview');c('start');c('pause');
 await new Promise(r=>setTimeout(r,50));assert.equal(e.phase,'PAUSED');
 assert.throws(()=>e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round,value:1}));
 c('resume');await new Promise(r=>setTimeout(r,60));assert.equal(e.phase,'QUESTION_LOCKED');
 }finally{e.dispose();}
});
test('heropenen van buzzer kent dezelfde speler niet dubbel punten toe',()=>{
 const e=new Engine({...starterQuiz,questions:[{...starterQuiz.questions[0],type:'buzzer'}]});
 const c=(action:any,extra={})=>e.command({id:randomUUID(),action,...extra});
 try{
 const p=e.join('A','star');c('preview');c('start');
 const buzz=()=>e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round},now(),true);
 buzz();c('lock');c('judge',{player:p.id,correct:true});assert.equal(p.score,500);
 c('reopen');buzz();c('lock');assert.throws(()=>c('judge',{player:p.id,correct:true}));assert.equal(p.score,500);
 }finally{e.dispose();}
});
