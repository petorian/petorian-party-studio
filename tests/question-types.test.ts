import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {QuestionSchema,ActionSchema,type Question} from '../src/shared/contracts.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
import {PlayerJoinSchema} from '../src/shared/network-contracts.js';
const base=starterQuiz.questions[0];
const cases:{name:string;q:Partial<Question>;values:any[];correct:(boolean|undefined)[];points?:number[]}[]=[
 {name:'waar/onwaar',q:{type:'truefalse',options:['Waar','Onwaar'],correct:0},values:[0,1],correct:[true,false]},
 {name:'multiple met straf voor verkeerde keuze',q:{type:'multiple',options:['A','B','C'],correctValues:[0,2],partial:true},values:[[2,0],[0],[0,1,2]],correct:[true,false,false],points:[500,250,250]},
 {name:'open tekst met geldige alternatieven',q:{type:'text',options:[],accepted:['Den Haag','s-Gravenhage']},values:['  DEN   HAAG  ','s-Gravenhage','Amsterdam'],correct:[true,true,false]},
 {name:'numeriek met decimalen en tolerantie',q:{type:'numeric',options:[],numeric:{answer:1.5,tolerance:.1,unit:'km'}},values:[1.6,1.4,1.61],correct:[true,true,false]},
 {name:'schatting beloont afstand en gelijke afstanden gelijk',q:{type:'estimate',options:[],numeric:{answer:100,tolerance:0,unit:'m'}},values:[90,110,150],correct:[true,true,false]},
 {name:'decimale schattingen met dezelfde afstand delen de winst',q:{type:'estimate',options:[],numeric:{answer:.3,tolerance:0,unit:''}},values:[.2,.4,.7],correct:[true,true,false]},
 {name:'rangschikken met gedeeltelijke punten',q:{type:'ranking',options:['A','B','C'],correctValues:[2,0,1],partial:true},values:[[2,0,1],[2,1,0],[0,1,2]],correct:[true,false,false],points:[500,167,0]},
 {name:'anonieme antwoordstemming zonder punten',q:{type:'poll'},values:[0,1,1],correct:[undefined,undefined,undefined],points:[0,0,0]},
 {name:'meerderheid',q:{type:'majority',options:['A','B','C']},values:[0,0,1],correct:[true,true,false]},
 {name:'minderheid zonder ongekozen optie te laten winnen',q:{type:'minority',options:['A','B','C']},values:[0,0,1],correct:[false,false,true]},
 {name:'woordwolk zonder punten',q:{type:'word',options:[]},values:['feest','Feest','<veilig>'],correct:[undefined,undefined,undefined],points:[0,0,0]},
];
for(const c of cases)test(c.name,()=>{
 const q=QuestionSchema.parse({...base,...c.q,bonus:0}),e=new Engine({...starterQuiz,autoReveal:false,questions:[q]});const cmd=(action:any)=>e.command({id:randomUUID(),action});
 try{
 const players=c.values.map((_,i)=>e.join('P'+i,'a95'));cmd('preview');cmd('start');
 const action=(value:any)=>({id:randomUUID(),session:e.session,round:e.round,value});
 c.values.forEach((v,i)=>{const a=action(v);e.submit(players[i].id,a);assert.equal(e.submit(players[i].id,a).duplicate,true);});
 assert.ok(!JSON.stringify(e.snapshot()).includes('accepted'));assert.equal(e.snapshot().question?.solution,undefined);
 const restored=restoreCheckpoint(checkpoint(e));assert.deepEqual([...restored.answers],[...e.answers]);restored.dispose();
 cmd('lock');cmd('reveal');players.forEach((p,i)=>{assert.equal(e.playerFeedback(p.id)?.isCorrect,c.correct[i]);if(c.points)assert.equal(p.score,c.points[i]);});
 const scores=players.map(p=>p.score);assert.throws(()=>cmd('reveal'));assert.deepEqual(players.map(p=>p.score),scores);
 if(q.type==='estimate'){assert.equal(players[0].score,players[1].score);assert.ok(players[0].score>players[2].score);}
 }finally{e.dispose();}
});
test('handmatige tekstbeoordeling wacht en scoort precies eenmaal, ook bij herstel',()=>{
 const q=QuestionSchema.parse({...base,type:'text',options:[],manual:true,bonus:0}),e=new Engine({...starterQuiz,autoReveal:true,questions:[q]});const cmd=(action:any,extra={})=>e.command({id:randomUUID(),action,...extra});
 try{const p=e.join('Handmatig','star');cmd('preview');cmd('start');e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round,value:'Mijn antwoord'});e.completeIfAnswered();assert.equal(e.phase,'QUESTION_LOCKED');assert.throws(()=>cmd('reveal'));assert.equal(e.snapshot(true).review?.[0].selectedLabel,'Mijn antwoord');assert.equal(e.snapshot(false,true).stageData?.result,undefined);cmd('judge',{player:p.id,correct:true});assert.equal(e.phase,'ANSWER_REVEAL');assert.equal(p.score,500);assert.throws(()=>cmd('judge',{player:p.id,correct:true}));const restored=restoreCheckpoint(checkpoint(e));assert.equal(restored.playerFeedback(p.id)?.isCorrect,true);assert.equal(restored.players.get(p.id)?.score,500);restored.dispose();}finally{e.dispose();}
});
test('stemmen: alleen bestaande spelers, standaard niet op jezelf en nul punten',()=>{
 const e=new Engine({...starterQuiz,questions:[QuestionSchema.parse({...base,type:'vote',options:[]})]});try{const a=e.join('A','star'),b=e.join('B','moon');const cmd=(action:any)=>e.command({id:randomUUID(),action});cmd('preview');cmd('start');const action=(value:any)=>({id:randomUUID(),session:e.session,round:e.round,value});assert.throws(()=>e.submit(a.id,action(a.id)));assert.throws(()=>e.submit(a.id,action(randomUUID())));e.submit(a.id,action(b.id));cmd('lock');assert.equal(e.playerFeedback(a.id)?.selectedLabel,'B');assert.equal(a.score,0);assert.equal(e.answerReview()[0].selected,undefined);assert.equal(e.answerReview()[0].selectedLabel,'Anonieme stem');}finally{e.dispose();}
});
test('schemas en registratieregistry weigeren ongeldige combinaties en payloads',()=>{
 assert.equal(QuestionSchema.safeParse({...base,type:'multiple',correctValues:[0,0]}).success,false);assert.equal(QuestionSchema.safeParse({...base,type:'text',options:[],accepted:[]}).success,false);assert.equal(QuestionSchema.safeParse({...base,type:'ranking',correctValues:[0,1]}).success,false);
 assert.equal(ActionSchema.safeParse({id:randomUUID(),session:randomUUID(),round:randomUUID(),value:Infinity}).success,false);
 for(const avatar of ['star','moon','bolt','heart',...Array.from({length:96},(_,i)=>'a'+String(i).padStart(2,'0'))])assert.equal(PlayerJoinSchema.safeParse({name:'Tester',avatar}).success,true);
 assert.equal(PlayerJoinSchema.safeParse({name:'Tester',avatar:'a96'}).success,false);
});

