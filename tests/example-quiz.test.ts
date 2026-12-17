import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {QuizSchema,QuestionTypes} from '../src/shared/contracts.js';
import {createApp} from '../src/server/app.js';

test('complete voorbeeldquiz bevat alle beschikbare types, templates en lokale speelbare media',async()=>{
 const quiz=QuizSchema.parse(JSON.parse(await readFile('data/quizzes/e110aa00-1e34-4cf5-9498-8024af60c644.json','utf8')));
 assert.equal(quiz.questions.length,23);
 for(const type of QuestionTypes)assert.ok(quiz.questions.some(q=>q.type===type),type);
 for(const template of ['picture','music','sound','video','pixel','blur','zoom','odd','higherlower'])assert.ok(quiz.questions.some(q=>q.template===template),template);
 assert.equal(new Set(quiz.questions.map(q=>q.id)).size,quiz.questions.length);
 for(const q of quiz.questions)assert.match(q.title,/\([^()]+\)$/);
 const media=quiz.questions.flatMap(q=>q.media?[q.media]:[]);
 assert.equal(media.length,7);
 const server=createApp({saveHistory:false});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 try{
  for(const item of media){
   assert.match(item.src,/^\/media\/[a-f0-9-]+\.(jpg|png|wav|mp4)$/);
   const size=(await stat('data'+item.src)).size;assert.ok(size>1000&&size<50*1024*1024);
   const response=await fetch(base+item.src,{headers:{Range:'bytes=0-31'}});
   assert.equal(response.status,206);assert.equal((await response.arrayBuffer()).byteLength,32);
   assert.match(response.headers.get('content-type')!,item.kind==='image'?/^image\//:item.kind==='audio'?/^audio\//:/^video\//);
  }
 }finally{await new Promise<void>(r=>server.close(()=>r()));}
});
