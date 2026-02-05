# Title: Understand MCP with Next.js: Making a GitHub Repo Detective

## Project Goal & Philosophy

**The Problem:**
As developers, we are hoarders. We accumulate hundreds of "Zombie Repos"—projects we started, forgot, and abandoned. Trying to remember if that cool side project was named `taxi-app-v2` or `react-native-taxi-experiment` is a nightmare, especially since standard GitHub search demands exact keywords.

**The Solution:**
Meet **RepoRanger**—a Chat Interface that acts as your personal "Repository Detective." Unlike a standard CLI that just executes what you type, RepoRanger investigates intent.

- **Input:** _"Show me the last commit on that taxi app I built."_
- **AI Reasoning:** _"I don't know exactly which repo that is yet. I will first search for 'taxi' and 'react native' to find candidates, ask the user to confirm if there are duplicates, and only then fetch the commit history."_

## Tech Stack: The "Vibe Coder" Stack

To build this agent, we are using a stack designed for intelligent orchestration:

- **Framework:** [Next.js 14+](https://www.google.com/search?q=https://nextjs.org/) (App Router) – The body that hosts our application.
- **Protocol:** **MCP (Model Context Protocol)** – The universal connector that lets our AI talk to external systems.
- **Server:** Official GitHub MCP Server (`@modelcontextprotocol/server-github`) – The tool provider that knows how to speak "GitHub."
- **AI SDK:** Vercel AI SDK (Core + React) – The manager that handles streaming and chat state.
- **LLM:** OpenAI (GPT-4 Turbo) or Anthropic (Claude 3.5 Sonnet) – The brain behind the operation.

---

## Phase 1: The Foundation (Setup & Configuration)

### Goal

Our first mission is to initialize the Next.js project and secure the environment. We need to set up the stage so our AI can communicate safely with the outside world.

### Prerequisites & Setup

We start by creating a fresh Next.js application using the App Router and Tailwind CSS. Then, we install the specific packages that make up our "Agentic" capabilities.

```bash
# Scaffold the project
npx create-next-app@latest reporanger --typescript --tailwind --eslint

# Install AI and MCP dependencies
npm install ai @ai-sdk/openai @modelcontextprotocol/sdk zod

```

Security is paramount here. We configure our `.env.local` to store sensitive keys.

```
# .env.local
GITHUB_PERSONAL_ACCESS_TOKEN=... # Authenticates the MCP server
OPENAI_API_KEY=...               # Powers the Brain

```

### Key Concepts

- **Next.js App Router**: This acts as our "Host Application." We chose it specifically because it allows us to run the MCP client securely on the server-side (keeping your API tokens safe from the browser) while still giving users a snappy, reactive UI.
- **MCP (Model Context Protocol)**: Think of this as a USB port for AI models. It’s a standard way for our app to plug into "servers" (like GitHub, Google Drive, or Slack) without writing custom API wrappers for each one.
- **Vercel AI SDK**: The conductor of the orchestra. It manages the chat history, tool round-trips, and streams the AI's response text to the frontend.

### Architecture Decision: Why Next.js?

We need a robust backend to handle the persistent connection to the MCP server. A standard client-side React app cannot easily spawn a local process (Stdio) or securely hold your GitHub Personal Access Token. Next.js provides **API routes** and **Server Actions**, which are the perfect secure environments to "host" our MCP client logic.

## Phase 2: The MCP Bridge (Connecting the "Brain" to the "Hands")

### Goal

Now we need to spawn the official GitHub MCP server and create a bridge (transport layer) so our LLM can use GitHub's tools.

### The Code Walkthrough: `lib/mcp.ts`

We are implementing a **Singleton MCP Client**. This is a crucial pattern in Next.js. Without it, every time a user sends a message, we might accidentally spawn a fresh instance of the GitHub server, eventually crashing our machine with too many processes.

#### 1. The Transport Layer

We use `StdioClientTransport` to run the official GitHub MCP server directly via `npx`. This is the beauty of MCP: we don't need to write GitHub API calls. We just launch the server, and it handles the rest.

```typescript
const transport = new StdioClientTransport({
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-github'],
  env: {
    ...process.env,
    // Critical: Pass the token to the spawned process
    GITHUB_PERSONAL_ACCESS_TOKEN: process.env.GITHUB_PERSONAL_ACCESS_TOKEN!,
  },
});
```

#### 2. The Singleton Pattern

Since Next.js "hot-reloads" during development, we need to ensure our connection survives those reloads. We attach the client to the global scope so it persists, preventing "zombie" processes.

```typescript
declare global {
  var mcpClient: Client | undefined;
}

export async function getMcpClient() {
  if (global.mcpClient) return global.mcpClient;

  // ... (connection logic)

  await client.connect(transport);
  if (process.env.NODE_ENV === 'development') {
    global.mcpClient = client;
  }
  return client;
}
```

### Tool Discovery

Once the connection is established, we can ask the server, _"What can you do?"_ using `client.listTools()`. It will reply with capabilities like:

- `search_repositories` (The Detective's magnifying glass)
- `get_file_contents` (Reading the evidence)
- `list_commits` (Checking the history)
- `open_pull_request` (Taking action)

### Blog Narrative: The Magic of `npx`

Did you notice we didn't install the GitHub MCP server in our `package.json`? We instructed the SDK to run `npx -y @modelcontextprotocol/server-github`.

This highlights a core philosophy of MCP: **Tools as Processes**. Our application doesn't need to know _how_ to authenticate with GitHub's REST API or how to parse JSON responses. It simply "pipes" instructions to this black-box server that already knows exactly what to do.

## Phase 3: The "Detective" Logic (System Prompting & Routing)

### Goal

An AI with tools but no instructions is dangerous. We need to teach the AI to **investigate** before answering. We want to prevent it from guessing repository names or hallucinating files that don't exist.

### Key Concept: System Prompt Engineering

The System Prompt is the "Operating System" for our agent. We don't just tell it "You are helpful." We define a strict algorithm in natural language:

1. **Search First**: If the user is vague (e.g., "my taxi app"), do not guess. Search.
2. **Clarify**: If the search returns too many results, stop and ask the user.
3. **Fetch**: Only read files once the target is confirmed.

### The Code Walkthrough: `api/chat/route.ts`

We use the Vercel AI SDK's `streamText` function to connect our LLM (GPT-4) with the [MCP tools we discovered in Phase 2](https://www.google.com/search?q=%23tool-discovery).

#### 1. The "Detective" System Prompt

```typescript
system: `You are a GitHub Detective (RepoRanger). 
Your goal is to help the user find information about their repositories.

RULES:
1. ALWAYS start by searching if the user's query is properly vague (e.g., "that taxi app").
   Use 'search_repositories' for this.
2. If the search returns 5+ results or is ambiguous, ASK the user to clarify. Do NOT guess.
3. Only once the repo is confirmed, use other tools like 'list_commits'.`;
```

#### 2. Wrapping MCP Tools for the AI SDK

We can't just pass `client.listTools()` directly to the Vercel SDK yet. We need to map them. This gives us a powerful opportunity to **intercept and modify** calls before they hit the real server.

```typescript
tools: {
  search_repositories: tool({
    description: 'Search for GitHub repositories. Use this first.',
    parameters: z.object({
      query: z.string().describe('The search query'),
    }),
    execute: async (args: any) => {
      // ... logic here (see below)
      return mcpClient.callTool({
        name: 'search_repositories',
        arguments: args,
      });
    },
  }),
  // ... maps for list_commits, get_file_contents
}

```

### ⚠️ Real-World Issue: The "Global Search" Error

During implementation, we hit a major snag that you might encounter too.

**The Error:**
When we asked the agent "Find my notes app," it returned successful results—but they were random popular repositories from _other people_ on GitHub (e.g., `standard notes`, `microsoft/notes`).

**The Cause:**
The GitHub MCP server's `search_repositories` tool wraps the standard GitHub Search API. By default, searching `taxi` searches **all of GitHub**, not just your account.

**The Fix:**
We implemented "Middleware" logic inside our tool definition to restrict the search scope.

```typescript
execute: async (args: any) => {
  // Hack: Force the search to be scoped to our user
  // In a real app, you'd fetch the authenticated user dynamically
  const query = args.query.includes('user:')
    ? args.query
    : `${args.query} user:EnappdLLC`; // <--- RESTRICTION ADDED

  const result = await mcpClient.callTool({
    name: 'search_repositories',
    arguments: { ...args, query },
  });
  return result.content;
},

```

**The Lesson:**
MCP tools are powerful but "raw." Your host application often needs to act as a **governance layer**, modifying tool inputs (like appending `user:YourName`) to ensure safety and correctness before passing them to the actual server.

### Verifying the Detective

Before we build the frontend, let's prove our "Detective" logic works by hitting the API directly. We want to see if the AI _chooses_ to use the search tool instead of hallucinating an answer.

Run this `curl` command in your terminal:

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages": [{"role": "user", "content": "Find my taxi app"}]}'

```

**What to look for in the response:**

You won't get a plain text answer. Instead, you'll see a **Tool Call** in the stream. Look for `toolName": "search_repositories"`.

```json
{
  "toolCallId": "call_...",
  "toolName": "search_repositories",
  "args": { "query": "taxi app" }
}
```

This confirms our [System Prompt](https://www.google.com/search?q=%23detective-system-prompt) is working: The AI realized it didn't know the answer, so it reached for the `search_repositories` tool.

## Phase 3.5: Real-World Troubleshooting (Taming the Infinite Loop)

### The "Taxi App" Incident

After implementing the basic logic, we ran a simple test: _"Find my taxi app."_
Instead of a clean answer, we encountered two critical behavioral issues common in Agentic AI:

1. **The Infinite Loop:** The AI would find the results, ignore them, and try to search again... and again.
2. **Tool Chaining Hallucinations:** Once it found the repo, it immediately tried to call `list_commits` on the first result without asking the user. It hallucinated that it knew _which_ taxi app we wanted.

### The Problem: Message Visibility

We initially tried to fix this by modifying the System Prompt ("Do not search twice!"). It failed.
We then tried to inspect the message history to programmatically disable the tool.

```typescript
// Failed Attempt: Looking for a 'tool' role
const lastMessage = messages[messages.length - 1];
const isToolResult = lastMessage?.role === 'tool';
```

This failed because of a **Gotcha** in the Vercel AI SDK (and many LLM APIs).
**The Gotcha:** Tool results are often bundled inside an `assistant` message under a `toolInvocations` property, NOT as a separate standalone message with the role `role: 'tool'`. Our code was looking for a message that didn't exist.

### The Fix: Server-Side Guardrails

We implemented a **"One Step at a Time"** policy. We essentially take away the AI's car keys after it drives once. We force the AI to stop thinking and start talking immediately after receiving data.

#### 1. Correctly Detecting Tool Results

We updated our logic to inspect the `toolInvocations` array deeply:

```typescript
const isToolResult =
  lastMessage?.role === 'tool' ||
  (lastMessage?.role === 'assistant' &&
    lastMessage?.toolInvocations?.some((inv) => inv.state === 'result'));
```

#### 2. The Anti-Chaining Pattern

If we detect that the previous turn was a Tool Result, we **strip all tools** from the AI for the current turn.

```typescript
// STRICT MODE: If the last message was a tool result, disable ALL tools.
const toolsToUse = isToolResult ? {} : availableTools;

// Inject a System Note to remind the model it has data
if (isToolResult) {
  messages.push({
    role: 'system',
    content: 'SYSTEM INSTRUCTION: The search is COMPLETE... Summarize now.',
  });
}
```

**Why this works:**
The AI literally _cannot_ hallucinate a tool call because the functions don't exist in its context anymore. It is forced to rely on the JSON data present in the history and generate a natural language summary.

### Result

Now, the flow is deterministic and user-friendly:

1. **User:** "Find my taxi app"
2. **AI:** Calls `search_repositories` (Tools: `[search, list_commits, ...]`)
3. **Tool:** Returns JSON.
4. **Server:** Detects result -> **Sets Tools to `{}**`.
5. **AI:** (Can't search, can't list commits) -> "Found 9 repositories. Here they are..."
