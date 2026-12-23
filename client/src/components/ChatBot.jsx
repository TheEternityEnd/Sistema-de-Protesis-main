import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, Bot, User, Loader2, Sparkles } from 'lucide-react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

const ChatBot = () => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const chatRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (chatRef.current && !chatRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const toggleChat = () => {
    setIsOpen(!isOpen);
    if (!isOpen && messages.length === 0) {
      setMessages([{ role: 'ai', text: t('chat.empty') }]);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userMsg = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsLoading(true);

    try {
      const res = await axios.post(`http://${window.location.hostname}:5000/api/chat`, { message: userMsg });
      setMessages(prev => [...prev, {
        role: 'ai',
        text: res.data.success ? res.data.reply : t('chat.error'),
      }]);
    } catch {
      setMessages(prev => [...prev, { role: 'ai', text: t('chat.error') }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div ref={chatRef}>
      {/* ── Botón flotante ────────────────────────────────────────────── */}
      <button
        onClick={toggleChat}
        className={`fixed bottom-6 right-6 z-50 h-[3.75rem] rounded-full shadow-2xl transition-all duration-500
                    flex items-center justify-center group overflow-hidden ${
          isOpen
            ? 'w-[3.75rem] bg-slate-100 text-slate-500 rotate-90 scale-90'
            : 'w-[3.75rem] hover:w-44 text-white'
        }`}
        style={isOpen ? {} : {
          backgroundImage: 'linear-gradient(135deg, var(--c-primary) 0%, var(--c-accent) 100%)',
          boxShadow: '0 8px 24px rgba(43,122,140,0.40)',
        }}
      >
        <div className="flex items-center justify-center w-full h-full px-4">
          {isOpen ? (
            <X size={28} className="group-hover:text-red-500 transition-colors flex-shrink-0" />
          ) : (
            <div className="flex items-center gap-2">
              <MessageSquare size={26} className="flex-shrink-0 animate-pulse" />
              <span className="opacity-0 max-w-0 -translate-x-4 group-hover:opacity-100 group-hover:max-w-[150px]
                               group-hover:translate-x-0 transition-all duration-500 ease-out whitespace-nowrap
                               font-bold text-sm">
                {t('chat.floating_label')}
              </span>
            </div>
          )}
        </div>
      </button>

      {/* ── Ventana de chat ───────────────────────────────────────────── */}
      <div
        className={`fixed bottom-24 right-6 z-50 w-96 max-w-[calc(100vw-3rem)] h-[32rem]
                    max-h-[calc(100vh-8rem)] bg-white/95 backdrop-blur-xl rounded-[2rem]
                    shadow-2xl flex flex-col overflow-hidden transition-all duration-500
                    origin-bottom-right ${
          isOpen ? 'scale-100 opacity-100 translate-y-0' : 'scale-50 opacity-0 translate-y-20 pointer-events-none'
        }`}
        style={{ border: '1px solid var(--c-border)' }}
      >
        {/* Header */}
        <div
          className="p-5 flex items-center gap-4 relative overflow-hidden shrink-0"
          style={{
            backgroundImage: 'linear-gradient(135deg, var(--c-primary) 0%, var(--c-primary-lt) 60%, var(--c-accent) 100%)',
          }}
        >
          {/* Halo decorativo */}
          <div className="absolute top-0 right-0 w-36 h-36 bg-white/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

          <div className="w-11 h-11 bg-white/20 backdrop-blur-md rounded-xl flex items-center justify-center
                          border border-white/25 shadow-inner">
            <Bot size={22} className="text-white drop-shadow-md" />
          </div>

          <div>
            <h3 className="font-bold text-white text-lg tracking-tight flex items-center gap-2">
              {t('chat.title')}
              <Sparkles size={14} className="text-white/70" />
            </h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse
                               shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
              <span className="text-white/75 text-[11px] font-semibold uppercase tracking-wider">{t('chat.online')}</span>
            </div>
          </div>
        </div>

        {/* Mensajes */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 scroll-smooth"
             style={{ backgroundColor: 'var(--c-bg)' }}>
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex gap-2.5 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
              {/* Avatar */}
              <div
                className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center shadow-sm"
                style={msg.role === 'user'
                  ? { backgroundColor: 'var(--c-primary)', color: '#fff' }
                  : { backgroundColor: '#E8F4F8', color: 'var(--c-primary)' }
                }
              >
                {msg.role === 'user' ? <User size={15} /> : <Bot size={15} />}
              </div>

              {/* Burbuja */}
              <div
                className="max-w-[76%] px-4 py-3 rounded-2xl text-sm font-medium leading-relaxed shadow-sm"
                style={msg.role === 'user'
                  ? {
                      backgroundImage: 'linear-gradient(135deg, var(--c-primary) 0%, var(--c-accent) 100%)',
                      color: '#fff',
                      borderRadius: '1rem 0.25rem 1rem 1rem',
                    }
                  : {
                      backgroundColor: '#fff',
                      color: 'var(--c-text)',
                      border: '1px solid var(--c-border)',
                      borderRadius: '0.25rem 1rem 1rem 1rem',
                      whiteSpace: 'pre-wrap',
                    }
                }
              >
                {msg.text}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-2.5">
              <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center shadow-sm"
                   style={{ backgroundColor: '#E8F4F8', color: 'var(--c-primary)' }}>
                <Bot size={15} />
              </div>
              <div className="bg-white border px-4 py-3 rounded-2xl text-sm font-medium flex items-center gap-2"
                   style={{ borderColor: 'var(--c-border)', color: 'var(--c-text-md)',
                            borderRadius: '0.25rem 1rem 1rem 1rem' }}>
                <Loader2 size={15} className="animate-spin" style={{ color: 'var(--c-accent)' }} />
                {t('chat.thinking')}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="p-4 bg-white shrink-0"
             style={{ borderTop: '1px solid var(--c-border)' }}>
          <form onSubmit={handleSend} className="relative flex items-center">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={t('chat.placeholder')}
              className="w-full rounded-xl py-3 pl-4 pr-12 text-sm font-medium
                         focus:outline-none transition-all"
              style={{
                backgroundColor: 'var(--c-bg)',
                border: '1px solid var(--c-border)',
                color: 'var(--c-text)',
              }}
              onFocus={e => { e.target.style.borderColor = 'var(--c-primary-lt)'; e.target.style.boxShadow = '0 0 0 3px rgba(61,143,160,0.12)'; }}
              onBlur={e  => { e.target.style.borderColor = 'var(--c-border)';     e.target.style.boxShadow = 'none'; }}
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="absolute right-2 w-9 h-9 text-white rounded-lg flex items-center
                         justify-center transition-all disabled:opacity-40 hover:scale-105"
              style={{ backgroundImage: 'linear-gradient(135deg, var(--c-primary) 0%, var(--c-accent) 100%)' }}
            >
              <Send size={16} className="ml-0.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ChatBot;
