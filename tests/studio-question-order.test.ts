import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupQuestionsByRound,insertQuestion,moveQuestion,questionDropIndex} from '../public/studio-library.js';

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
