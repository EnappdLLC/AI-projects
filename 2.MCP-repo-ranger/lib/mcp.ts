import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

// Global declaration to prevent multiple instances during hot-reloading in development
declare global {
  var mcpClient: Client | undefined;
}

export async function getMcpClient() {
  if (global.mcpClient) {
    return global.mcpClient;
  }

  const transport = new StdioClientTransport({
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-github'],
    env: {
      ...process.env,
      GITHUB_PERSONAL_ACCESS_TOKEN: process.env.GITHUB_PERSONAL_ACCESS_TOKEN!,
    },
  });

  const client = new Client(
    {
      name: 'reporanger-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    },
  );

  await client.connect(transport);

  // In development, save the client to the global object
  if (process.env.NODE_ENV === 'development') {
    global.mcpClient = client;
  }

  return client;
}
