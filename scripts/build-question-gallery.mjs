import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {typeCatalog} from '../public/studio-library.js';

const categories = {
  Kennis: ['choice', 'truefalse', 'multiple', 'text'],
  Denkwerk: ['numeric', 'estimate', 'ranking', 'odd', 'higherlower'],
  Groepsspel: ['vote', 'poll', 'majority', 'minority', 'word'],
  Reactiesnelheid: ['buzzer'],
  Multimedia: ['picture', 'music', 'sound', 'video', 'pixel', 'blur', 'zoom']
};
const quiz = JSON.parse(await readFile('data/quizzes/e110aa00-1e34-4cf5-9498-8024af60c644.json', 'utf8'));
const ids = Object.values(categories).flat();
if (ids.length !== typeCatalog.length || new Set(ids).size !== ids.length) {
  throw Error('De vraagtypegalerij moet elk type uit de Studio-catalogus precies één keer tonen.');
}

await mkdir('_site/gallery/media', {recursive:true});
const groups = [];
for (const [label, types] of Object.entries(categories)) {
  const examples = [];
  for (const id of types) {
    const type = typeCatalog.find(item => item.id === id);
    const example = quiz.questions.find(q => (q.template || q.type) === id);
    if (!type || !example) throw Error('Voorbeeld voor vraagtype ontbreekt: ' + id);
    const question = {...example, title:example.title.replace(/\s*\([^()]*\)$/, '')};
    if (question.media) {
      const source = question.media.src;
      if (!/^\/media\/e110aa00-1e34-4cf5-9498-8024af60c60[1-7]\.(jpg|png|wav|mp4)$/.test(source)) {
        throw Error('De galerij ondersteunt alleen de meegeleverde voorbeeldmedia.');
      }
      const file = source.split('/').at(-1);
      await cp('data/media/' + file, '_site/gallery/media/' + file);
      question.media.src = 'media/' + file;
    }
    examples.push({...type, question});
  }
  groups.push({label, examples});
}
await cp('site/gallery/gallery.js', '_site/gallery/gallery.js');
await writeFile('_site/gallery/catalog.js', 'export default ' + JSON.stringify(groups) + ';\n');
export const questionTypeCount = ids.length;
