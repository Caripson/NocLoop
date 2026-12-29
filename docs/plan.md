# NocLoop · MVP implementation plan / Arbetsplan

Based on Linear brief 1.2, 29 December 2026. NL numbers refer to the plan, not issue IDs.

1. NL-01/02 · Define first-use trial, check v3 documentation and separate assumptions from observations.
2. NL-03/24/04/05 · Drive three distinct static entries with a deterministic event model and synthetic two-customer replay.
3. NL-25/07/26 · Implement encrypted vault, bounded GET adapter and single-leader browser runtime.
4. NL-06/08/09/10 · Add loopback companion, scoped operator actions, evidence and TV profiles.
5. NL-11 · Exercise builds, browsers, persistence and endurance. Keep unobserved gates open.

Först provar vi händelseförloppet utan kunddata. Sedan ansluter vi webbläsaren och sist den lokala tjänsten. Separat beslut krävs för utskick, publicering och senare milstolpar.

## Decisions / Beslut

* ADR 1. Static multi-page build, relative assets and separate local bundle. No runtime configuration service. Isolate the production origin. Sökvägar ger inget isoleringsskydd.
* ADR 2. Accept only complete snapshots as input to service transitions. Source health, incident workflow and screen focus are independent. Hämtningstid räknas aldrig som mättid.
* ADR 3. Use an authenticated, versioned encrypted snapshot with compare-and-swap in IndexedDB. A single Web Lock owns the writer. Säkerhetskopior utesluter källnyckeln.
* ADR 4. Local operation has a single service writer with a flushed journal. Only paired operators can administer the service. Inga utskick i MVP.
