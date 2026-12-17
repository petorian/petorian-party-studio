import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Engine,now} from '../src/server/engine.js';
import {starterQuiz as originalQuiz} from '../src/server/starter-quiz.js';
const starterQuiz={...originalQuiz,autoReveal:false};
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
const create=()=>new Engine({...starterQuiz,questions:[{...starterQuiz.questions[0],type:'buzzer'}]});
const cmd=(e:Engine,action:any,extra={})=>e.command({id:randomUUID(),action,...extra});
test('wachtrij registreert ook na eerste venster en behoudt volledige ontvangstvolgorde',async()=>{
 const e=create();try{
 const a=e.join('A','star'),b=e.join('B','moon');cmd(e,'preview');cmd(e,'start');
 const action=()=>({id:randomUUID(),session:e.session,round:e.round});
 e.submit(a.id,action(),now(),true);await new Promise(r=>setTimeout(r,60));
 assert.equal(e.phase,'QUESTION_ACTIVE');e.submit(b.id,action(),now(),true);
 assert.equal(e.submit(b.id,action(),now(),true).duplicate,true);cmd(e,'lock');
 assert.deepEqual(e.buzzerOrder().map(p=>p.id),[a.id,b.id]);assert.deepEqual(e.ties,[a.id]);
 assert.equal(e.submit(b.id,action(),now(),true).duplicate,true);
 }finally{e.dispose();}
});
test('volledig foute gelijkspelgroep schuift door; herstel en onthullen veranderen kandidaat niet',()=>{
 const e=create();let restored:Engine|undefined;
 try{
 const players=['A','B','C','D'].map(n=>e.join(n,'star'));cmd(e,'preview');cmd(e,'start');const t=now();
 [0,3,30,70].forEach((delta,i)=>e.submit(players[i].id,{id:randomUUID(),session:e.session,round:e.round},t+delta,true));cmd(e,'lock');
 assert.deepEqual(e.ties,players.slice(0,2).map(p=>p.id));
 assert.throws(()=>cmd(e,'judge',{player:players[2].id,correct:true}));
 cmd(e,'judge',{player:players[0].id,correct:false});assert.deepEqual(e.ties,players.slice(0,2).map(p=>p.id));
 cmd(e,'judge',{player:players[1].id,correct:false});assert.deepEqual(e.ties,[players[2].id]);
 restored=restoreCheckpoint(checkpoint(e));assert.equal(restored.buzzerMode,'queue');assert.deepEqual(restored.ties,[players[2].id]);
 cmd(restored,'judge',{player:players[2].id,correct:false});assert.deepEqual(restored.ties,[players[3].id]);
 const command={id:randomUUID(),action:'judge' as const,player:players[3].id,correct:true};restored.command(command);restored.command(command);
 assert.equal(restored.players.get(players[3].id)?.score,500);assert.equal(restored.buzzerSolved,true);
 assert.throws(()=>cmd(restored!,'judge',{player:players[3].id,correct:true}));cmd(restored,'reveal');assert.deepEqual(restored.ties,[players[3].id]);
 }finally{e.dispose();restored?.dispose();}
});
test('goed antwoord binnen gelijkspelgroep voorkomt doorschuiven naar latere groep',()=>{
 const e=create();try{
 const p=['A','B','C'].map(n=>e.join(n,'star'));cmd(e,'preview');cmd(e,'start');const t=now();
 [0,3,40].forEach((delta,i)=>e.submit(p[i].id,{id:randomUUID(),session:e.session,round:e.round},t+delta,true));cmd(e,'lock');
 cmd(e,'judge',{player:p[0].id,correct:true});cmd(e,'judge',{player:p[1].id,correct:false});assert.deepEqual(e.ties,[p[0].id,p[1].id]);
 assert.throws(()=>cmd(e,'judge',{player:p[2].id,correct:true}));
 const r=restoreCheckpoint(checkpoint(e));try{assert.equal(r.buzzerSolved,true);assert.deepEqual(r.ties,e.ties);}finally{r.dispose();}
 }finally{e.dispose();}
});
test('eerste-groepstrategie sluit na venster en strategie wijzigen kan alleen in lobby',async()=>{
 const e=create();try{
 cmd(e,'buzzerMode',{mode:'first'});const p=e.join('A','star');cmd(e,'preview');assert.throws(()=>cmd(e,'buzzerMode',{mode:'queue'}));cmd(e,'start');
 e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round},now(),true);await new Promise(r=>setTimeout(r,60));assert.equal(e.phase,'QUESTION_LOCKED');
 }finally{e.dispose();}
});
