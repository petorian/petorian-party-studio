import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
for(const size of [20,50])test(`stageprojectie ${size} spelers: echte verdeling, stabiele gedeelde posities en scoreovergang`,()=>{
 const e=new Engine({...starterQuiz,autoReveal:false});const cmd=(action:any)=>e.command({id:randomUUID(),action});
 try{
 const players=Array.from({length:size},(_,i)=>e.join('Speler '+i,'star'));players.forEach((p,i)=>p.score=i<5?600:100);
 cmd('preview');cmd('start');assert.equal(e.snapshot(false,true).stageData?.result,undefined);
 for(let i=0;i<size;i++)e.submit(players[i].id,{id:randomUUID(),session:e.session,round:e.round,value:i<5?0:1});
 assert.equal(e.snapshot(false).stageData,undefined);assert.equal(e.snapshot(false,true).stageData?.result,undefined);
 cmd('lock');assert.equal(e.snapshot(false,true).stageData?.result,undefined);cmd('reveal');
 const d=e.snapshot(false,true).stageData!;assert.equal(d.result?.submitted,size);assert.equal(d.result?.participants,size);assert.equal(d.result?.counts?.[1],size-5);assert.equal(d.result?.counts?.[0],5);
 const improved=d.standings!.find(p=>p.id===players[5].id)!;assert.equal(improved.previousRank,6);assert.ok(improved.rank<=size-5);assert.ok(improved.earned>=500);assert.equal(improved.previousScore,100);assert.equal(improved.score,players[5].score);
 const unchanged=d.standings!.find(p=>p.id===players[0].id)!;assert.equal(unchanged.previousRank,1);assert.equal(unchanged.earned,0);
 const restored=restoreCheckpoint(checkpoint(e));assert.deepEqual(restored.snapshot(false,true).stageData?.standings,d.standings);restored.dispose();
 const round=d.scoredRound;cmd('next');assert.equal(e.snapshot(false,true).question,undefined);assert.equal(e.snapshot(false,true).stageData?.scoredRound,round);
 assert.equal(JSON.stringify(d).includes(players[0].token),false);
 }finally{e.dispose();}
});
test('gelijke scores hebben gedeelde rang met stabiele volgorde',()=>{
 const e=new Engine(starterQuiz);try{const a=e.join('A','star'),b=e.join('B','moon');const command=(action:any)=>e.command({id:randomUUID(),action});command('preview');command('start');command('lock');const d=e.snapshot(false,true).stageData!;assert.deepEqual(d.standings?.map(p=>[p.id,p.rank,p.order]),[[a.id,1,0],[b.id,1,1]]);}finally{e.dispose();}
});

test('antwoord van terugkerende speler telt mee in podiumnoemer zonder wachtgroep te wijzigen',()=>{
 const e=new Engine(starterQuiz);try{const p=e.join('Terug','star');p.online=false;const cmd=(action:any)=>e.command({id:randomUUID(),action});cmd('preview');cmd('start');p.online=true;e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round,value:1});assert.equal(e.participants.size,0);assert.equal(e.snapshot(false,true).stageData?.participants,1);cmd('lock');assert.equal(e.snapshot(false,true).stageData?.result?.participants,1);}finally{e.dispose();}
});
