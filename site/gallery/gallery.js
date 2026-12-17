import groups from './catalog.js';
import {bindInputs, formatAnswer, inputView, isInput} from '../demo/shared/question-ui.js';
import {answerLabel, evaluateAnswer, solution, validateAnswer} from '../demo/shared/answer-mechanisms.js';

const root = document.querySelector('#vraagtypes');
const players = [{id:'you',name:'Jij'}, {id:'nova',name:'Nova'}, {id:'milo',name:'Milo'}, {id:'sam',name:'Sam'}];
const names = new Map(players.map(player => [player.id, player]));
const simulated = {estimate:[39000, 41000, 42500], vote:['nova','milo','nova'], poll:[0,1,1], majority:[0,0,1], minority:[0,0,1], word:['zee','bergen','zee']};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let active, round = 0, stop = () => {};

root.innerHTML = `<div class="gallery-groups" role="group" aria-label="Vraagcategorieën">${groups.map(({label}, i) =>
  `<button type="button" data-group="${i}" aria-pressed="false">${escape(label)}</button>`).join('')}</div>
  <div class="gallery-workspace">
    <div class="gallery-types" role="group" aria-label="Vraagtypes"></div>
    <article class="gallery-example" aria-labelledby="gallery-type-title">
      <h3 id="gallery-type-title"></h3><p class="gallery-description"></p>
      <div class="gallery-demo"></div>
      <div class="gallery-result" role="status" aria-live="polite"></div>
      <button class="gallery-repeat" type="button" hidden>↻ Opnieuw proberen</button>
    </article>
  </div>`;
const list = root.querySelector('.gallery-types'), demo = root.querySelector('.gallery-demo');
const result = root.querySelector('.gallery-result'), repeat = root.querySelector('.gallery-repeat');

function choose(groupIndex, id = groups[groupIndex].examples[0].id) {
  const {examples} = groups[groupIndex];
  if (list.dataset.group !== String(groupIndex)) {
    list.dataset.group = String(groupIndex);
    list.innerHTML = examples.map(type => `<button type="button" data-type="${type.id}" aria-pressed="false"><span aria-hidden="true">${escape(type.icon)}</span>${escape(type.label)}</button>`).join('');
  }
  root.querySelectorAll('[data-group]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.group) === groupIndex)));
  list.querySelectorAll('[data-type]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.type === id)));
  active = examples.find(type => type.id === id);
  draw();
}

function resultsFor(question, value) {
  const entries = (simulated[question.type] ?? []).map((answer, i) => [players[i+1].id, {value:answer}]);
  const context = {player:'you', players:new Set(names.keys()), answers:new Map(entries)};
  const validated = validateAnswer(question, value, context);
  context.answers.set('you', {value:validated});
  const selected = formatAnswer({...question, unit:question.numeric?.unit}, validated, players);
  const answer = answerLabel(question, solution(question), names);
  const {correct} = evaluateAnswer(question, validated, context);
  if (question.type === 'word') {
    const counts = tally([...context.answers.values()].map(item => item.value.toLocaleLowerCase('nl')));
    return `<strong>De woordwolk</strong><ul class="gallery-cloud">${counts.map(([word,count]) => `<li><strong>${escape(word)}</strong><small>${count}×</small></li>`).join('')}</ul>`;
  }
  if (['vote','poll','majority','minority'].includes(question.type)) {
    const counts = tally([...context.answers.values()].map(item => formatAnswer(question, item.value, players)));
    const heading = correct === undefined ? 'Stemverdeling' : correct ? 'Goed gekozen' : 'Deze keuze valt buiten de winnende groep';
    return `<strong>${heading}</strong><ul class="gallery-tally">${counts.map(([label,count]) => `<li><span>${escape(label)}</span><meter min="0" max="${context.answers.size}" value="${count}">${count}</meter><span>${count}</span></li>`).join('')}</ul>`;
  }
  if (question.type === 'estimate') {
    return `<strong>${correct ? 'Jij zit het dichtstbij' : 'Een voorbeeldspeler zit dichterbij'}</strong><p>Jouw schatting: ${escape(selected)} · Werkelijke waarde: ${escape(answer)}</p>`;
  }
  return `<strong>${correct ? 'Goed!' : 'Net mis'}</strong><p>Jouw antwoord: ${escape(selected)} · Juist: ${escape(answer)}</p>`;
}

function tally(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a,b) => b[1] - a[1]);
}

