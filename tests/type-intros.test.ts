import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
import {questionIntro,IntroKeys} from '../src/shared/question-intros.js';
import {CommandSchema,type Command,type Question} from '../src/shared/contracts.js';

const base=starterQuiz.questions[0];
const quiz={...starterQuiz,autoReveal:false,questions:[{...base,id:'a'},{...base,id:'b'},{...base,id:'c',type:'buzzer' as const},{...base,id:'d'}]};
function cmd(e:Engine,action:Command['action'],extra:Partial<Command>={}){e.command({id:randomUUID(),action,...extra});}
function next(e:Engine){cmd(e,'lock');cmd(e,'reveal');cmd(e,'next');}

test('vraaguitleg verschijnt alleen vooraf bij een nog niet gespeeld type, zonder spoilers of timer',()=>{
 const e=new Engine(quiz),p=e.join('Ada','star');
 try{
  assert.equal(e.snapshot().typeIntro,undefined);cmd(e,'preview');
  assert.equal(e.snapshot().typeIntro?.key,'choice');assert.equal(e.snapshot().question,undefined);
  const guide=JSON.stringify(e.snapshot().typeIntro);assert.ok(!guide.includes(base.title));assert.ok(!guide.includes(base.options[base.correct]));
  assert.equal(e.deadline,0);assert.equal(e.timer,undefined);
  assert.throws(()=>e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round,value:0}));
  cmd(e,'arm');assert.equal(e.snapshot().typeIntro?.key,'choice');
  cmd(e,'start');assert.equal(e.snapshot().typeIntro,undefined);next(e);
  assert.equal(e.snapshot().typeIntro,undefined);cmd(e,'start');next(e);
  assert.equal(e.snapshot().typeIntro?.key,'buzzer');cmd(e,'start');next(e);
  assert.equal(e.snapshot().typeIntro,undefined);
 }finally{e.dispose();}
});

test('spelbrede schakelaar werkt ook tijdens het spelen; uitgeschakelde types tellen als gespeeld',()=>{
 const e=new Engine(quiz);try{
  cmd(e,'typeIntros',{enabled:false});cmd(e,'preview');assert.equal(e.snapshot().typeIntro,undefined);
  cmd(e,'typeIntros',{enabled:true});assert.equal(e.snapshot().typeIntro?.key,'choice');
  cmd(e,'typeIntros',{enabled:false});cmd(e,'start');const deadline=e.deadline;
  cmd(e,'typeIntros',{enabled:true});assert.equal(e.deadline,deadline);assert.equal(e.phase,'QUESTION_ACTIVE');next(e);
  assert.equal(e.snapshot().typeIntro,undefined);cmd(e,'start');next(e);assert.equal(e.snapshot().typeIntro?.key,'buzzer');
  assert.throws(()=>cmd(e,'typeIntros'));assert.equal(CommandSchema.safeParse({id:randomUUID(),action:'typeIntros',enabled:'yes'}).success,false);
  cmd(e,'finish');cmd(e,'newGame');cmd(e,'preview');assert.equal(e.snapshot().typeIntro?.key,'choice');
 }finally{e.dispose();}
});

test('herstel bewaart uitlegkeuze en gespeelde types; oudere checkpoints reconstrueren eerdere types',()=>{
 const e=new Engine(quiz);let restored:Engine|undefined;
 try{
  cmd(e,'preview');const before=checkpoint(e);restored=restoreCheckpoint(before);assert.equal(restored.typeIntro?.key,'choice');restored.dispose();
  cmd(e,'start');next(e);cmd(e,'typeIntros',{enabled:false});
  const saved=checkpoint(e);restored=restoreCheckpoint(saved);assert.equal(restored.explainTypes,false);assert.equal(restored.typeIntro,undefined);assert.ok(restored.seenTypes.has('choice'));restored.dispose();
  const legacy={...saved} as Record<string,unknown>;delete legacy.seenTypes;delete legacy.explainTypes;restored=restoreCheckpoint(legacy);assert.equal(restored.typeIntro,undefined);assert.ok(restored.seenTypes.has('choice'));
 }finally{e.dispose();restored?.dispose();}
});

test('presentatievarianten hebben eigen uitleg; iedere aangeboden spelvorm heeft korte instructies',()=>{
 const q={...base,presentation:'pixel',template:'pixel'} as Question,e=new Engine({...quiz,questions:[q]});
 try{cmd(e,'preview');assert.equal(e.typeIntro?.key,'pixel');assert.equal(e.typeIntro?.title,'Pixel Reveal');
  assert.equal(questionIntro({...base,type:'buzzer',presentation:'pixel'}).key,'buzzer');
  assert.equal(questionIntro({...base,type:'multiple',presentation:'pixel'}).key,'multiple');
  for(const key of IntroKeys){const guide=questionIntro({...base,type:'choice',template:key} as Question);assert.equal(guide.key,key);assert.equal(guide.steps.length,3);assert.ok(guide.description&&guide.title&&guide.icon);}
 }finally{e.dispose();}
});
