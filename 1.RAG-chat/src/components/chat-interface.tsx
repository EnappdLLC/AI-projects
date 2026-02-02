"use client";

import { useState, useRef, useEffect } from "react";
import { useChat } from "ai/react";
import { Send, Paperclip, FileText, Loader2, X } from "lucide-react";
import { MessageBubble } from "./message-bubble";
import { clsx } from "clsx";

export default function ChatInterface() {
  const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat({
    api: "/api/chat",
  });

  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<"idle" | "success" | "error">("idle");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      await uploadFile(selectedFile);
    }
  };

  const uploadFile = async (fileToUpload: File) => {
    setIsUploading(true);
    setUploadStatus("idle");

    const formData = new FormData();
    formData.append("file", fileToUpload);

    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        setUploadStatus("success");
      } else {
        setUploadStatus("error");
        console.error("Upload failed");
      }
    } catch (error) {
      console.error("Upload error:", error);
      setUploadStatus("error");
    } finally {
      setIsUploading(false);
    }
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (file) {
        // Pass docId in the request body
        handleSubmit(e, {
            data: { docId: file.name.replace(/[^a-zA-Z0-9.-]/g, "_") } 
        });
    } else {
        handleSubmit(e);
    }
  };

  return (
    <div className="chat-interface">
      {/* Header */}
      <header className="chat-header">
        <div className="brand">
           <div className="logo-icon">R</div>
           <h1>RAG Chat</h1>
        </div>
        <div className="status-indicator">
           {uploadStatus === "success" && <span className="badge-success" style={{color: 'green'}}>File Ready</span>}
           {uploadStatus === "error" && <span className="badge-error" style={{color: 'red'}}>Upload Failed</span>}
        </div>
      </header>

      {/* Messages */}
      <div className="messages-area">
        {messages.length === 0 && (
            <div className="empty-state">
                <h2>Upload a document to get started</h2>
                <p>Supports PDF, CSV, and TXT.</p>
            </div>
        )}
        
        {messages.map((m: any) => (
          <MessageBubble key={m.id} role={m.role as "user" | "assistant"} content={m.content} />
        ))}
        
        {isLoading && (
            <div className="loading-indicator">
                <Loader2 className="animate-spin" size={16} /> Thinking...
            </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="input-area">
        {file && (
             <div className="file-chip">
                <FileText size={14} />
                <span>{file.name}</span>
                <button onClick={() => setFile(null)} className="remove-file"><X size={12}/></button>
             </div>
        )}

        <form onSubmit={onSubmit} className="input-form">
          <label htmlFor="file-upload" className={clsx("upload-btn", isUploading && "disabled")}>
            {isUploading ? <Loader2 className="animate-spin" size={20}/> : <Paperclip size={20} />}
            <input 
                id="file-upload" 
                type="file" 
                onChange={handleFileChange} 
                accept=".pdf,.csv,.txt"
                disabled={isUploading}
                style={{display: 'none'}}
            />
          </label>

          <input
            className="chat-input"
            value={input}
            onChange={handleInputChange}
            placeholder="Ask a question about your document..."
            disabled={isUploading || isLoading}
          />
          
          <button type="submit" className="send-btn" disabled={isLoading || isUploading || !input.trim()}>
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}

function isConnected(status: string) {
    return true; 
}
