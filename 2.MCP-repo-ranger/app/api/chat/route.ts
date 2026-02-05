import { z } from 'zod';
import { streamText, tool } from 'ai';
import { openai } from '@ai-sdk/openai';
import { getMcpClient } from '@/lib/mcp';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();

    // Context Injection: If the last message is from a tool, remind the model to use it.
    const lastMessage = messages[messages.length - 1];

    const mcpClient = await getMcpClient();

    const isToolResult =
      lastMessage?.role === 'tool' ||
      (lastMessage?.role === 'assistant' &&
        lastMessage?.toolInvocations?.some(
          (inv: any) => inv.state === 'result',
        ));

    // ALL available tools
    const availableTools = {
      search_repositories: tool({
        description:
          'Search for GitHub repositories. Use this first to find the correct repo.',
        parameters: z.object({
          query: z.string(),
        }),
        execute: async (args: any) => {
          const query = args.query.includes('user:')
            ? args.query
            : `${args.query} user:EnappdLLC`;

          const result = await mcpClient.callTool({
            name: 'search_repositories',
            arguments: { ...args, query },
          });
          // @ts-ignore
          return result.content.map((c: any) => c.text).join('');
        },
      }),
      list_commits: tool({
        description: 'List commits from a repository.',
        parameters: z.object({
          owner: z.string(),
          repo: z.string(),
          per_page: z
            .number()
            .optional()
            .describe('Number of commits to return'),
          page: z.number().optional(),
        }),
        execute: async (args: any) => {
          const result = await mcpClient.callTool({
            name: 'list_commits',
            arguments: args,
          });
          // @ts-ignore
          return result.content.map((c: any) => c.text).join('');
        },
      }),
      get_file_contents: tool({
        description: 'Get the contents of a file from a repository.',
        parameters: z.object({
          owner: z.string(),
          repo: z.string(),
          path: z.string().describe('Path to the file'),
          ref: z.string().optional().describe('Branch or commit SHA'),
        }),
        execute: async (args: any) => {
          // @ts-ignore
          const result = await mcpClient.callTool({
            name: 'get_file_contents',
            arguments: args,
          });
          // @ts-ignore
          return result.content.map((c: any) => c.text).join('');
        },
      }),
      read_file: tool({
        description:
          'Read the contents of a file from a repository (alias for get_file_contents).',
        parameters: z.object({
          owner: z.string(),
          repo: z.string(),
          path: z.string().describe('Path to the file'),
          ref: z.string().optional().describe('Branch or commit SHA'),
        }),
        execute: async (args: any) => {
          // @ts-ignore
          const result = await mcpClient.callTool({
            name: 'get_file_contents',
            arguments: args,
          });
          // @ts-ignore
          return result.content.map((c: any) => c.text).join('');
        },
      }),
    };

    // STRICT MODE: If the last message was a tool result, disable ALL tools.
    // This forces the model to respond with text only, preventing tool chaining.
    const toolsToUse = isToolResult ? {} : availableTools;

    if (isToolResult) {
      console.log(
        'Chat/Route: Tools disabled for this turn to force text response.',
      );
    }

    if (isToolResult) {
      messages.push({
        role: 'system',
        content:
          'SYSTEM INSTRUCTION: The search is COMPLETE. The results are provided above in the tool output. DO NOT call tools. DO NOT say "I will search". Summarize the results briefly: "I found [X] repositories. Here are the top matches:". List them. End with: "What would you like to do next?"',
      });
    }

    const result = await streamText({
      model: openai('gpt-4o-mini'),

      messages,
      system: `You are a GitHub Detective (RepoRanger). 
      Your goal is to help the user find information about their repositories.

      CRITICAL RULES:
      1. Tools return raw JSON strings. You MUST parse this JSON to understand the results.
      2. If you have search results, DO NOT try to search again. Instead, summarize the findings.
      3. Asking "Which repo?" or listing the options is the correct next step.
      4. Only use 'list_commits' or 'get_file_contents' AFTER the user confirms a specific repository.
      
      Example Flow:
      - User: "Find my taxi app"
      - You: Call 'search_repositories("taxi")'
      - Tool Output: '{"items": [{"name": "taxi-v1", ...}]}'
      - You (Correct): "I found these repositories: 1. taxi-v1..." (Stop and wait for user)
      `,
      tools: toolsToUse,
    });

    // @ts-ignore
    return result.toAIStreamResponse();
  } catch (error) {
    console.error('Chat Route Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
    });
  }
}