function draw() {
  stop();
  const question = active.question;
  root.querySelector('#gallery-type-title').textContent = active.label;
  root.querySelector('.gallery-description').textContent = active.description;
  demo.innerHTML = '<div class="gallery-media"></div><p class="gallery-prompt"></p><div class="gallery-input"></div>';
  demo.querySelector('.gallery-prompt').textContent = question.title;
  result.replaceChildren();
  repeat.hidden = false;
  const input = demo.querySelector('.gallery-input');
  stop = attachMedia(demo.querySelector('.gallery-media'), question);
  const finish = html => {
    result.innerHTML = html;
    for (const control of input.querySelectorAll('button,input')) control.disabled = true;
    repeat.focus({preventScroll:true});
  };
  const submit = value => {
    try { finish(resultsFor(question, value)); }
    catch (error) { result.textContent = error.message; }
  };
  if (question.type === 'buzzer') {
    input.innerHTML = '<button type="button" class="gallery-buzz">ϟ Buzz</button>';
    input.firstElementChild.onclick = () => finish(`<strong>Jij bent als eerste aan de beurt.</strong><p>De quizmaster beoordeelt het antwoord. Voor deze vraag is het juiste antwoord ${escape(answerLabel(question, solution(question)))}.</p>`);
  } else if (isInput(question)) {
    const state = {session:'gallery', round:++round, phase:'QUESTION_ACTIVE', question:{...question,unit:question.numeric?.unit}, players};
    input.innerHTML = inputView(state, players[0], escape);
    bindInputs(input, state, players[0], {escape, submit});
  } else {
    input.innerHTML = `<div class="options">${question.options.map((option,i) => `<button type="button" class="answer-card answer-${i}" data-answer="${i}"><span class="answer-letter">${String.fromCharCode(65+i)}</span>${escape(option)}</button>`).join('')}</div>`;
  }
  input.querySelectorAll('[data-answer]').forEach(button => button.onclick = () => submit(Number(button.dataset.answer)));
}

function attachMedia(holder, question) {
  const media = question.media;
  if (!media) return () => {};
  const url = new URL(media.src, import.meta.url);
  if (['audio','video'].includes(media.kind)) {
    const element = document.createElement(media.kind);
    element.src = url;
    element.controls = true;
    element.preload = 'none';
    if (media.kind === 'video') {
      element.muted = true;
      element.playsInline = true;
    } else {
      element.setAttribute('aria-label', question.template === 'music' ? 'Muziekfragment' : 'Geluidsfragment');
    }
    holder.append(element);
    return () => {element.pause();element.removeAttribute('src');element.load();};
  }
  const effect = ['pixel','blur','zoom'].includes(question.presentation) ? question.presentation : '';
  const figure = document.createElement('figure'), image = new Image();
  figure.className = 'gallery-image';
  image.src = url;
  image.alt = 'Afbeelding bij de quizvraag';
  figure.append(image);
  holder.append(figure);
  if (question.template === 'picture') {
    const credit = document.createElement('a');
    credit.textContent = 'Foto: TheDigitalArtist · CC0';
    credit.href = 'https://commons.wikimedia.org/wiki/File:Eiffel_tower_paris_france.jpg';
    holder.append(credit);
  }
  if (!effect) return () => {};
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Speel onthulling';
  holder.append(button);
  if (reducedMotion.matches) {
    button.textContent = 'Toon afbeelding';
    image.hidden = true;
    button.onclick = () => {image.hidden = false;button.hidden = true;};
    return () => {};
  }
  let animation, frame, canvas;
  if (effect === 'pixel') {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    figure.append(canvas);
    const ctx = canvas.getContext('2d');
    const pixelate = progress => {
      canvas.width = Math.min(image.naturalWidth, Math.max(8, Math.round(8 * 2 ** (progress * 6))));
      canvas.height = Math.max(1, Math.round(canvas.width * image.naturalHeight / image.naturalWidth));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    };
    image.onload = () => pixelate(0);
    if (image.complete && image.naturalWidth) pixelate(0);
    button.onclick = () => {
      if (!image.naturalWidth) return;
      cancelAnimationFrame(frame);
      canvas.hidden = false;
      const start = performance.now();
      const reveal = time => {
        const progress = Math.min(1, (time-start)/1800);
        pixelate(progress);
        if (progress < 1) frame = requestAnimationFrame(reveal);
        else canvas.hidden = true;
      };
      frame = requestAnimationFrame(reveal);
      button.textContent = '↻ Onthulling herhalen';
    };
  } else {
    const property = effect === 'blur' ? 'filter' : 'transform';
    const from = effect === 'blur' ? 'blur(24px)' : 'scale(3)';
    const to = effect === 'blur' ? 'blur(0)' : 'scale(1)';
    image.style[property] = from;
    button.onclick = () => {
      animation?.cancel();
      animation = image.animate([{[property]:from}, {[property]:to}], {duration:1800,fill:'forwards'});
      button.textContent = '↻ Onthulling herhalen';
    };
  }
  return () => {cancelAnimationFrame(frame);animation?.cancel();image.onload = null;};
}

root.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-group')) choose(Number(button.dataset.group));
  if (button.hasAttribute('data-type')) choose(Number(list.dataset.group), button.dataset.type);
});
repeat.onclick = () => {draw();demo.querySelector('input,button,audio,video')?.focus({preventScroll:true});};
document.querySelectorAll('[data-feature]').forEach(link => link.addEventListener('click', () => {
  const i = groups.findIndex(group => group.examples.some(type => type.id === link.dataset.feature));
  choose(i, link.dataset.feature);
  root.querySelector('#gallery-type-title').focus({preventScroll:true});
}));
root.querySelector('[aria-labelledby="gallery-type-title"]').tabIndex = -1;
choose(0);
