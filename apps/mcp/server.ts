import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { z } from 'zod'
import { brand } from '../../brand.ts'
import { annotations, toolNames, tools, unavailable } from '../../packages/contracts/mcp.ts'
import { listen } from './relay.ts'

async function run() {
  const relay = await listen()
  const transport = serveStdio(
    () => {
      const server = new McpServer(
        { name: brand.export, version: brand.version },
        { capabilities: { tools: {} } },
      )
      for (const name of toolNames) {
        const { title, description, output } = tools[name]
        server.registerTool(
          name,
          { title, description, annotations, inputSchema: z.strictObject({}), outputSchema: output },
          async () => {
            const reading = await relay.ask(name)
            if (!reading) return { isError: true, content: [{ type: 'text' as const, text: unavailable }] }
            return {
              content: [{ type: 'text' as const, text: JSON.stringify(reading) }],
              structuredContent: reading,
            }
          },
        )
      }
      return server
    },
    { onerror: () => {} },
  )
  const stop = () => {
    relay.close()
    void transport.close()
  }
  process.stdin.once('end', stop)
  process.stdin.once('error', stop)
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}
run().catch(() => {
  process.stderr.write(
    'NocLoop MCP could not start. Check that the local connector port 4197 is available.\n',
  )
  process.exitCode = 1
})
