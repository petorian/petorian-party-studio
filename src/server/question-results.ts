import {answerLabel,type RegisteredAnswer} from './answer-mechanisms.js';
import type {Engine} from './engine.js';

export type QuestionHistory = {
 round?:string;
 question?:string;
 answers?:[string,RegisteredAnswer][];
 buzzes?:[string,number][];
 participants?:number;
 eligible?:string[];
 player?:string;
 points?:number;
 correct?:boolean;
 manual?:boolean;
 voided?:boolean;
 status?:'skipped'|'invalid'|'unfinished';
};

export function questionHistory(entries:unknown[]):QuestionHistory[]{
 return entries.filter((entry):entry is QuestionHistory=>!!entry&&typeof entry==='object');
}

export function lastQuestionRecord(history:QuestionHistory[],before=history.length,id?:string){
 for(let index=before-1;index>=0;index--){
  if(Array.isArray(history[index].answers)&&(id===undefined||history[index].question===id))return index;
 }
 return -1;
}

export function recordQuestion(engine:Engine,status?:QuestionHistory['status']):QuestionHistory{
 const eligible=[...new Set([...engine.participants,...engine.answers.keys(),...engine.buzzes.keys()])];
 return {round:engine.round,question:engine.question.id,participants:eligible.length,eligible,
  answers:[...engine.answers],buzzes:[...engine.buzzes],...(status?{status}:{})};
}

export function reviewQuestion(engine:Engine,id:string){
 const question=engine.quiz.questions.find(question=>question.id===id);
 const history=questionHistory(engine.history);
 const index=lastQuestionRecord(history,history.length,id);
 if(!question||index<0)return undefined;
 const record=history[index];
 const previous=lastQuestionRecord(history,index);
 const attempts=history.slice(previous+1,index);
 const buzzes=new Set([...(record.buzzes??[]),...attempts.flatMap(row=>row.question===id?row.buzzes??[]:[])].map(([player])=>player));
 const judgements=new Map<string,QuestionHistory>();
 for(const row of attempts)if(row.manual&&row.player&&(row.question===id||row.question===undefined))judgements.set(row.player,row);
 const answers=new Map(record.answers);
 const anonymous=['vote','poll','word'].includes(question.type);
 const eligible=record.eligible&&new Set(record.eligible);
 const questionIndex=engine.quiz.questions.indexOf(question);
 const rows=record.status==='skipped'?[]:[...engine.players.values()].filter(player=>
  answers.has(player.id)||judgements.has(player.id)||buzzes.has(player.id)||
  (eligible?eligible.has(player.id):(player.eligibleFromIndex??0)<=questionIndex)
 ).map(player=>{
  const answer=answers.get(player.id),judgement=judgements.get(player.id);
  const label=answer?(anonymous?'Anonieme inzending':answerLabel(question,answer.value,engine.players)):buzzes.has(player.id)||judgement?'Gebuzzerd':'—';
  return {name:player.name,label,submitted:!!answer||buzzes.has(player.id)||!!judgement,correct:answer?.isCorrect??judgement?.correct,points:record.status==='invalid'?0:answer?.points??judgement?.points??0};
 });
 return {status:record.status??'played',rows};
}
