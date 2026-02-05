import { NextResponse } from 'next/server';
import { getMcpClient } from '@/lib/mcp';

export async function GET() {
  try {
    const client = await getMcpClient();
    const result = await client.listTools();

    // Return full tool details to inspect schemas
    return NextResponse.json({
      status: 'Connected',
      tools_found: result.tools.length,
      tools: result.tools,
    });
  } catch (error) {
    console.error('MCP Error:', error);
    return NextResponse.json(
      {
        status: 'Error',
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
