'use client';

import { useChat } from 'ai/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  Terminal,
  Loader2,
  Github,
  Search,
  FileCode,
  GitCommit,
  ChevronRight,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export default function Chat() {
  const { messages, append, isLoading } = useChat({
    maxToolRoundtrips: 2,
  });
  const [localInput, setLocalInput] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Helper to render tool invocation badges and results
  const renderToolInvocation = (toolInvocation: any) => {
    const toolName = toolInvocation.toolName;
    const isCompleted = toolInvocation.state === 'result';
    const result = toolInvocation.result;

    let icon = <Terminal className="w-4 h-4" />;
    let label = toolName;
    let content = null;

    if (toolName === 'search_repositories') {
      icon = <Search className="w-4 h-4" />;
      label = `Searching GitHub for "${toolInvocation.args.query}"`;

      if (isCompleted && result) {
        try {
          // The result might be an array of parts or a direct object depending on the SDK version adaptation
          // Based on logs: [{"type":"text","text":"..."}]
          let resultText = '';
          if (Array.isArray(result) && result[0]?.text) {
            resultText = result[0].text;
          } else if (typeof result === 'string') {
            resultText = result;
          } else if (typeof result === 'object') {
            resultText = JSON.stringify(result);
          }

          const parsed = JSON.parse(resultText);
          if (parsed.items && Array.isArray(parsed.items)) {
            content = (
              <div className="mt-2 flex flex-col gap-2">
                {parsed.items.slice(0, 5).map((repo: any) => (
                  <div
                    key={repo.id}
                    className="p-3 rounded bg-slate-900 border border-slate-700 flex flex-col gap-1 shadow-sm"
                  >
                    <a
                      href={repo.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-blue-300 hover:text-blue-200 hover:underline"
                    >
                      {repo.full_name}
                    </a>
                    <p className="text-xs text-slate-300 line-clamp-2">
                      {repo.description}
                    </p>
                    <div className="flex gap-3 text-[10px] text-slate-400 font-medium">
                      <span>⭐ {repo.stargazers_count || 0}</span>
                      <span>🔀 {repo.forks_count || 0}</span>
                      <span>{repo.language}</span>
                    </div>
                  </div>
                ))}
                <div className="text-[10px] text-slate-400 mt-1 font-medium">
                  Found {parsed.total_count} repositories.
                </div>
              </div>
            );
          }
        } catch (e) {
          console.error('Failed to parse search results', e);
          content = (
            <div className="text-xs text-red-300">Failed to render results</div>
          );
        }
      }
    } else if (toolName === 'list_commits') {
      icon = <GitCommit className="w-4 h-4" />;
      label = `Listing commits for ${toolInvocation.args.owner}/${toolInvocation.args.repo}`;
      // TODO: Add commit list rendering if needed
    } else if (toolName === 'get_file_contents' || toolName === 'read_file') {
      icon = <FileCode className="w-4 h-4" />;
      label = `Reading ${toolInvocation.args.path}`;
    }

    return (
      <div
        key={toolInvocation.toolCallId}
        className="flex flex-col gap-2 p-3 mb-2 text-xs rounded-md bg-blue-950/40 border border-blue-500/30 text-blue-200 font-mono animate-in fade-in slide-in-from-bottom-1"
      >
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-6 h-6 rounded bg-blue-500/20 text-blue-300">
            {isCompleted ? icon : <Loader2 className="w-3 h-3 animate-spin" />}
          </span>
          <span className="opacity-90 font-semibold">{label}</span>
        </div>
        {content}
      </div>
    );
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localInput.trim()) return;
    append({ role: 'user', content: localInput });
    setLocalInput('');
  };

  return (
    <div className="flex flex-col h-screen max-w-4xl mx-auto p-4 md:p-6 font-mono selection:bg-blue-500/30">
      {/* Header */}
      <header className="flex items-center gap-3 mb-8 p-4 rounded-xl bg-slate-900/80 backdrop-blur-md border border-slate-700 shadow-lg">
        <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.2)]">
          <Github className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-300 to-indigo-300">
            RepoRanger
          </h1>
          <p className="text-xs text-slate-300 font-medium">
            Semantic GitHub Detective
          </p>
        </div>
      </header>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto mb-4 space-y-6 pr-2 scrollbar-thin scrollbar-thumb-slate-600 scrollbar-track-transparent">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-4">
            <Terminal className="w-12 h-12 opacity-30" />
            <p className="text-sm font-medium">
              Ready to investigate your repositories.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {[
                'Find my taxi app',
                'Who exposed the API key?',
                'Check recent commits on repo-ranger',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => append({ role: 'user', content: suggestion })}
                  className="px-3 py-1.5 text-xs font-medium rounded-full border border-slate-600 hover:border-blue-400 hover:bg-blue-500/20 hover:text-blue-200 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`
              max-w-[85%] rounded-2xl px-5 py-4 shadow-lg backdrop-blur-md border
              ${
                m.role === 'user'
                  ? 'bg-blue-600/20 border-blue-500/30 text-blue-50 rounded-tr-none'
                  : 'bg-slate-800/90 border-slate-700 text-slate-100 rounded-tl-none'
              }
            `}
            >
              {/* Tool Invocations */}
              <div className="flex flex-col gap-1">
                {m.toolInvocations?.map((toolInvocation) =>
                  renderToolInvocation(toolInvocation),
                )}
              </div>

              {/* Message Content */}
              {m.content && (
                <div className="prose prose-invert prose-sm max-w-none prose-p:text-slate-100 prose-a:text-blue-300 prose-pre:bg-slate-950 prose-pre:border prose-pre:border-slate-700">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {m.content}
                  </ReactMarkdown>
                </div>
              )}
            </div>

            <span className="text-[10px] text-slate-400 font-medium mt-1 px-2">
              {m.role === 'user' ? 'You' : 'Ranger'}
            </span>
          </div>
        ))}

        {/* Loading Indicator */}
        {isLoading ? (
          <div className="flex justify-start">
            <div className="bg-slate-800/90 border border-slate-700 px-4 py-2 rounded-2xl rounded-tl-none flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              <span className="text-xs text-slate-300">Processing...</span>
            </div>
          </div>
        ) : null}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="relative">
        <div className="absolute inset-0 bg-blue-500/5 blur-xl rounded-full" />
        <form
          onSubmit={handleSend}
          className="relative flex items-center gap-2 bg-slate-900 border border-slate-700 p-2 rounded-xl shadow-2xl focus-within:border-blue-500/50 focus-within:ring-1 focus-within:ring-blue-500/20 transition-all"
        >
          <div className="pl-3 text-slate-400">
            <ChevronRight className="w-5 h-5" />
          </div>
          <input
            className="flex-1 bg-transparent border-none outline-none text-slate-100 placeholder:text-slate-500 font-mono text-sm py-2"
            value={localInput}
            onChange={(e) => setLocalInput(e.target.value)}
            placeholder="Command the detective..."
            autoFocus
          />
          <button
            type="submit"
            disabled={isLoading}
            className="p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-blue-900/20"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
