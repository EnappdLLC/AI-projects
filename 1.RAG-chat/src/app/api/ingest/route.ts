import { NextRequest, NextResponse } from "next/server";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { CSVLoader } from "@langchain/community/document_loaders/fs/csv";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { getVectorStore } from "@/lib/supabase-vector-store";
import { Document } from "@langchain/core/documents";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    
    if (!file) {
      return NextResponse.json({ error: "No file found" }, { status: 400 });
    }

    // 1. Convert File object to Blob for LangChain loaders
    console.log("Received file type:", file.type);
    const blob = new Blob([await file.arrayBuffer()], { type: file.type });
    let docs = [];

    // 2. Router Logic based on MIME type
    const isPdf = file.type === "application/pdf" || (file.type === "application/octet-stream" && file.name.endsWith(".pdf"));
    const isCsv = file.type === "text/csv" || file.type === "application/vnd.ms-excel" || (file.type === "application/octet-stream" && (file.name.endsWith(".csv") || file.name.endsWith(".txt")));

    if (isPdf) {
      const loader = new PDFLoader(blob, { splitPages: false });
      docs = await loader.load();
    } else if (isCsv) {
      const loader = new CSVLoader(blob);
      docs = await loader.load();
    } else {
      // Fallback or error for unsupported types
       return NextResponse.json({ error: `Unsupported file type: ${file.type}` }, { status: 400 });
    }

    // 3. Split text into manageable chunks
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
    });
    const splitDocs = await splitter.splitDocuments(docs);

    // 4. Inject Metadata (Critical for filtering later)
    // We remove special characters from filename to avoid issues
    const sanitizedFilename = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");

    const docsWithMetadata = splitDocs.map((doc: Document) => {
      doc.metadata = { 
          ...doc.metadata, 
          fileName: sanitizedFilename,
          uploadedAt: new Date().toISOString() 
      };
      return doc;
    });

    // 5. Save to Supabase Vector Store
    const vectorStore = await getVectorStore();
    await vectorStore.addDocuments(docsWithMetadata);

    return NextResponse.json({ ok: true, count: docsWithMetadata.length });

  } catch (error) {
    console.error("Ingestion error:", error);
    return NextResponse.json({ error: "Failed to ingest file" }, { status: 500 });
  }
}
