import {readFileSync} from 'node:fs';
import {QuizSchema} from '../shared/contracts.js';
// Alleen bij serverstart; nooit in het kritieke antwoordpad.
export const starterQuiz=QuizSchema.parse(JSON.parse(readFileSync('data/quizzes/demo.json','utf8')));
