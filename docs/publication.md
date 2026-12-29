# Publicatiecontrole

Voorgestelde bestemming is de openbare repository `petorian/petorian-party-studio` met GitHub Pages onder `/petorian-party-studio/`. Publicatie vereist goedkeuring van de bestemming, zichtbaarheid en inhoud.

- [Oorspronkelijke bronselectie](source-allowlist.json) en [volledige publicatielijst](publication-files.txt).
- De publicatiekopie gebruikt een nieuwe Git-geschiedenis met één initiële commit. De oorspronkelijke werkmap en Git-geschiedenis blijven behouden.
- De runtimebron van de Windows-release 0.3.1 staat op tag `v0.3.1-source`. De openbare repository bevat ook de site, tests en extra openbare voorbeeldquiz met media. Het Windows-pakket bevat alleen de startquiz.
- Vanaf versie 0.3.2 verwijst de releasetag direct naar de bijbehorende broncommit. Release 0.3.3 bevat ook de vragenhusselaar in Studio en nieuwe antwoordvolgordes per spelavond. De vaste downloadverwijzing gebruikt `releases/latest`.
- Release 0.3.4 corrigeert het invoegen van vragen per ronde en toont een invoeglijn tijdens slepen. Het pakket en de broncode gebruiken dezelfde versie.
- Privéquizzen, uploads, spelresultaten en sessiebestanden, lokale caches, back-ups, distributiearchieven en bestaande Git-metadata zijn buiten de kopie gehouden. Netwerkfixtures gebruiken gereserveerde voorbeeldadressen.
- Bronbestanden en de gebouwde website kregen een patrooncontrole op sleutels, tokens, inloggegevens, contactgegevens en lokale netwerk- en padgegevens. Bij twee mediatests zijn opzettelijk fictieve inloggegevens gebruikt. De meegestuurde media zijn beperkt tot de gedocumenteerde voorbeelden en finale-effecten. Beschikbare beschrijvende metadata is uit deze media verwijderd. Een patrooncontrole dekt alleen de gebruikte signalen af.
- De schone npm-installatie, TypeScript-build en 78 regressietests slaagden. Lokale links en assets in de gebouwde pagina’s zijn gecontroleerd. De browserverbinding naar de lokale testserver liep vast. De volledige desktop- en mobiele browsercontrole staat nog open.

Versie 0.3.5 bundelt husselvoorkeuren per vraag en antwoorduitleg met onthullingsafbeeldingen. De Windows-ZIP en brontag v0.3.5 horen bij dezelfde openbare broncommit. De vaste releaseverwijzing blijft behouden.

Versie 0.3.6 bundelt consistente quizinstellingen en het rondemenu. De brontag v0.3.6 en Windows-ZIP verwijzen naar dezelfde schone openbare broncommit. De homepage toont automatisch de versie uit package.json.
