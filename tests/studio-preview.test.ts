import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewQuestion} from '../src/server/preview.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {createApp} from '../src/server/app.js';
import {Engine} from '../src/server/engine.js';
import {typeCatalog,moveQuestion} from '../public/studio-library.js';
import {QuestionSchema,QuestionTypes} from '../src/shared/contracts.js';

const question={...starterQuiz.questions[0],base:500,bonus:200};
test('Studio testvraag gebruikt echte beoordeling en houdt oplossing uit actieve telefoon',()=>{
 const first=previewQuestion({question});assert.equal(first.stage.phase,'QUESTION_ACTIVE');assert.equal(first.mobile.question?.correct,undefined);assert.equal(first.mobile.question?.media,undefined);
 const right=previewQuestion({question,value:question.correct,elapsed:.5,reveal:true});assert.equal(right.feedback?.isCorrect,true);assert.equal(right.feedback?.points,600);assert.equal(right.stage.stageData?.result?.submitted,1);assert.equal('token' in right.player,false);
 const wrong=previewQuestion({question,value:(question.correct+1)%question.options.length,reveal:true});assert.equal(wrong.feedback?.points,0);
 const manual=previewQuestion({question:{...question,type:'text',options:[],manual:true},value:'Walvis',judge:false,reveal:true});assert.equal(manual.feedback?.isCorrect,false);
 assert.throws(()=>previewQuestion({question,value:'<script>'}));assert.throws(()=>previewQuestion({question,elapsed:2}));
});
test('Studio endpoint blijft lokaal en verandert actieve engine en sessie niet',async()=>{
 const engine=new Engine(starterQuiz),server=createApp({engine,saveHistory:false});await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`,before=JSON.stringify(engine.snapshot(true));
 try{
  const post=(body:unknown,origin?:string)=>fetch(base+'/api/preview',{method:'POST',headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:JSON.stringify(body)});
  assert.equal((await post({question},'http://evil.example')).status,403);assert.equal((await post({question:{...question,media:{kind:'image',src:'javascript:alert(1)'}}})).status,400);
  const response=await post({question,value:question.correct,reveal:true});assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');const result=await response.json();assert.equal(result.feedback.isCorrect,true);
  const after=engine.snapshot(true),original=JSON.parse(before);assert.equal(after.session,original.session);assert.equal(after.phase,original.phase);assert.equal(after.seq,original.seq);assert.equal(after.players.length,0);assert.equal(engine.answers.size,0);
 }finally{await new Promise<void>(r=>server.close(()=>r()));}
});
test('visuele bibliotheek dekt beschikbare types; verplaatsen behoudt identiteit en juiste antwoorden',()=>{
 for(const type of QuestionTypes)assert.ok(typeCatalog.some(t=>t.id===type));assert.equal(new Set(typeCatalog.map(t=>t.id)).size,typeCatalog.length);
 const questions=[0,1,2].map(i=>({...question,id:String(i),round:i<2?'A':'B'}));const original=questions[0];assert.equal(moveQuestion(questions,0,3,'B'),true);assert.equal(questions[2],original);assert.equal(original.round,'B');assert.equal(original.correct,question.correct);assert.equal(moveQuestion(questions,-1,0,'A'),false);assert.equal(questions.length,3);
 assert.equal(QuestionSchema.safeParse({...question,effect:{strength:.5,speed:2}}).success,true);assert.equal(QuestionSchema.safeParse({...question,effect:{strength:2,speed:0}}).success,false);
});
