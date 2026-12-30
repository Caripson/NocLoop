# Security / Säkerhet

**Never include a real token, password, URL with query, report, screenshot, account identifier or trace in an issue.** Do not contact a supplier on another user's behalf. Use [private vulnerability reporting](https://github.com/Caripson/NocLoop/security/advisories/new) if available, otherwise contact the repository owner privately through your existing trusted channel and request a private reporting route. Do not publish details in an ordinary issue. Give the commit, platform and minimal synthetic reproduction. This development preview has no supported public release.

**Lägg aldrig nycklar, lösenord, känsliga länkar, skärmbilder eller råa svar i ett ärende.** Använd [privat rapportering](https://github.com/Caripson/NocLoop/security/advisories/new) om funktionen är tillgänglig. Kontakta annars ägaren enskilt via er befintliga betrodda kanal och be om en privat rapporteringsväg. Ange versions-ID, miljö och ett syntetiskt exempel. Förhandsversionen saknar publik supportutfästelse.

## Boundaries / Gränser

* [MCP](docs/mcp.md) is optional. Verify the origin in the connector window before granting access. Use an approved AI client and a trusted computer. Keep ports 4197 and 4178 private. The tools return numbered readings. A client with separate access to the browser or local files may have wider permissions.
* Kontrollera adressen i anslutningsfönstret innan du godkänner delning. Använd en betrodd klient och dator. Klienten kan spara och vidarebefordra svar. Håll portarna 4197 och 4178 privata.

* A malicious publisher, browser extension, local administrator or person controlling an unlocked profile can observe plaintext. Use a dedicated origin, minimal extensions, full-disk encryption and an attended, managed device. A kiosk UI is a presentation mode. En låst, separat användarprofil minskar risken för insyn. Valvkryptering skyddar lagrade uppgifter.
* Never deploy the repository root, copy a secret into a build variable or grant another project on the hostname access to production. All pages sharing a scheme, hostname and port have access to the same storage namespace. Kataloger på samma värd ger inget skydd mellan webbappar. Läs [hotmodellen](docs/architecture.md).
* Suspected compromise: lock all tabs, stop the companion, revoke the provider token at its source, preserve evidence privately, review the host and use a clean device before restoring. Change the passphrase and review public labels and exports. Vid misstänkt läcka, spärra nyckeln hos leverantören, isolera datorn och granska även nedladdade kopior. Ta aldrig med nycklar i felsökningsunderlag.
