import {QuestionTypes,type Question} from './contracts.js';

export const IntroKeys=[...QuestionTypes,'picture','music','sound','video','pixel','blur','zoom','odd','higherlower'] as const;
type IntroKey=typeof IntroKeys[number];
type Guide={icon:string;title:string;description:string;steps:readonly string[]};
const guides:Record<IntroKey,Guide>={
 choice:{icon:'☷',title:'Meerkeuze',description:'Eén antwoord is goed. Welk kies jij?',steps:['Lees de vraag op het podium','Tik op één antwoord','Je keuze staat meteen vast']},
 truefalse:{icon:'◐',title:'Waar of onwaar',description:'Klopt de uitspraak op het podium?',steps:['Lees de uitspraak','Kies waar of onwaar','Je keuze staat meteen vast']},
 multiple:{icon:'☑',title:'Meerdere juiste antwoorden',description:'Er kunnen meerdere antwoorden goed zijn.',steps:['Vink alle juiste antwoorden aan','Controleer je selectie','Tik op Antwoorden insturen']},
 buzzer:{icon:'ϟ',title:'Buzzer Arena',description:'Weet je het? Laat van je horen!',steps:['Lees of beluister de vraag','Druk op BUZZ op je telefoon','Wacht op je beurt en antwoord hardop']},
 text:{icon:'✎',title:'Open antwoord',description:'Dit keer geef je zelf het antwoord.',steps:['Lees de vraag','Typ je antwoord op je telefoon','Tik op Antwoord insturen']},
 numeric:{icon:'#',title:'Getal invoeren',description:'Het antwoord is een getal.',steps:['Let op de gevraagde eenheid','Vul het getal in, eventueel met een komma','Stuur je antwoord in']},
 estimate:{icon:'≈',title:'Schatting',description:'Hoe dicht kom jij bij de werkelijke waarde?',steps:['Maak je beste schatting','Vul het getal in en stuur het in','Hoe dichterbij, hoe beter']},
 ranking:{icon:'↕',title:'Zet in de juiste volgorde',description:'De antwoorden staan door elkaar.',steps:['Lees wat de juiste volgorde moet zijn','Sleep de items in de juiste volgorde','Tik op Volgorde insturen']},
 vote:{icon:'♟',title:'Stem op een speler',description:'Wie kies jij? Je stem is anoniem.',steps:['Lees de vraag op het podium','Kies een speler op je telefoon','Bekijk straks de uitslag op het podium']},
 poll:{icon:'◉',title:'Stem op een antwoord',description:'Laat weten wat jij vindt. Je stem is anoniem.',steps:['Bekijk de mogelijkheden','Tik op jouw keuze','Bekijk samen de uitslag']},
 majority:{icon:'♟',title:'Meerderheid',description:'Denk zoals de rest: de populairste keuze wint.',steps:['Lees de vraag','Kies wat de meeste spelers zullen kiezen','Je keuze staat meteen vast']},
 minority:{icon:'◇',title:'Minderheid',description:'Durf anders te kiezen: de minst gekozen inzending wint.',steps:['Bekijk de antwoorden','Kies wat zo min mogelijk anderen kiezen','Je keuze staat meteen vast']},
 word:{icon:'☁',title:'Woordwolk',description:'Samen vullen jullie het podium met woorden.',steps:['Lees de opdracht','Typ een woord of korte tekst','Stuur in en bekijk straks de woordwolk']},
 picture:{icon:'▧',title:'Afbeeldingsvraag',description:'Kijk goed: de afbeelding geeft je een aanwijzing.',steps:['Bekijk de afbeelding op het podium','Lees de vraag','Tik op één antwoord op je telefoon']},
 music:{icon:'♫',title:'Muziekquiz',description:'Spits je oren en herken het fragment.',steps:['Luister naar de muziek','Bekijk de antwoordmogelijkheden','Tik op één antwoord']},
 sound:{icon:'♪',title:'Herken het geluid',description:'Wat hoor je? Luister goed.',steps:['Luister naar het fragment','Lees de vraag op het podium','Tik op één antwoord']},
 video:{icon:'▶',title:'Videovraag',description:'Kijk en luister naar het fragment op het podium.',steps:['Volg het fragment','Lees wat er wordt gevraagd','Tik op één antwoord op je telefoon']},
 pixel:{icon:'▦',title:'Pixel Reveal',description:'Een verborgen afbeelding wordt steeds duidelijker.',steps:['Bekijk de blokjes op het podium','Herken je de afbeelding?','Tik op één antwoord op je telefoon']},
 blur:{icon:'◌',title:'Blur Reveal',description:'Een wazige afbeelding wordt langzaam scherp.',steps:['Kijk hoe de afbeelding verschijnt','Bedenk welk antwoord past','Tik op één antwoord op je telefoon']},
 zoom:{icon:'⌕',title:'Zoom Out',description:'We beginnen dichtbij en zoomen langzaam uit.',steps:['Bekijk het detail op het podium','Herken het grotere geheel','Tik op één antwoord op je telefoon']},
 odd:{icon:'◇',title:'Welke hoort er niet bij?',description:'Eén van de antwoorden past niet in het rijtje.',steps:['Vergelijk de mogelijkheden','Zoek de uitzondering','Tik op dat antwoord']},
 higherlower:{icon:'↕',title:'Hoger of lager',description:'Welke kant gaat het op?',steps:['Lees de vraag op het podium','Kies hoger of lager','Je keuze staat meteen vast']}
};
export function questionIntroKey(q:Question):IntroKey{if(q.type!=='choice')return q.type;return q.presentation&&q.presentation!=='standard'?q.presentation:q.template??q.type;}
export function questionIntro(q:Question){const key=questionIntroKey(q);return {key,...guides[key]};}
