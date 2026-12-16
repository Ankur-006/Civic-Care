import React, { useState } from 'react';
import { MessageSquare, X, Send, Bot } from 'lucide-react';
import { api } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export function AICivicChatbot() {
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Namaste! I am CivicCare AI Assistant. Share a tracking ID (e.g. CC-2026-DEMO01) or describe an issue to get started.',
    },
  ]);

  const sendMessage = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { sender: 'user', text }]);
    setInput('');
    setLoading(true);
    try {
      const res = await api.post('/ai/chatbot', { message: text, language });
      setMessages((prev) => [...prev, { sender: 'bot', text: res.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: 'Unable to reach assistant right now. Please try Track Complaint directly.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open CivicCare AI Assistant"
          className="flex items-center gap-2 bg-gradient-to-r from-civic-600 to-tealcare-600 text-white px-4 py-3 rounded-full shadow-xl hover:scale-105 transition-transform font-semibold text-sm"
        >
          <MessageSquare className="w-5 h-5" />
          <span className="hidden sm:inline">Civic AI Help</span>
        </button>
      ) : (
        <div className="w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="bg-gradient-to-r from-civic-600 to-tealcare-600 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Bot className="w-5 h-5" />
              <span>CivicCare AI Assistant ({language.toUpperCase()})</span>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="h-72 overflow-y-auto p-3 space-y-2.5 text-sm bg-slate-50 dark:bg-slate-950">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl max-w-[85%] whitespace-pre-line ${
                  m.sender === 'user'
                    ? 'ml-auto bg-civic-600 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && <div className="text-xs text-slate-400">Checking verified records...</div>}
          </div>

          <form onSubmit={sendMessage} className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask status or report guidance..."
              className="flex-1 text-sm px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              aria-label="Send message"
              className="bg-civic-600 hover:bg-civic-700 text-white p-2 rounded-lg"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

