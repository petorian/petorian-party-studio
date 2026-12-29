import {mkdir,writeFile,rename} from 'node:fs/promises';
import type {Engine} from './engine.js';
import {reviewQuestion} from './question-results.js';
// Opslag gebeurt na spelacties, zonder tokens; fouten worden zichtbaar in de serverconsole.
export function saveFinishedResults(engine:Engine){
 let savedSession="";
 engine.on('change',()=>{
  if(engine.phase!=='FINISHED'||savedSession===engine.session)return;savedSession=engine.session;
  const questions=engine.questionRundown().map(question=>({...question,result:question.status?reviewQuestion(engine,question.id):undefined}));
  const result={...engine.snapshot(),history:engine.history,questions};
  void (async()=>{await mkdir('data/results',{recursive:true});const target=`data/results/${engine.session}.json`;await writeFile(target+'.tmp',JSON.stringify(result,null,2));await rename(target+'.tmp',target);})().catch(error=>console.error('Resultaten opslaan mislukt:',error.message));
 });
}
