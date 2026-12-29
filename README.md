# Party Studio

Voor quizmakers die thuis, in een vereniging of op een evenement een eigen quizavond willen organiseren. Bouw een quiz in Studio, bedien het spel als quizmaster en laat spelers deelnemen via hun telefoon op hetzelfde netwerk. Een apart podiumscherm toont de vragen, uitslagen en Grand Finale.

[Projectsite](https://petorian.github.io/petorian-party-studio/) · [Browserdemo](https://petorian.github.io/petorian-party-studio/demo/) · [Handleiding](https://petorian.github.io/petorian-party-studio/docs/)

De lokale app heeft drie quizthema’s. In Studio kun je de zijpanelen verstellen en inklappen. In Quizmaster toont het draaiboek miniaturen bij afbeeldingsvragen.

Met **⇄ Husselen** boven de vragenlijst hussel je de vragen binnen hun rondes. Klik op **Bewaren** om die volgorde op te slaan. Je kunt vragen ook naar een andere plek of ronde slepen. De antwoordkeuzes worden per nieuwe spelavond standaard gehusseld; je kunt dit per vraag uitzetten. Alle schermen gebruiken dezelfde volgorde en de juiste antwoorden verhuizen mee. Bij hervatten blijft de volgorde van die spelavond behouden.

**+ Vraag** binnen een ronde plaatst de nieuwe vraag direct na de laatste vraag van die ronde. Bij slepen geeft een dunne invoeglijn aan waar de vraag tussenkomt. De bovenste helft van een kaart kiest de plek ervoor, de onderste helft de plek erachter. Klik op **Bewaren** om de volgorde vast te leggen.

## Lokaal draaien

Voor Windows x64 kun je het [Party Studio-pakket](https://github.com/petorian/petorian-party-studio/releases/latest) downloaden. Pak het ZIP-bestand volledig uit en dubbelklik op **Start Party Studio.cmd**. De browser opent automatisch. Node.js is inbegrepen.

Vergelijk het versienummer in de appheader met de versie in de ZIP-naam. De releasepagina blijft het vaste adres voor de nieuwste download. De ZIP bevat de startquiz. De extra voorbeeldquiz en bijbehorende media staan in deze bronrepository.

### Bijwerken naar een nieuw Windows-pakket

**Via `.pquiz`**. Open vóór het afsluiten in je oude installatie **Studio → Mijn quizzen**. Kies per quiz via **⋮** de optie **Exporteren (.pquiz)**. Start de nieuwe installatie en kies daar **Importeren**. De quiz en bijbehorende lokale media verhuizen samen. Je kunt stap 3 voor die quizzen overslaan. Opgeslagen spelavonden en resultaten kopieer je apart.

1. Druk in het oude startvenster op **Enter** en wacht tot Party Studio is afgesloten.
2. Download het nieuwste ZIP-bestand en pak het uit in een **nieuwe map**. Bewaar de oude map als back-up.
3. Kopieer je eigen quizzen uit `data/quizzes` en hun uploads uit `data/media` naar dezelfde mappen in de nieuwe installatie. Maak ontbrekende mappen aan. Laat de meegeleverde voorbeeldbestanden staan. Wil je je opgeslagen spelavond en resultaten meenemen? Kopieer ook `data/sessions` en `data/results`.
4. Start Party Studio vanuit de nieuwe map en controleer in Studio of je quizzen en media beschikbaar zijn.

### Vanuit de broncode

Installeer Node.js 24 of hoger. Voer vanuit de projectmap uit:

```sh
npm ci
npm run build
npm start
```

Open [Party Studio](http://localhost:3000). Kies een voorbeeldquiz via **Quizmaster**, open de lobby en laat spelers de QR-code scannen. Open **Presentatiescherm** voor het podium.

`npm test` draait de regressietests. Met `npm run test:load` en `npm run test:load:types` test je de lokale server met gesimuleerde spelers. Op Windows kun je het portable pakket bouwen met `node scripts/package-windows.mjs`.

## Site en demo

`npm run build:site` gebruikt de bestaande TypeScript-build en schrijft de statische site naar `_site`. Serveer die map via HTTP. De site gebruikt relatieve assetpaden en kan onder een repositorypad worden geopend. De workflow voor GitHub Pages start handmatig.

De demo laat je de lobby openen, meerkeuze en volgordevragen insturen, antwoorden onthullen en de eindstand bekijken. De twee medespelers en spelbediening zijn lokaal gesimuleerd. De demo hergebruikt de antwoordbediening en beoordeling van het project. De zelfstandige Node.js-app biedt onder meer echte deelnemers, vraagmedia, quizbestanden en een aparte stage.

- [Architectuur](ARCHITECTURE.md)
- [Quizbestanden uitwisselen](docs/pquiz-format.md)
- [Herkomst voorbeeldmedia](data/media/DEMO_MEDIA.md)
- [Licenties van dependencies en assets](docs/dependencies.md)
- [Publicatiecontrole](docs/publication.md)

## Licentie

De broncode is beschikbaar onder de [PolyForm Noncommercial License 1.0.0](LICENSE) voor niet-commercieel gebruik. De afzonderlijke licenties van meegeleverde assets en dependencies blijven gelden.


### Antwoordvolgorde en toelichting

Vanaf 0.3.5 kies je per keuzevraag bij **Eigenschappen → Antwoorden husselen** of de antwoorden bij een nieuwe spelavond worden gehusseld. Standaard staat dit aan; uit behoudt de Studio-volgorde. Via **Quizinstellingen → Antwoorden husselen → Aan bij alle keuzevragen / Uit bij alle keuzevragen** pas je de keuze toe op alle bestaande vragen. Daarna kun je per vraag afwijken. Klik op **Bewaren** en start een nieuwe spelavond om de gewijzigde quiz te gebruiken. Rangschikvragen behouden hun eigen spelmechanisme.

Onder de antwoorden vind je **Bij het juiste antwoord**. Voeg een uitleg, een afbeelding of beide toe. Afbeeldingen kun je uploaden (PNG, JPG, GIF, WebP; maximaal 50 MB) of via een HTTPS-afbeeldingslink toevoegen. Gebruik **Onthul antwoord** in de podiumpreview om het resultaat te bekijken. Uitleg en afbeelding verschijnen pas bij de onthulling op het podium. Lokale afbeeldingen en husselvoorkeuren gaan mee bij export/import via **.pquiz**; externe afbeeldingen blijven internet vereisen. Gebruik voor deze nieuwe velden versie 0.3.5 of hoger bij importeren.

### Quizinstellingen en rondes beheren (0.3.6)

In **Quizinstellingen** hebben **Antwoord onthullen** en **Antwoorden husselen** dezelfde bediening. De husselkeuze toont automatisch **Verschilt per vraag** zodra keuzevragen verschillende instellingen hebben. De telling geeft aan bij hoeveel keuzevragen husselen aan staat. Een keuze voor alle vragen past alleen de bestaande keuzevragen aan; nieuwe vragen beginnen standaard met husselen aan.

Klik op **⋮ naast een rondenaam** om **Naam wijzigen**, **Omhoog verplaatsen** of **Omlaag verplaatsen** te kiezen. Dit werkt ook bij ingeklapte rondes. Een nieuwe naam geldt voor alle vragen in de ronde; een reeds gebruikte rondenaam wordt geweigerd. Verplaatsen neemt de hele ronde mee en behoudt de onderlinge vraagvolgorde. Vraagnummering en de geselecteerde vraag worden bijgewerkt. Klik op **Bewaren** om wijzigingen vast te leggen; een al lopende spelavond verandert hierdoor niet.

### Quizresultaten en vraagacties

Klik op een afgeronde vraag in het draaiboek van Quizmaster of kies na afloop **Bekijk resultaten**. Per vraag zie je het ingestuurde antwoord, de beoordeling en de punten. Anonieme inzendingen blijven afgeschermd. De quiz blijft tijdens het bekijken op de actuele vraag. Als spelhistorie aanstaat, worden de resultaten na afloop lokaal opgeslagen in `data/results`.

Met **⋮ Vraagacties → Vraag overslaan** ga je vóór de start door naar de volgende vraag. Is de vraag al gestart en nog niet onthuld, kies dan **Vraag ongeldig verklaren** en bevestig. Inzendingen blijven beschikbaar, de vraag telt voor niemand mee en eventuele buzzerpunten voor die vraag worden teruggedraaid.
