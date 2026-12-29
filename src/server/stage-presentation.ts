import {answerLabel,solution} from './answer-mechanisms.js';
import type {Engine} from './engine.js';
import {questionHistory,type QuestionHistory} from './question-results.js';
// Presentation-only projections of authoritative scores; never mutate the engine.
function buildPresentation(e:Engine){
 const rounds=[...new Set(e.quiz.questions.map(q=>q.round))];
 const basic={participants:new Set([...e.participants,...e.answers.keys(),...e.buzzes.keys()]).size,duration:e.duration,roundName:e.question.round,roundNumber:rounds.indexOf(e.question.round)+1,roundQuestions:e.quiz.questions.filter(q=>q.round===e.question.round).length};
 if(['QUESTION_ACTIVE','PAUSED','QUESTION_LOCKED','LOBBY'].includes(e.phase))return {...basic,scoredRound:undefined,standings:undefined,result:undefined};
 const revealed=['ANSWER_REVEAL','LEADERBOARD','FINISHED'].includes(e.phase);
 const history=questionHistory(e.history).filter(row=>!row.voided&&row.status!=='invalid'&&row.status!=='skipped');
 let last:QuestionHistory|undefined=[...history].reverse().find(r=>r.question&&!r.status&&Array.isArray(r.answers));
 if(e.phase==='FINISHED'&&last?.round!==e.round&&history.some(r=>r.manual&&r.round===e.round))last={round:e.round,question:e.question.id,answers:[],participants:e.participants.size};
 const gains=new Map<string,number>();
 if(last)for(const r of history){if(r.round!==last.round)continue;if(r.manual&&r.player)gains.set(r.player,(gains.get(r.player)??0)+(r.points??0));else if(r.answers)for(const [id,a] of r.answers)gains.set(id,(gains.get(id)??0)+a.points);}
 const rank=(scores:{id:string;score:number}[])=>{const sorted=scores.sort((a,b)=>b.score-a.score);return new Map(sorted.map((p,i)=>[p.id,{order:i,rank:1+sorted.filter(other=>other.score>p.score).length}]));};
 const players=[...e.players.values()];
 const before=rank(players.map(p=>({id:p.id,score:p.score-(gains.get(p.id)??0)}))),after=rank(players.map(p=>({id:p.id,score:p.score})));
 const correctRounds=new Map<string,Set<string>>();if(e.phase==='FINISHED')for(const row of history){const mark=(id:string)=>{const rounds=correctRounds.get(id)??new Set<string>();rounds.add(row.round??'');correctRounds.set(id,rounds);};if(row.manual&&row.player&&row.correct===true)mark(row.player);for(const [id,a] of row.status?[]:row.answers??[])if(a.isCorrect===true)mark(id);}
 const standings=last||e.phase==='FINISHED'?players.map(p=>({id:p.id,name:p.name,avatar:p.avatar,score:p.score,correctAnswers:correctRounds.get(p.id)?.size??0,previousScore:p.score-(gains.get(p.id)??0),earned:gains.get(p.id)??0,previousRank:before.get(p.id)!.rank,rank:after.get(p.id)!.rank,previousOrder:before.get(p.id)!.order,order:after.get(p.id)!.order})).sort((a,b)=>a.order-b.order):[];
 const q=e.quiz.questions.find(q=>q.id===last?.question);
 const counts=q?.options.map((_,i)=>last?.answers?.filter(([,a])=>Array.isArray(a.value)?a.value.includes(i):a.value===i).length??0);
 const result=last&&q?{round:last.round,type:q.type,title:q.title,roundName:q.round,options:q.options,correct:q.correct,solution:solution(q),solutionLabel:answerLabel(q,solution(q),e.players),correctValues:q.correctValues,counts,submitted:last.answers?.length??0,participants:last.participants,correctCount:last.answers?.filter(([,a])=>a.isCorrect??a.value===q.correct).length??0,entries:last.answers?.map(([,a])=>({label:answerLabel(q,a.value,e.players),value:a.value,points:a.points,isCorrect:a.isCorrect})),unit:q.numeric?.unit}:undefined;
 return {...basic,...(last||e.phase==='FINISHED'?{scoredRound:last?.round,standings,result}:{})};
}

const presentations=new WeakMap<Engine,{key:string;value:ReturnType<typeof buildPresentation>}>();
export function stagePresentation(e:Engine){const key=`${e.seq}:${e.answers.size}:${e.buzzes.size}`;const cached=presentations.get(e);if(cached?.key===key)return cached.value;const value=buildPresentation(e);presentations.set(e,{key,value});return value;}
