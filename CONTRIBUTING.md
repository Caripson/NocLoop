# Contributing / Bidra

**Help translate** by suggesting a single phrase without a development setup. See the [editor and review guide](locales/README.md). Code changes that introduce runtime copy need matching messages in all shipped languages. Run `npm run translations:sync` after adding a reviewed language file.

**Hjälp till att översätta** med ett enda förslag. Du behöver ingen utvecklingsmiljö för att [föreslå en rad](locales/README.md). Uppdatera alla språkfiler när appen får nya texter. Lägg bara till kompletta och granskade språk i katalogen.

Use the pinned toolchain in [README](README.md). Work on a branch, include a synthetic regression case and explain the evidence, user effect and rollback. Validate `npm ci`, `npm run check`, `npm test`, `npm run build` and `npm run test:e2e`. Never bundle credentials, customer labels or provider bodies. Use English and Swedish copy together. Keep the two runtime boundaries explicit, review dependency licenses, update the matching schema and make migrations reversible. Public contributions follow the [MIT license](LICENSE) and [code of conduct](CODE_OF_CONDUCT.md).

Utgå från verktygsversionerna i [README](README.md). Skapa en gren, lägg till ett syntetiskt test och beskriv effekt och återgång. Kör kommandona ovan. Ändra båda språken samtidigt. Inga kunddata i exempel, loggar eller tester. Kontrollera licenser, datamodell och möjlighet till återgång. Följ [MIT-licensen](LICENSE) och [uppförandekoden](CODE_OF_CONDUCT.md).

## Example / Exempel

For a new provider status, first add a fixture to `tests/provider.test.ts`. Check the upstream contract, then project only allowlisted fields in `packages/core/provider.ts`. Assert loss of visibility cannot recover an open incident, stale values cannot be green, and identical replay yields identical decisions. Run `npm run test:contracts`. For UI changes update `packages/views`, test both languages and regenerate synthetic screenshots via `npm run screenshots`. Check layout and staged images manually.

För en ny källstatus, börja med ett kontraktstest. Kontrollera sedan dokumentationen och tillåt bara de nödvändiga fälten. Ett förlorat svar får aldrig skapa en återställning. Äldre data får aldrig visas gröna. Vid ändringar i TV-vyn ska skärmbilderna genereras från demon och granskas före incheckning. Ny integration kräver separat granskning av nätadress, behörighet, villkor, felbeteende och borttagning. Inga uppladdade insticksprogram körs i processen.

See [architecture and conformance](docs/architecture.md), [evidence](docs/verification.md), [release gates](docs/release.md) and [private reporting](SECURITY.md).
