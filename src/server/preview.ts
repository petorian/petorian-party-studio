import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {Engine} from './engine.js';
import {QuestionSchema,SubmissionValueSchema} from '../shared/contracts.js';

const schema=z.object({question:QuestionSchema,elapsed:z.number().min(0).max(1).default(0),reveal:z.boolean().default(false),value:SubmissionValueSchema.optional(),buzz:z.boolean().default(false),judge:z.boolean().optional()});
// Every request owns an ephemeral engine. No live session, filesystem or realtime publication.
export function previewQuestion(input:unknown){
 const data=schema.parse(input),e=new Engine({id:'studio-preview',title:'Studio · testvraag',autoReveal:false,questions:[data.question]});
 try{
  const player=e.join('Jij','star');e.join('Voorbeeldspeler','moon');
  const command=(action:'preview'|'start'|'lock'|'reveal'|'judge',extra={})=>e.command({id:randomUUID(),action,...extra});
  command('preview');command('start');
  if(data.value!==undefined||data.question.type==='buzzer'&&(data.reveal||data.buzz))e.submit(player.id,{id:randomUUID(),session:e.session,round:e.round,value:data.value},e.started+data.elapsed*e.duration,data.question.type==='buzzer');
  if(data.reveal){command('lock');if(e.question.type==='text'&&e.question.manual&&e.answers.has(player.id)||e.question.type==='buzzer'&&e.buzzes.has(player.id))command('judge',{player:player.id,correct:data.judge??true});command('reveal');}
  const stage=e.snapshot(false,true),mobile=e.snapshot(),feedback=e.playerFeedback(player.id);
  stage.serverNow=e.started+data.elapsed*e.duration;mobile.serverNow=stage.serverNow;
  return {stage,mobile,feedback,player:{id:player.id,name:player.name,avatar:player.avatar,score:player.score,online:player.online}};
 }finally{e.dispose();}
}
