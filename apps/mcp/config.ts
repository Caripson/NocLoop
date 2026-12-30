import { fileURLToPath } from 'node:url'

const nocloop = { command: process.execPath, args: [fileURLToPath(new URL('./server.ts', import.meta.url))] }
process.stdout.write(JSON.stringify({ mcpServers: { nocloop } }, null, 2) + '\n')
