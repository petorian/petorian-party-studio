import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupQuestionsByRound,insertQuestion,moveQuestion,questionDropIndex,renameRound,moveRound,answerShuffleStatus} from '../public/studio-library.js';

test('toevoegen aan ronde 1 plaatst de nieuwe vraag na vraag 6 en voor ronde 2',()=>{
 const questions=Array.from({length:10},(_,i)=>({id:String(i),round:i<6?'Ronde 1':'Ronde 2'}));
 const firstNextRound=questions[6],added={id:'nieuw',round:'Ronde 1'};
 const selected=insertQuestion(questions,added);
 assert.equal(selected,6);
 assert.equal(questions[selected],added);
 assert.equal(questions[7],firstNextRound);
 assert.deepEqual(questions.map(q=>q.round),[...Array(7).fill('Ronde 1'),...Array(4).fill('Ronde 2')]);
});

test('bestaande versprongen rondes worden stabiel gegroepeerd zonder vragen te verliezen',()=>{
 const a={id:'a',round:'A'},b={id:'b',round:'B'},c={id:'c',round:'A'},d={id:'d',round:'B'};
 const questions=[a,b,c,d];
 assert.equal(groupQuestionsByRound(questions),true);
 assert.deepEqual(questions,[a,c,b,d]);
 assert.equal(groupQuestionsByRound(questions),false);
 const added={id:'nieuw',round:'C'};
 assert.equal(insertQuestion(questions,added),4);
 assert.equal(questions[4],added);
});

test('invoeglijn kiest de grens voor of na de halve hoogte van een vraag',()=>{
 const items=[{index:6,top:100,height:80},{index:7,top:188,height:40},{index:8,top:236,height:120}];
 assert.equal(questionDropIndex(items,90),6);
 assert.equal(questionDropIndex(items,139),6);
 assert.equal(questionDropIndex(items,140),7);
 assert.equal(questionDropIndex(items,207),7);
 assert.equal(questionDropIndex(items,208),8);
 assert.equal(questionDropIndex(items,400),9);
});

test('slepen voegt tussen vragen in en corrigeert de index bij omlaag verplaatsen',()=>{
 const a={id:'a',round:'A'},b={id:'b',round:'A'},c={id:'c',round:'A'},d={id:'d',round:'B'};
 const questions=[a,b,c,d];
 assert.equal(moveQuestion(questions,0,3,'A'),true);
 assert.deepEqual(questions,[b,c,a,d]);
 assert.equal(moveQuestion(questions,2,0,'A'),true);
 assert.deepEqual(questions,[a,b,c,d]);
 assert.equal(moveQuestion(questions,0,1,'A'),false);
 assert.equal(moveQuestion(questions,0,4,'B'),true);
 assert.deepEqual(questions,[b,c,d,a]);
 assert.equal(a.round,'B');
});

test('husselstatus volgt automatisch alle aan, gemengd en alle uit en telt alleen keuzevragen',()=>{
 const questions=Array.from({length:16},()=>({type:'choice',shuffleAnswers:true}));
 assert.deepEqual(answerShuffleStatus(questions),{total:16,enabled:16,mode:'on'});
 questions[0].shuffleAnswers=false;
 assert.deepEqual(answerShuffleStatus(questions),{total:16,enabled:15,mode:'mixed'});
 questions.forEach(q=>q.shuffleAnswers=false);
 assert.deepEqual(answerShuffleStatus([...questions,{type:'ranking',shuffleAnswers:true},{type:'text',shuffleAnswers:true}]),{total:16,enabled:0,mode:'off'});
 assert.deepEqual(answerShuffleStatus([{type:'choice'}]),{total:1,enabled:1,mode:'on'});
 assert.equal(answerShuffleStatus([{type:'text'}]).total,0);
});

test('rondenaam wijzigen behoudt vragen en weigert lege, dubbele of te lange namen zonder samenvoegen',()=>{
 const a={id:'a',round:'Ronde A',options:['Een','Twee'],correct:1,explanation:'Toelichting'},b={id:'b',round:'Ronde A'},c={id:'c',round:'Ronde B'};
 const questions=[a,b,c];
 for(const name of ['','  ','x'.repeat(101),'ronde b','Ｒｏｎｄｅ Ｂ'])assert.throws(()=>renameRound(questions,'Ronde A',name));
 assert.deepEqual(questions.map(q=>q.round),['Ronde A','Ronde A','Ronde B']);
 assert.equal(renameRound(questions,'Ronde A','  Introductie  '),'Introductie');
 assert.deepEqual(questions.map(q=>q.round),['Introductie','Introductie','Ronde B']);
 assert.equal(questions[0],a);assert.equal(a.correct,1);assert.equal(a.explanation,'Toelichting');assert.deepEqual(a.options,['Een','Twee']);
 assert.throws(()=>renameRound(questions,'Onbekend','Nieuw'));
 assert.equal(renameRound(questions,'Introductie','INTRODUCTIE'),'INTRODUCTIE');
});

test('hele ronde verplaatsen behoudt interne volgorde, identiteit en grenzen; toevoegen volgt nieuwe nummering',()=>{
 const a={id:'a',round:'A'},b={id:'b',round:'A'},c={id:'c',round:'B'},d={id:'d',round:'B'},e={id:'e',round:'C'};
 const questions=[a,b,c,d,e];
 assert.equal(moveRound(questions,'A',-1),false);assert.equal(moveRound(questions,'C',1),false);assert.equal(moveRound(questions,'X',1),false);assert.equal(moveRound(questions,'A',2),false);
 assert.deepEqual(questions,[a,b,c,d,e]);
 assert.equal(moveRound(questions,'B',-1),true);assert.deepEqual(questions,[c,d,a,b,e]);
 assert.equal(questions.findIndex(q=>q.id==='a'),2);
 assert.equal(moveRound(questions,'B',1),true);assert.deepEqual(questions,[a,b,c,d,e]);
 assert.equal(moveRound(questions,'A',1),true);assert.deepEqual(questions,[c,d,a,b,e]);
 const added={id:'nieuw',round:'B'};assert.equal(insertQuestion(questions,added),2);assert.deepEqual(questions,[c,d,added,a,b,e]);
});
