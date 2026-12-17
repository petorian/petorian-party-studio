import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {QuizLibrary} from '../src/server/library.js';
import {Engine} from '../src/server/engine.js';
import {starterQuiz as originalQuiz} from '../src/server/starter-quiz.js';
const starterQuiz={...originalQuiz,autoReveal:false};
import {createApp} from '../src/server/app.js';
test('Studio bewaart quizzen en vervangt actief spel alleen na geldige bevestiging',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-library-')),library=new QuizLibrary(dir),engine=new Engine(starterQuiz);
 const server=createApp({engine,library,saveHistory:false});await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const quiz={...starterQuiz,id:randomUUID(),title:'Mijn eigen quiz',questions:starterQuiz.questions.slice(0,2)};
 const post=(path:string,body?:unknown,origin?:string)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
 try{
 assert.equal((await fetch(base+'/studio')).status,200);
 assert.equal((await fetch(base+'/api/quizzes',{headers:{Origin:'http://evil.example'}})).status,403);
 assert.equal((await post('/api/quizzes',quiz,'http://evil.example')).status,403);
 assert.equal((await post('/api/quizzes',quiz)).status,200);
 assert.deepEqual(await library.get(quiz.id),quiz);
 assert.equal((await(await fetch(base+'/api/quizzes')).json()).length,1);
 assert.equal((await post('/api/quizzes',{...quiz,id:'../escape'})).status,400);
 assert.equal((await post('/api/quizzes',{...quiz,questions:[]})).status,400);
 assert.equal((await post('/api/quizzes/'+quiz.id+'/use')).status,200);assert.equal(engine.quiz.title,quiz.title);
 engine.command({id:randomUUID(),action:'preview'});
 const oldSession=engine.session;
 const conflict=await post('/api/quizzes/'+quiz.id+'/use');assert.equal(conflict.status,409);assert.equal((await conflict.json()).needsConfirmation,true);assert.equal(engine.phase,'QUESTION_PREVIEW');
 assert.equal((await post('/api/quizzes/'+quiz.id+'/use',{replaceSession:randomUUID()})).status,409);assert.equal(engine.session,oldSession);
 assert.equal((await post('/api/quizzes/'+quiz.id+'/use',{replaceSession:oldSession},'http://evil.example')).status,403);assert.equal(engine.phase,'QUESTION_PREVIEW');
 assert.equal((await post('/api/quizzes/'+quiz.id+'/use',{replaceSession:oldSession})).status,200);assert.notEqual(engine.session,oldSession);assert.equal(engine.phase,'LOBBY');assert.equal(engine.index,0);assert.equal(engine.quiz.title,quiz.title);
 assert.equal((await post('/api/quizzes/'+quiz.id+'/use',{replaceSession:oldSession})).status,409);
 assert.equal((await fetch(base+'/data/quizzes/'+quiz.id+'.json')).status,404);
 assert.equal((await fetch(base+'/studio',{headers:{Origin:'http://evil.example'}})).status,403);
 }finally{await new Promise<void>(r=>server.close(()=>r()));await rm(dir,{recursive:true,force:true});}
});
