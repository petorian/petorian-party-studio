import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {unzipSync} from 'fflate';
import {QuestionSchema} from '../src/shared/contracts.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {Engine} from '../src/server/engine.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
import {previewQuestion} from '../src/server/preview.js';
import {QuizLibrary} from '../src/server/library.js';
import {exportPackage,importQuiz} from '../src/server/quiz-package.js';

const question={...starterQuiz.questions[0],explanation:'Mars wordt de rode planeet genoemd door ijzeroxide.',answerImage:{kind:'image' as const,src:'https://example.com/mars.png'}};
test('antwoorduitleg en afbeelding zijn optioneel, begrensd en uitsluitend veilige afbeeldingen',()=>{
 assert.ok(QuestionSchema.safeParse(starterQuiz.questions[0]).success);
 assert.deepEqual(QuestionSchema.parse(question).answerImage,question.answerImage);
 assert.ok(QuestionSchema.safeParse({...question,answerImage:undefined}).success);
 assert.ok(QuestionSchema.safeParse({...question,explanation:undefined}).success);
 for(const src of ['javascript:alert(1)','data:image/svg+xml,test','http://example.com/a.png','https://user:pass@example.com/a.png','/media/../../a.png'])assert.equal(QuestionSchema.safeParse({...question,answerImage:{kind:'image',src}}).success,false);
 assert.equal(QuestionSchema.safeParse({...question,answerImage:{kind:'embed',src:'https://www.youtube-nocookie.com/embed/abcdefghijk'}}).success,false);
 assert.equal(QuestionSchema.safeParse({...question,explanation:'x'.repeat(1001)}).success,false);
});
test('antwoorddetails blijven geheim tot onthulling, preview en checkpoint behouden de details',()=>{
 const e=new Engine({...starterQuiz,autoReveal:false,questions:[question]});
 try{
  const command=(action:any)=>e.command({id:randomUUID(),action});
  for(const action of ['preview','start','lock']){
   command(action);
   for(const snapshot of [e.snapshot(),e.snapshot(false,true)]){
    assert.equal(snapshot.question?.answerImage,undefined);assert.equal(snapshot.question?.explanation,undefined);
   }
  }
  assert.equal(e.snapshot(true).question?.explanation,question.explanation);
  command('reveal');assert.deepEqual(e.snapshot(false,true).question?.answerImage,question.answerImage);
  assert.equal(e.snapshot(false,true).question?.explanation,question.explanation);
  assert.equal(e.snapshot().question?.answerImage,undefined);
  const restored=restoreCheckpoint(checkpoint(e));try{assert.equal(restored.snapshot(false,true).question?.explanation,question.explanation);}finally{restored.dispose();}
  const preview=previewQuestion({question,reveal:true});assert.equal(preview.stage.question?.explanation,question.explanation);assert.equal(preview.mobile.question?.explanation,undefined);
 }finally{e.dispose();}
});
test('opslaan, dupliceren en .pquiz nemen onthullingsafbeeldingen mee met gedeelde media',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'party-answer-detail-')),mediaDir=join(dir,'media'),library=new QuizLibrary(join(dir,'quizzes'),mediaDir);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6pQAAAABJRU5ErkJggg==','base64'),filename=randomUUID()+'.png';
 try{
  await mkdir(mediaDir);await writeFile(join(mediaDir,filename),png);
  const answerImage={kind:'image' as const,src:'/media/'+filename};
  const quiz={...starterQuiz,id:randomUUID(),questions:[{...question,shuffleAnswers:false,answerImage},{...question,id:randomUUID(),media:answerImage,answerImage}]};
  await library.save(quiz);assert.equal((await library.get(quiz.id)).questions[0].explanation,question.explanation);
  const copy=await library.duplicate(quiz.id);assert.deepEqual(copy.questions[0].answerImage,answerImage);assert.equal(copy.questions[0].shuffleAnswers,false);
  assert.equal((await library.validate(quiz)).valid,true);
  const bytes=Buffer.from(await exportPackage(quiz,mediaDir,new Date().toISOString()));
  assert.equal(Object.keys(unzipSync(bytes)).filter(p=>p.startsWith('media/')).length,1);
  const imported=await importQuiz(bytes,true,library,mediaDir),image=imported.questions[0].answerImage!;
  assert.notEqual(image.src,answerImage.src);assert.deepEqual(imported.questions[1].media,image);assert.deepEqual(imported.questions[1].answerImage,image);
  assert.equal(imported.questions[0].explanation,question.explanation);assert.equal(imported.questions[0].shuffleAnswers,false);assert.deepEqual(await readFile(join(mediaDir,image.src.slice(7))),png);
  await rm(join(mediaDir,filename));assert.equal((await library.validate(quiz)).valid,false);assert.equal((await library.validate(imported)).valid,true);
 }finally{await rm(dir,{recursive:true,force:true});}
});
