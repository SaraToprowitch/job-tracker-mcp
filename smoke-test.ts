// Starts the server the way an MCP client does (stdio), lists its tools and calls each one.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { copyFile } from 'node:fs/promises';

await copyFile('sample-tracker.json', 'smoke-tracker.json');
const transport = new StdioClientTransport({ command: process.execPath, args: ['server.ts'], env: { ...process.env, JOB_TRACKER_PATH: 'smoke-tracker.json' } as Record<string, string> });
const client = new Client({ name: 'smoke-test', version: '1.0.0' });
await client.connect(transport);

const show = (r: any) => console.log(r.isError ? 'ERROR ' : '', r.content[0].text.replace(/\s+/g, ' ').slice(0, 300));
console.log('tools:', (await client.listTools()).tools.map((t) => t.name).join(', '));
show(await client.callTool({ name: 'pipeline_summary', arguments: {} }));
show(await client.callTool({ name: 'search_jobs', arguments: { status: 'ready', minScore: 80 } }));
show(await client.callTool({ name: 'get_job', arguments: { id: 'bluebird-ai' } }));
show(await client.callTool({ name: 'update_status', arguments: { id: 'bluebird-ai', status: 'applied', note: 'applied via company site' } }));
show(await client.callTool({ name: 'get_job', arguments: { id: 'nope' } }));
await client.close();
