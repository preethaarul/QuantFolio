import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Bot, SendHorizonal, X, ArrowUpRight } from 'lucide-react';
import { sendAIChat } from '../services/api';

interface AIChatDrawerProps {
  portfolioId: number;
}

const SUGGESTED_PROMPTS = [
  'Explain my portfolio risks',
  'Summarise my portfolio performance',
  'Explain my diversification',
];

export const AIChatDrawer: React.FC<AIChatDrawerProps> = ({ portfolioId }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<
  Array<{ sender: 'user' | 'bot'; text: string }>
>([
  {
    sender: 'bot',
    text: 'How can I help you understand your portfolio?'
  }
]);
  const [loading, setLoading] = useState(false);

  // Ref for auto-scrolling message container
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const scrollToBottom = () => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, loading]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input.trim();
    setMessages((prev) => [...prev, { sender: 'user', text: userMsg }]);
    setInput('');
    setLoading(true);

    try {
      const res = await sendAIChat(portfolioId, userMsg);
      setMessages((prev) => [...prev, { sender: 'bot', text: res.data.response }]);
    } catch (err) {
      setMessages((prev) => [...prev, { sender: 'bot', text: 'Sorry, I could not process that query. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50">
      {/* Floating Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="flex items-center justify-center gap-2 rounded-full bg-[#185FA5] px-4 py-3 text-white shadow-xl transition-colors hover:bg-[#2579cc]"        >
          <Bot className="h-5 w-5" />
          <span className="text-sm font-medium">Ask QuantAI</span>
        </button>
      )}

      {/* Drawer / Window */}
      {isOpen && (
          <div className="bg-slate-900 border border-slate-700 w-[calc(100vw-2rem)] sm:w-96 h-[480px] max-h-[calc(100vh-3rem)] rounded-2xl shadow-2xl flex flex-col overflow-hidden">        
          {/* Header */}
<div className="bg-slate-900 p-4 border-b border-slate-800 flex justify-between items-center">

  <div className="flex items-center gap-3">

    <div className="w-9 h-9 rounded-xl bg-blue-600/15 flex items-center justify-center">

      <Bot className="h-5 w-5 text-blue-400" />

    </div>

    <div>

      <h3 className="text-sm font-semibold text-white">
        QuantAI
      </h3>

      <p className="text-xs text-slate-400">
        Portfolio assistant
      </p>

    </div>

  </div>

  <button
    type="button"
    aria-label="Close QuantAI"
    onClick={() => setIsOpen(false)}
    className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition"
  >
    <X className="h-4 w-4" />
  </button>

</div>

          {/* Messages Container */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[85%] p-3 rounded-xl text-xs sm:text-sm ${
                  m.sender === 'user'
                    ? 'bg-blue-600 text-white ml-auto rounded-br-none'
                    : 'bg-slate-800 text-slate-200 border border-slate-700 mr-auto rounded-bl-none'
                }`}
              >
                {m.sender === 'bot' ? (
                  /* ✅ Render Markdown for Bot Messages */
                  <div className="prose prose-invert max-w-none text-xs sm:text-sm leading-relaxed [&>h3]:text-sm [&>h3]:font-bold [&>h3]:mt-2 [&>h3]:mb-1 [&>ul]:list-disc [&>ul]:pl-4 [&>ul]:space-y-1 [&>p]:mb-1.5">
                    <ReactMarkdown>{m.text}</ReactMarkdown>
                  </div>
                ) : (
                  /* Plain text for User Messages */
                  <span>{m.text}</span>
                )}
              </div>
            ))}
            {/* Suggested questions */}
{messages.length === 1 && !loading && (

  <div className="space-y-2 pt-3">

    <div className="text-xs text-slate-500 mb-2">
      Try asking
    </div>

    {SUGGESTED_PROMPTS.map(prompt => (

      <button
        key={prompt}
        type="button"
        onClick={() => {

          setInput(prompt);

          inputRef.current?.focus();

        }}
        className="w-full flex items-center justify-between gap-2 text-left rounded-xl border border-slate-700 bg-slate-800/30 px-3 py-3 text-xs text-slate-300 hover:bg-slate-800 hover:border-blue-500/40 transition"
      >

        <span>{prompt}</span>

        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />

      </button>

    ))}

  </div>

)}
            {loading && (

  <div className="flex items-center gap-2 px-1 py-2">

    <div className="flex gap-1">

      <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:-0.3s]" />

      <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:-0.15s]" />

      <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce" />

    </div>

    <span
      role="status"
      className="text-xs text-slate-400"
    >
      Generating response...
    </span>

  </div>

)}

            {/* Scroll Target */}
            <div ref={chatBottomRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSend}
            className="p-3 bg-slate-900 border-t border-slate-800 flex items-center gap-2"
          >

            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your portfolio..."
              aria-label="Message QuantAI"
              className="min-w-0 flex-1 bg-slate-800/50 border border-slate-700 rounded-xl px-3 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />

            <button
              type="submit"
              aria-label="Send message"
              disabled={loading || !input.trim()}
              className="rounded-xl bg-[#185FA5] p-3 text-white hover:bg-[#2579cc] disabled:cursor-not-allowed disabled:opacity-40 transition"
            >

              <SendHorizonal className="h-4 w-4" />

            </button>

          </form>
        </div>
      )}
    </div>
  );
};