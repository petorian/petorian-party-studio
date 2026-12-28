import type {Quiz} from '../shared/contracts.js';

// Each game owns its answer order. Saved quizzes and recovered games stay intact.
export function shuffleQuizAnswers(quiz:Quiz,random:()=>number=Math.random):Quiz{
 const game=structuredClone(quiz);
 for(const question of game.questions){
  if(question.shuffleAnswers===false||!['choice','multiple','buzzer','truefalse','poll','majority','minority'].includes(question.type))continue;
  const order=question.options.map((_,index)=>index);
  for(let i=order.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [order[i],order[j]]=[order[j],order[i]];
  }
  const options=question.options;
  question.options=order.map(index=>options[index]);
  if(['choice','buzzer','truefalse'].includes(question.type))question.correct=order.indexOf(question.correct);
  if(question.type==='multiple'&&question.correctValues)question.correctValues=question.correctValues.map(index=>order.indexOf(index));
 }
 return game;
}
