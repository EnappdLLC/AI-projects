# SETUP_GUIDE.md

## Phase 1: Architecture & Landing Page

### Environment
Create a `.env.local` file in the root of the project (`rag-chat/`).
Currently, no variables are required for the landing page.

### Installation
The project was initialized with the following command:
```bash
npx create-next-app@latest rag-chat \
  --typescript \
  --eslint \
  --no-tailwind \
  --src-dir \
  --app \
  --import-alias "@/*" \
  --use-npm \
  --no-git
```

To install dependencies (if not already done):
```bash
npm install
```

### Development
To run the development server:
```bash
npm run dev
```

### CSS Architecture
- **Global Styles**: `src/app/globals.css` (Base resets, variables)
- **Landing Page Styles**: `src/styles/landing.css` (Claymorphism, Playful theme)

## Phase 2: Database & Service Initialization

### Environment Variables
Add the following to your `.env.local` file:
```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
OPENAI_API_KEY=your_openai_api_key
```

### Installation
Dependencies installed via:
```bash
npm install @langchain/community @langchain/openai @supabase/supabase-js langchain
```

### Database Setup (Supabase)
Run the following SQL in your Supabase SQL Editor:

```sql
-- Enable the pgvector extension to work with embedding vectors
create extension if not exists vector;

-- Create a table to store your documents
create table documents (
  id bigserial primary key,
  content text, -- corresponds to Document.pageContent
  metadata jsonb, -- corresponds to Document.metadata
  embedding vector(1536) -- 1536 works for OpenAI embeddings
);

-- Create a function to search for documents
-- Create a function to search for documents
create or replace function match_documents (
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.5,
  match_count int DEFAULT 10,
  filter jsonb DEFAULT '{}'
)
returns table (
  id bigint,
  content text,
  metadata jsonb,
  similarity float
)
language plpgsql
stable
as $$
begin
  return query
  select
    documents.id,
    documents.content,
    documents.metadata,
    1 - (documents.embedding <=> query_embedding) as similarity
  from documents
  where 1 - (documents.embedding <=> query_embedding) > match_threshold
  and documents.metadata @> filter
  order by similarity desc
  limit match_count;
end;
$$;
```

## Phase 3: The Ingestion Engine

### Endpoint: `/api/ingest`
- **Method**: `POST`
- **Body**: `FormData` with a key `file`.
- **Supported Types**: PDF (`application/pdf`), CSV (`text/csv`).

### Implementation Details
- Uses `pdf-parse` for PDFs.
- Uses `csv-loader` for CSVs.
- Chunk Size: 1000 characters.
- Overlap: 200 characters.

### Installation
```bash
npm install pdf-parse d3-dsv
```

### Testing Ingestion (via Curl)
Prerequisites: ensure server is running (`npm run dev`) and you have valid keys in `.env.local`.

```bash
# Create a dummy CSV file
echo "name,description\nApple,A red fruit\nBanana,A yellow fruit" > test.csv

# Send to API
curl -X POST -F "file=@test.csv" http://localhost:3000/api/ingest
```

## Phase 4: The Retrieval API

### Endpoint: `/api/chat`
- **Method**: `POST`
- **Body**: JSON `{ messages: [{ role: "user", content: "..." }], data: { docId: "optional.pdf" } }`
- **Response**: Streaming text.

### Implementation Details
- **LLM**: `gpt-4o-mini`
- **Vector Search**: Retrieves top 4 matches.
- **Context Injection**: Appends context to the prompt.

### Testing Chat (via Curl)
```bash
# Basic chat test
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [{"role": "user", "content": "What is in the file?"}]
  }'
```

## Phase 5: The Complex Chat UI

### Overview
The frontend is a React-based interface powered by the Vercel AI SDK (`ai`). It manages the chat state, file uploads, and streaming responses in real-time.

### Components
- **`ChatInterface`**: The main container.
    - Handles File Selecion -> calls `/api/ingest`.
    - Handles Chat Input -> calls `/api/chat`.
    - Displays Loading States & Error Messages.
- **`MessageBubble`**: A pure presentational component for rendering "User" vs "AI" text bubbles.

### Key Logic
- **Doc ID Tracking**: When a file is uploaded, its filename is stored in React state.
- **Context Awareness**: On every message submit, if a file is active, its `docId` is sent in the request body (`data: { docId: ... }`).
- **Streaming**: The response body is read as a stream, updating the UI token-by-token.

### Styling
- **Claymorphism**: Soft, 3D-like, floating elements.
- **Responsiveness**: Flexbox layouts ensuring the chat window fits all screen sizes.

### Manual Verification
1.  **Start App**: `npm run dev`
2.  **Upload**: Click the generic 'paperclip' or file icon. Select `test.csv` or `test.pdf`.
    - *Expected*: "File Ready" green badge appears.
3.  **Chat**: Type "What is in this file?".
    - *Expected*: AI responds with information specific to your file.
    - *Debug*: Check terminal logs for `Score` values if you suspect retrieval issues.

