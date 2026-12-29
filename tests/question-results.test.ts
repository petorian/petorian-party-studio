import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {io} from 'socket.io-client';
import {createApp} from '../src/server/app.js';
import {Engine} from '../src/server/engine.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
import {reviewQuestion} from '../src/server/question-results.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import type {Command,Question} from '../src/shared/contracts.js';

const first:Question={...starterQuiz.questions[0],id:'first',type:'choice',options:['Een','Twee'],correct:1,base:500,bonus:0};
const next:Question={...first,id:'next'};
const make=(...questions:Question[])=>new Engine({...starterQuiz,questions,autoReveal:false});
const cmd=(engine:Engine,action:Command['action'],extra:Partial<Command>={})=>engine.command({id:randomUUID(),action,...extra});
const answer=(e:Engine,player:string,value?:number,buzz=false)=>e.submit(player,{id:randomUUID(),session:e.session,round:e.round,value},e.started+1,buzz);

test('host kan eerdere antwoorden en punten opvragen zonder de lopende vraag te wijzigen',async()=>{
 const e=make(first,next),server=createApp({engine:e,saveHistory:false});
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const sockets:ReturnType<typeof io>[]=[];
 try{
  const goed=e.join('Goed','star'),fout=e.join('Fout','moon');
  cmd(e,'preview');cmd(e,'start');answer(e,goed.id,1);answer(e,fout.id,0);cmd(e,'lock');cmd(e,'reveal');cmd(e,'next');cmd(e,'start');
  const before=e.snapshot();
  const {token}=await (await fetch(base+'/api/host-session',{method:'POST'})).json();
  for(const role of ['host','player','stage']){
   const socket=io(base,{auth:{role,...(role==='host'?{token}:{})},transports:['websocket'],reconnection:false});sockets.push(socket);
   const result=await socket.timeout(3000).emitWithAck('host:question-results',first.id);
   if(role!=='host'){assert.equal(result.ok,false);assert.equal(result.result,undefined);continue;}
   assert.deepEqual(result.result.rows,[{name:'Goed',label:'Twee',submitted:true,correct:true,points:500},{name:'Fout',label:'Een',submitted:true,correct:false,points:0}]);
   assert.equal((await socket.timeout(3000).emitWithAck('host:question-results',next.id)).ok,false);
  }
  assert.equal(e.phase,before.phase);assert.equal(e.seq,before.seq);assert.equal(e.deadline,before.deadline);assert.equal(e.round,before.round);
 }finally{sockets.forEach(socket=>socket.disconnect());e.dispose();await new Promise<void>(resolve=>server.close(()=>resolve()));}
});

test('overslaan en ongeldig verklaren bewaren status en inzending na herstel',()=>{
 const e=make(first,next);
 try{
  const player=e.join('Speler','star');cmd(e,'preview');const old=e.round;
  cmd(e,'skipQuestion',{round:old});assert.equal(e.question.id,next.id);assert.equal(reviewQuestion(e,first.id)?.status,'skipped');
  assert.throws(()=>cmd(e,'skipQuestion',{round:old}),/voorbij/);
  cmd(e,'start');assert.throws(()=>cmd(e,'skipQuestion',{round:e.round}));answer(e,player.id,1);
  cmd(e,'invalidateQuestion',{round:e.round});assert.equal(e.phase,'FINISHED');assert.equal(player.score,0);
  const restored=restoreCheckpoint(checkpoint(e));try{
   assert.equal(reviewQuestion(restored,first.id)?.status,'skipped');
   assert.equal(reviewQuestion(restored,next.id)?.status,'invalid');
   assert.equal(reviewQuestion(restored,next.id)?.rows[0].label,'Twee');
   assert.equal(restored.snapshot(false,true).stageData?.result,undefined);
  }finally{restored.dispose();}
 }finally{e.dispose();}
});

test('ongeldige buzzervraag draait toegekende punten terug, ook na heropenen',()=>{
 const e=make({...first,type:'buzzer'});
 try{
  const player=e.join('Lisa','star');cmd(e,'preview');cmd(e,'start');answer(e,player.id,undefined,true);cmd(e,'lock');cmd(e,'judge',{player:player.id,correct:true});
  assert.equal(player.score,500);cmd(e,'reopen');cmd(e,'invalidateQuestion',{round:e.round});
  assert.equal(player.score,0);assert.equal(e.snapshot().finalResults?.[0].correctAnswers,0);
  assert.deepEqual(reviewQuestion(e,first.id)?.rows,[{name:'Lisa',label:'Gebuzzerd',submitted:true,correct:true,points:0}]);
 }finally{e.dispose();}
});

test('anonieme antwoorden blijven anoniem en onafgeronde inzendingen blijven terug te zien',()=>{
 const e=make({...first,type:'poll'},next);
 try{
  const player=e.join('Lisa','star');cmd(e,'preview');cmd(e,'start');answer(e,player.id,1);cmd(e,'lock');cmd(e,'reveal');
  assert.equal(reviewQuestion(e,first.id)?.rows[0].label,'Anonieme inzending');
  cmd(e,'next');cmd(e,'start');answer(e,player.id,1);cmd(e,'finish');
  assert.equal(reviewQuestion(e,next.id)?.status,'unfinished');assert.equal(reviewQuestion(e,next.id)?.rows[0].label,'Twee');
 }finally{e.dispose();}
});
