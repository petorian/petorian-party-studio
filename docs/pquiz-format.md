# Quizbestanden importeren en exporteren

In **Mijn quizzen** kies je **Importeren**. Exporteren staat in het menu ⋮ van een quiz.

- **.pquiz** neemt de quiz en alle gebruikte lokale media mee. Externe links blijven links en hebben internet nodig.
- **.json** bevat de quizconfiguratie, zonder mediabestanden. Lokale verwijzingen werken alleen als die media op de ontvangende laptop aanwezig zijn. Ontbrekende media geven de status **Aandacht nodig** en blokkeren starten.
- Import maakt altijd een nieuwe quiz met nieuwe vraag-ID’s. Bestaande quizzen worden niet overschreven. Pakketmedia krijgen eveneens nieuwe bestandsnamen. Dupliceren op dezelfde laptop deelt bestaande media; verwijderen verwijdert uitsluitend het quizbestand.

## Pakketversie 1

Een `.pquiz` is een ZIP met deze bestanden:

```text
manifest.json
quiz.json
media/<uuid>.jpg
media/<uuid>.wav
```

`quiz.json` gebruikt het bestaande [QuizSchema](../src/shared/contracts.ts). Lokale media in vragen verwijzen naar `/media/<uuid>.<ext>`. Het manifest somt dezelfde bestanden op zonder de eerste slash. Een cover wordt afgeleid van de eerste vraagafbeelding; zonder afbeelding genereert de bibliotheek een thumbnail.

```json
{
  "formatVersion": 1,
  "quizId": "e110aa00-1e34-4cf5-9498-8024af60c644",
  "title": "Mijn quiz",
  "description": "",
  "createdAt": "2026-12-14T12:00:00.000Z",
  "modifiedAt": "2026-12-14T13:00:00.000Z",
  "minimumAppVersion": "0.3.0",
  "media": []
}
```

Formele manifestvalidatie: [pquiz-manifest.schema.json](pquiz-manifest.schema.json). Alleen pakketversie 1 is momenteel ondersteund; onbekende versies worden geweigerd. Vraagconfiguratie en media moeten ook door de bestaande servervalidatie komen. Een ongeldige import ruimt uitsluitend zijn eigen nieuw aangemaakte media op.

Limieten: JSON 1 MB, pakket 100 MB (ook uitgepakt), individuele media 50 MB, maximaal 200 mediabestanden plus twee JSON-bestanden. Alleen `manifest.json`, `quiz.json` en de vermelde media zijn toegestaan. Dubbele archiefpaden, symlinks, andere bestandstypen, absolute paden en directory traversal worden geweigerd. Er wordt nooit rechtstreeks naar archiefpaden uitgepakt.

De lokale API gebruikt `POST /api/quizzes/import` met een ruwe JSON-body (`application/json`) of ruwe ZIP-body (`application/x-petorian-quiz`). Host- en Origin-controle blijven verplicht. Export: `GET /api/quizzes/:id/export`, met `?format=json` voor JSON.

De bibliotheek berekent de geschatte speelduur als totale vraagduur plus 12 seconden per vraag en 10 seconden per ronde, afgerond naar boven in minuten. Dit is een schatting; de quizmaster bepaalt het werkelijke tempo. Laatste wijziging komt uit het lokale quizbestand.
