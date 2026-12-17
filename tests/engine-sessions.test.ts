import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Engine,now} from '../src/server/engine.js';
import {Sessions} from '../src/server/sessions.js';
import {starterQuiz as originalQuiz} from '../src/server/starter-quiz.js';
const starterQuiz={...originalQuiz,autoReveal:false};
test('sessies delen enginescores en behouden geregistreerde antwoorden bij reconnect',()=>{
 const engine=new Engine(starterQuiz),sessions=new Sessions(engine);
 const command=(action:any)=>engine.command({id:randomUUID(),action});
 try {
  const p=sessions.join('Ada','star','old');
  assert.equal(engine.players.get(p.id),p);
  assert.equal(engine.snapshot().question,undefined);
  assert.equal(JSON.stringify(engine.snapshot()).includes(p.token),false);
  command('preview');
  assert.equal(engine.snapshot().question?.correct,undefined);
  assert.equal(engine.snapshot(true).question?.correct,1);
  assert.throws(()=>command('reveal'));
  command('start');
  const late=sessions.join('Late','moon','late');assert.equal(late.eligibleFromIndex,engine.index+1);assert.equal(engine.participants.has(late.id),false);
  engine.submit(p.id,{id:randomUUID(),session:engine.session,round:engine.round,value:1},now());
  sessions.disconnect(p.id,'old');sessions.reconnect(p.id,p.token,'new');sessions.disconnect(p.id,'old');
  assert.equal(p.online,true);assert.equal(engine.answers.size,1);
  command('lock');command('reveal');
  assert.ok(p.score>=500);assert.equal(sessions.snapshot(p).score,p.score);
  const score=p.score;assert.throws(()=>command('reveal'));assert.equal(p.score,score);
  assert.equal(engine.snapshot().question?.correct,1);
 } finally {engine.dispose();}
});
