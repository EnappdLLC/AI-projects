import { ChatOpenAI } from "@langchain/openai";
import { PromptTemplate } from "@langchain/core/prompts";
import { StreamingTextResponse, LangChainStream } from "ai";
import { getVectorStore } from "@/lib/supabase-vector-store";
import { Document } from "@langchain/core/documents";

export const runtime = "edge";

export async function POST(req: Request) {
  const { messages, data } = await req.json();
  const currentMessage = messages[messages.length - 1].content;
  
  // 1. Retrieve Vectors
  const vectorStore = await getVectorStore();
  const filter = data?.docId ? { fileName: data.docId } : undefined;
  
  // Retrieve SCORES
  const resultsWithScore = await vectorStore.similaritySearchWithScore(currentMessage, 4, filter);
  
  const context = resultsWithScore.map(([doc, _]: [Document, number]) => doc.pageContent).join("\n\n");

  // 2. Setup LLM & Prompt
  const { stream, handlers } = LangChainStream();

  const model = new ChatOpenAI({ 
    modelName: "gpt-4o-mini",
    streaming: true,
    callbacks: [handlers]
  });
  
  const prompt = PromptTemplate.fromTemplate(`
    Answer the user's question based ONLY on the following context:
    {context}
    
    Question: {question}
  `);

  console.log("Starting LLM Stream...");

  // 3. Create Chain
  prompt.pipe(model).invoke({
    context,
    question: currentMessage,
  });

  // 4. Return Stream
  return new StreamingTextResponse(stream);
}
