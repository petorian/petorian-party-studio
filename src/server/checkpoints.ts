import {IntroKeys,questionIntroKey} from '../shared/question-intros.js';
import {z} from 'zod';
import {mkdir,open,readFile,rename,stat} from 'node:fs/promises';
import {dirname} from 'node:path';
import {Engine,now} from './engine.js';
import {validateAnswer} from './answer-mechanisms.js';
import {QuizSchema,SubmissionValueSchema} from '../shared/contracts.js';
const number=z.number().finite();
const id=z.string().uuid();
const schema=z.object({
 finale:z.object({mode:z.enum(['ready','playing','complete','board']),runId:id,elapsed:number.nonnegative().max(16000)}).optional(),
 version:z.literal(1),quiz:QuizSchema,session:id,code:z.string().regex(/^[A-F0-9]{6}$/),seq:z.number().int().nonnegative(),
 index:z.number().int().nonnegative(),round:id,locked:z.boolean(),lobbyOpen:z.boolean().optional(),explainTypes:z.boolean().optional(),seenTypes:z.array(z.enum(IntroKeys)).max(IntroKeys.length).optional(),phase:z.enum(['LOBBY','QUESTION_PREVIEW','QUESTION_ARMED','QUESTION_ACTIVE','QUESTION_LOCKED','ANSWER_REVEAL','LEADERBOARD','PAUSED','FINISHED']),
 buzzerMode:z.enum(['first','queue']).default('first'),buzzerSolved:z.boolean().default(false),remaining:number.nonnegative(),duration:number.nonnegative(),tieWindow:z.union([z.literal(0),z.literal(5),z.literal(10),z.literal(20),z.literal(50)]),
 players:z.array(z.object({id,token:z.string().regex(/^[a-f0-9]{64}$/),name:z.string().min(1).max(24),avatar:z.string().max(8),score:number,eligibleFromIndex:z.number().int().min(0).max(200).optional(),online:z.boolean()})).max(100),
 participants:z.array(id).max(100).optional(),answers:z.array(z.tuple([id,z.object({value:SubmissionValueSchema,at:number,points:number,isCorrect:z.boolean().optional(),fraction:number.min(0).max(1).optional()})])).max(100),
 buzzes:z.array(z.tuple([id,number])).max(100),ties:z.array(id).max(100),judged:z.array(id).max(100),commands:z.array(id).max(10000),history:z.array(z.unknown()).max(20000)
});
export function checkpoint(e:Engine){return {
 version:1,finale:{mode:e.finale.mode,runId:e.finale.runId,elapsed:e.finaleSnapshot().elapsed},quiz:e.quiz,session:e.session,code:e.code,seq:e.seq,index:e.index,round:e.round,locked:e.locked,lobbyOpen:e.lobbyOpen,explainTypes:e.explainTypes,seenTypes:[...e.seenTypes],phase:e.phase,
 buzzerMode:e.buzzerMode,buzzerSolved:e.buzzerSolved,remaining:e.phase==='PAUSED'?e.remaining:Math.max(0,e.deadline-now()),duration:e.duration,tieWindow:e.tieWindow,
 players:[...e.players.values()],participants:[...e.participants],answers:[...e.answers],buzzes:[...e.buzzes],ties:e.ties,judged:[...e.judged],commands:[...e.commands],history:e.history
};}
export function restoreCheckpoint(input:unknown){
 const d=schema.parse(input);
 if(d.index>=d.quiz.questions.length)throw Error('Ongeldige vraagindex in sessieopslag');
 const players=new Map(d.players.map(p=>[p.id,{...p,online:false}]));
 if(players.size!==d.players.length||new Set(d.answers.map(([id])=>id)).size!==d.answers.length||new Set(d.buzzes.map(([id])=>id)).size!==d.buzzes.length)throw Error('Dubbele identificaties in sessieopslag');
 if([...(d.participants??[]),...d.answers.map(([id])=>id),...d.buzzes.map(([id])=>id),...d.ties,...d.judged].some(id=>!players.has(id)))throw Error('Onbekende speler in sessieopslag');
 for(const [player,a] of d.answers)a.value=validateAnswer(d.quiz.questions[d.index],a.value,{player,players:new Set(players.keys()),answers:new Map()});
 const e=new Engine(d.quiz);
 e.session=d.session as typeof e.session;e.code=d.code;e.seq=d.seq+1;e.index=d.index;e.round=d.round as typeof e.round;e.locked=d.locked;e.phase=d.phase;e.lobbyOpen=d.lobbyOpen??true;e.explainTypes=d.explainTypes??true;e.seenTypes=new Set(d.seenTypes??d.quiz.questions.slice(0,d.index+(['LOBBY','QUESTION_PREVIEW','QUESTION_ARMED'].includes(d.phase)?0:1)).map(questionIntroKey));
 e.players=players;e.participants=new Set(d.participants??d.players.map(p=>p.id));e.answers=new Map(d.answers);e.buzzes=new Map(d.buzzes);e.ties=d.ties;e.judged=new Set(d.judged);e.commands=new Set(d.commands);e.history=d.history;
 e.buzzerMode=d.buzzerMode;e.buzzerSolved=d.buzzerSolved;e.duration=d.duration;e.remaining=d.remaining;e.tieWindow=d.tieWindow;
 // Monotone deadlines zijn procesgebonden. Hervat uitsluitend na een expliciet hostcommando.
 if(e.phase==='QUESTION_ACTIVE'){
  if(e.buzzes.size){e.finalizeTies();e.phase='QUESTION_LOCKED';}
  else e.phase=d.remaining>0?'PAUSED':'QUESTION_LOCKED';
 }
 if(d.finale){e.finale={mode:d.finale.mode,runId:d.finale.runId,startedAt:d.finale.mode==='ready'?0:now()-d.finale.elapsed};e.scheduleFinale();}else if(e.phase==='FINISHED')e.finale={mode:'complete',runId:e.finale.runId,startedAt:now()-16000};
 return e;
}
export async function loadCheckpoint(file:string):Promise<Engine|undefined>{
 try{
  if((await stat(file)).size>8*1024*1024)throw Error('Sessieopslag is te groot');
  return restoreCheckpoint(JSON.parse(await readFile(file,'utf8')));
 }catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;throw new Error('Sessieherstel mislukt; opgeslagen bestand behouden. '+(error as Error).message);}
}
export function startCheckpointing(e:Engine,file:string,intervalMs=1000){
 let pending:Promise<void>|undefined;
 const save=()=>{
  if(pending)return pending;
  // Serialisatie uitsluitend in de achtergrondtimer of gecontroleerde afsluiting.
  const content=JSON.stringify(checkpoint(e));
  pending=(async()=>{
   await mkdir(dirname(file),{recursive:true});
   const handle=await open(file+'.tmp','w',0o600);
   try{await handle.writeFile(content);await handle.sync();}finally{await handle.close();}
   await rename(file+'.tmp',file);
  })().finally(()=>{pending=undefined;});
  return pending;
 };
 const timer=setInterval(()=>{void save().catch(error=>console.error('Sessie opslaan mislukt:',error.message));},intervalMs);
 timer.unref();
 return {save,async close(){clearInterval(timer);if(pending)await pending;await save();}};
}
