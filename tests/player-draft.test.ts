import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindInputs,getAnswerDraft,inputView} from '../public/question-ui.js';

test('een numeriek concept gebruikt dezelfde validatie en waarde als handmatig insturen',()=>{
 const state={session:'demo',round:'number',phase:'QUESTION_ACTIVE',question:{type:'numeric'}};
 const input={value:'',oninput:()=>{}};
 const form={onsubmit:()=>{}};
 const elements={'#typed-form':form,'#typed-answer':input};
 let sent:unknown;
 const root={querySelector:(key:keyof typeof elements)=>elements[key],querySelectorAll:()=>[]};
 bindInputs(root,state,{}, {escape:String,submit:(value:unknown)=>{sent=value;}});
 assert.equal(getAnswerDraft(state).touched,false);
 input.value='-2,5';input.oninput();
 assert.deepEqual(getAnswerDraft(state),{value:-2.5,touched:true,valid:true});
 form.onsubmit();
 assert.equal(sent,-2.5);
 input.value='-';input.oninput();
 assert.equal(getAnswerDraft(state).valid,false);
 assert.equal(getAnswerDraft({...state,round:'next'}).touched,false);
});

test('een onaangeraakte rangschikking is geldig maar nog niet aangeraakt',()=>{
 const state={session:'demo',round:'ranking',question:{type:'ranking',options:['A','B','C']}};
 const draft=getAnswerDraft(state);
 assert.equal(draft.valid,true);
 assert.equal(draft.touched,false);
 assert.deepEqual([...draft.value].sort(),[0,1,2]);
});

test('telefooninvoer gebruikt passende toetsenbordinstellingen per vraagtype',()=>{
 const view=(type:string)=>inputView({session:'demo',round:type,phase:'QUESTION_ACTIVE',question:{type}},{},String);
 assert.match(view('numeric'),/inputmode="text" pattern=/);
 assert.match(view('text'),/autocorrect="off" autocapitalize="sentences"/);
 assert.match(view('word'),/autocorrect="off" autocapitalize="none"/);
});