test('avatarcatalogus biedt precies 100 unieke, servergeldige keuzes',async()=>{const {avatarCatalog}=await import('../public/avatars.js');assert.equal(Object.keys(avatarCatalog).length,100);for(const [id,a] of Object.entries(avatarCatalog)){assert.ok(a.symbol);assert.ok(a.name);assert.equal(PlayerJoinSchema.safeParse({name:'Tester',avatar:id}).success,true);}});
test('lijstregistratie kopieert het antwoord en weigert lege, dubbele of te lange lijsten',()=>{const e=new Engine({...starterQuiz,questions:[QuestionSchema.parse({...base,type:'multiple',correctValues:[0,2]})]});try{const p=e.join('A','star');e.command({id:randomUUID(),action:'preview'});e.command({id:randomUUID(),action:'start'});const action=(value:any)=>({id:randomUUID(),session:e.session,round:e.round,value});for(const value of [[],[0,0],[9],['a']])assert.throws(()=>e.submit(p.id,action(value)));const input=[2,0];e.submit(p.id,action(input));input[0]=1;assert.deepEqual(e.answers.get(p.id)?.value,[0,2]);assert.equal(e.submit(p.id,action([2,0])).duplicate,true);}finally{e.dispose();}});

test('alle aangeboden types en templates passen bij het serverschema',async()=>{const {questionTypes}=await import('../public/question-ui.js');const {templates,configureType}=await import('../public/question-editor.js');for(const type of Object.keys({...questionTypes,...templates})){const q:any=structuredClone(base);configureType(q,type);q.options=q.options.map((o:string,i:number)=>o||'Optie '+i);if(q.type==='text')q.accepted=['Goed'];const kind=templates[type]?.kind;if(kind)q.media={kind,src:'/media/'+randomUUID()+'.'+(kind==='image'?'png':kind==='audio'?'mp3':'mp4')};assert.equal(QuestionSchema.safeParse(q).success,true,type);}});
