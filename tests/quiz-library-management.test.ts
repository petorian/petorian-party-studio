import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,mkdir,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {zipSync,unzipSync} from 'fflate';
import {QuizLibrary} from '../src/server/library.js';
import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {createApp} from '../src/server/app.js';
import {importQuiz} from '../src/server/quiz-package.js';
import {visibleQuizzes} from '../public/quiz-library-view.js';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6pQAAAABJRU5ErkJggg==','base64');
test('quizbeheer: metadata, naam, kopie, pakket/JSON, echte verwijdering en actieve bescherming',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-management-')),mediaDir=join(dir,'media'),library=new QuizLibrary(join(dir,'quizzes'),mediaDir),engine=new Engine(starterQuiz),server=createApp({engine,library,mediaDirectory:mediaDir,saveHistory:false});
 await mkdir(mediaDir);const filename=randomUUID()+'.png';await writeFile(join(mediaDir,filename),png);
 const quiz={...starterQuiz,id:randomUUID(),title:'Mijn fotoquiz',questions:[{...starterQuiz.questions[0],media:{kind:'image' as const,src:'/media/'+filename}}]};await library.save(quiz);
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const call=(path:string,method='GET',body?:unknown,origin?:string)=>fetch(base+'/api/quizzes'+path,{method,headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 try{
  const rows=await(await call('')).json();assert.equal(rows[0].questions,1);assert.equal(rows[0].rounds,1);assert.equal(rows[0].valid,true);assert.ok(rows[0].estimatedMinutes>0);assert.ok(Date.parse(rows[0].modified));assert.equal(rows[0].cover,quiz.questions[0].media.src);
  assert.equal((await call('/'+quiz.id,'PATCH',{title:'Nieuwe naam'},'https://evil.example')).status,403);
  assert.equal((await call('/'+quiz.id,'PATCH',{title:'Nieuwe naam'})).status,200);assert.equal((await library.get(quiz.id)).title,'Nieuwe naam');
  const duplicate=await(await call('/'+quiz.id+'/duplicate','POST')).json(),copy=await library.get(duplicate.id);assert.notEqual(copy.id,quiz.id);assert.notEqual(copy.questions[0].id,quiz.questions[0].id);assert.deepEqual(copy.questions[0].media,quiz.questions[0].media);
  const exported=await call('/'+quiz.id+'/export');assert.equal(exported.status,200);const bytes=Buffer.from(await exported.arrayBuffer()),files=unzipSync(bytes);assert.ok(files['manifest.json']);assert.deepEqual(Buffer.from(files['media/'+filename]),png);
  const imported=await fetch(base+'/api/quizzes/import',{method:'POST',headers:{'Content-Type':'application/x-petorian-quiz'},body:bytes});assert.equal(imported.status,200);const importedQuiz=await library.get((await imported.json()).id);assert.notEqual(importedQuiz.id,quiz.id);assert.notEqual(importedQuiz.questions[0].media?.src,quiz.questions[0].media.src);assert.deepEqual(await readFile(join(mediaDir,importedQuiz.questions[0].media!.src.slice(7))),png);
  const json=await(await call('/'+quiz.id+'/export?format=json')).json();const jsonImport=await fetch(base+'/api/quizzes/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(json)});assert.equal(jsonImport.status,200);assert.notEqual((await jsonImport.json()).id,quiz.id);
  assert.equal((await call('/'+quiz.id+'/use','POST',{openLobby:true,replaceSession:engine.session})).status,200);assert.equal((await call('/'+quiz.id,'DELETE')).status,409);assert.ok(await library.get(quiz.id));
  engine.command({id:randomUUID(),action:'finish'});assert.equal((await call('/'+quiz.id,'DELETE',undefined,'https://evil.example')).status,403);assert.equal((await call('/'+quiz.id,'DELETE')).status,200);await assert.rejects(library.get(quiz.id));assert.deepEqual(await readFile(join(mediaDir,filename)),png);assert.equal((await library.validate(await library.get(copy.id))).valid,true);
  assert.equal((await library.list()).some(q=>q.id===quiz.id),false);await assert.rejects(library.remove('../escape'));
  await writeFile(join(dir,'quizzes',randomUUID()+'.json'),'bad JSON');assert.ok((await library.list()).some(q=>!q.valid));
 }finally{await new Promise<void>(r=>server.close(()=>r()));await rm(dir,{recursive:true,force:true});}
});
test('import weigert traversal, vreemde versies, te grote configuratie en slechte media zonder bestaande bestanden te wijzigen',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-package-')),library=new QuizLibrary(join(dir,'quizzes'),join(dir,'media'));await mkdir(join(dir,'media'));
 const quiz={...starterQuiz,id:randomUUID(),questions:starterQuiz.questions.slice(0,1)},manifest={formatVersion:1,quizId:quiz.id,title:quiz.title,description:'',createdAt:new Date().toISOString(),modifiedAt:new Date().toISOString(),minimumAppVersion:'0.3.0',media:[] as string[]};
 const json=(v:unknown)=>Buffer.from(JSON.stringify(v)),pack=(extra={},m=manifest,q=quiz)=>Buffer.from(zipSync({'quiz.json':json(q),'manifest.json':json(m),...extra}));
 try{
  await library.save(quiz);await assert.rejects(importQuiz(pack({'../escape':png}),true,library,join(dir,'media')));await assert.rejects(importQuiz(pack({}, {...manifest,formatVersion:99}),true,library,join(dir,'media')));await assert.rejects(importQuiz(Buffer.from(zipSync({'quiz.json':new Uint8Array(1024*1024+1),'manifest.json':json(manifest)})),true,library,join(dir,'media')));
  const first=randomUUID()+'.png',second=randomUUID()+'.png',withMedia={...quiz,questions:[{...quiz.questions[0],media:{kind:'image',src:'/media/'+first}},{...quiz.questions[0],id:randomUUID(),media:{kind:'image',src:'/media/'+second}}]};
  await assert.rejects(importQuiz(pack({['media/'+first]:png,['media/'+second]:Buffer.from('not an image at all')},{...manifest,media:['media/'+first,'media/'+second]},withMedia as any),true,library,join(dir,'media')));assert.deepEqual(await readdir(join(dir,'media')),[]);assert.equal((await library.list()).length,1);assert.deepEqual(await library.get(quiz.id),quiz);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('zoeken en sorteren veranderen alleen de zichtbare bibliotheekvolgorde',()=>{
 const list=[{title:'Zon',questions:2,estimatedMinutes:4,modified:'2026-01-01'},{title:'Muziek',questions:10,estimatedMinutes:20,modified:'2026-12-01'}];
 assert.deepEqual(visibleQuizzes(list,'MUZ','title').map(q=>q.title),['Muziek']);assert.equal(visibleQuizzes(list,'','modified')[0].title,'Muziek');assert.equal(visibleQuizzes(list,'','duration')[0].title,'Zon');assert.equal(list[0].title,'Zon');
});
test('klaarzetten en verwijderen delen dezelfde opslagwachtrij; de actieve controle gebeurt bij uitvoering',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-library-race-')),library=new QuizLibrary(dir),quiz={...starterQuiz,id:randomUUID()};let active=false;
 try{
  await library.save(quiz);let release!:()=>void,entered!:()=>void;const gate=new Promise<void>(r=>release=r),ready=new Promise<void>(r=>entered=r);
  const activation=library.withQuiz(quiz.id,async()=>{entered();await gate;active=true;});await ready;
  const removal=assert.rejects(library.remove(quiz.id,()=>active),/actief/);release();await activation;await removal;assert.ok(await library.get(quiz.id));
  active=false;await library.remove(quiz.id);await assert.rejects(library.withQuiz(quiz.id,()=>{active=true;}));assert.equal(active,false);
 }finally{await rm(dir,{recursive:true,force:true});}
});
