# Read-only AI tools for NocLoop

[English setup guide](https://caripson.github.io/NocLoop/guide/#mcp) · [Svensk installationsguide](https://caripson.github.io/NocLoop/sv/guide/#mcp) · [Source](../apps/mcp)

Use **Settings → AI & MCP** in the unlocked browser app or the paired local operator. Sharing is off by default. Choose a display containing only services you are allowed to share. Expand **Service numbers on this display** to see how numbers map to names. Try asking “Which services have open incidents, and what are their priorities?”

## Connect a desktop client

Use a trusted client that can launch a local [MCP stdio server](https://ts.sdk.modelcontextprotocol.io/v2/serving/stdio) on the same computer as the browser. The Pages URL serves a static app. It has no remote MCP endpoint.

1. With Node.js 24 and Git installed, get the project. Skip the first three commands if you already have this revision and its dependencies.

   ```sh
   git clone https://github.com/Caripson/NocLoop.git
   cd NocLoop
   npm ci --ignore-scripts
   npm run --silent mcp:config
   ```

2. Add the generated `nocloop` entry to your client's existing MCP server list. If the client uses separate fields, copy the absolute executable path from `command` and the single script path from `args`. Start that server in the client. Regenerate the paths after moving the checkout or changing your Node installation. Keep your UptimeRobot key and vault passphrase out of this configuration.
3. In NocLoop, open **Settings → AI & MCP → Open connector**. In the new window, check that the displayed origin matches your NocLoop tab. Choose **Allow read access**. Keep the NocLoop tab and connector window open. The connector can be minimised. One desktop client and one tab can share at a time.
4. Ask the client to call `nocloop_status`. Check the read count and last tool in NocLoop. Returning to the wallboard keeps the session active. In local mode this closes the privileged operator session and the shared readings come from the scoped display stream.
5. Choose **Stop MCP**, lock NocLoop or close either window to end access. The next session requires a fresh decision. Changing the active display or its service list also ends access. A stopped display cannot retract answers already sent to a client.

## Browser assistants

When supported, choose **Enable WebMCP** to register the same tools in the current document. This mode needs only the open NocLoop tab and a compatible browser assistant. The [WebMCP browser API](https://webmachinelearning.github.io/webmcp/) is experimental. It is separate from the desktop transport. Use an isolated browser profile and a trusted origin. Other applications on the same origin, browser extensions or an agent with independent access to your screen may see more than the MCP tools expose.

## Tool contract

All tools take an empty object. Only the active display is in scope. Each result includes the generation time, most recent source sync and number of shared services. Timestamps are Unix milliseconds. Values can be missing. Match a service number to its local label in the current sharing session.

| Tool | Returned fields |
| --- | --- |
| `nocloop_status` | Service number, health and last successful probe. A neutral state means a successful probe is missing or stale. |
| `nocloop_incidents` | Confirmed open incidents with service number, start, priority and acknowledgement flag. Priority 1 is highest. |
| `nocloop_response_times` | Service number, latency, statistics window, average latency and uptime percentage when available. Check the window end before interpreting historical data. |

Calls read the existing display model. They cannot poll UptimeRobot, acknowledge incidents, change configuration or retrieve a backup. The [projection](../packages/core/mcp.ts) uses an explicit [schema](../packages/contracts/mcp.ts) with no free text. It omits credentials, provider IDs, URLs, aliases, contacts, logs, images and operator notes. The connector validates each reply and does not cache or persist readings. It returns an error when the tab fails to answer within five seconds, the source is stale or no grant is active.

The desktop server listens only on `127.0.0.1:4197` for its approval window. The vault page transfers a private message port to that window after checking its origin and identity. The connector uses a one-use ticket to send the answer to the desktop process. Only the parent client's stdio channel can initiate tool calls. The connector has no HTTP status feed. Keep this port and the separate companion port private. Run the server as an unprivileged user on a computer you trust.

**Privacy.** Your AI client may forward or retain responses. Service numbers and incident times may be sensitive even without names. Use only approved clients and share only data you may disclose under your organisation's rules and [provider terms](https://uptimerobot.com/terms/). Keep a dedicated HTTPS origin or local installation for sensitive monitoring. GitHub Pages projects on one hostname share browser storage.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The client only accepts a URL | Use a client with local stdio support or a compatible browser assistant. |
| The connector does not open | Confirm the MCP server is running in the client. Allow the connector window for this site and check that port 4197 is available. |
| Tools are listed but no readings arrive | Check the selected display, vault lock, provider freshness and connector approval. A frozen tab cannot answer. Refresh the source in NocLoop and reopen sharing if needed. |
| WebMCP is absent | Browser support varies. The desktop path uses the regular browser APIs. |
| Wrong services | Stop sharing. Update the display under **Settings → Displays**. Review the numbers before starting a new session. |

## På svenska

Öppna **Inställningar → AI och MCP** i den upplåsta webbappen eller det parkopplade operatörsläget. Kör `npm run --silent mcp:config` i projektmappen. Lägg till den genererade posten i en betrodd AI-klient på samma dator och starta MCP-servern via klienten. Öppna anslutningsfönstret i NocLoop, kontrollera adressen och välj **Tillåt läsning**. Låt båda fönstren vara öppna. Om **Aktivera WebMCP** visas kan en kompatibel webbläsarassistent läsa samma uppgifter direkt i fliken.

Verktygen visar tjänstenummer, driftstatus, pågående avbrott och svarstider. Nummerlistan finns i NocLoop. Ge aldrig AI-klienten din UptimeRobot-nyckel eller lösenfras. Klienten kan spara eller skicka vidare de svar den får. **Stoppa MCP**, lås NocLoop eller stäng fliken när du är klar.
