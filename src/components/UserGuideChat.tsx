import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCheck,
  ChefHat,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  RotateCcw,
  Send,
  ShoppingBag,
} from 'lucide-react';
import type { Language, UserGuideButton, UserGuideConfig } from '../types';
import { RippleButton } from './RippleButton';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  time: string;
  matchedButtonId?: string;
}

interface UserGuideChatProps {
  guide: UserGuideConfig;
  language: Language;
  compactPreview?: boolean;
  onGoToMenu?: () => void;
  onGoToOrders?: () => void;
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function pickLabel(btn: UserGuideButton, language: Language): string {
  return language === 'my'
    ? btn.labelMy || btn.labelEn
    : btn.labelEn || btn.labelMy;
}

function pickAnswer(btn: UserGuideButton, language: Language): string {
  return language === 'my'
    ? btn.answerMy || btn.answerEn
    : btn.answerEn || btn.answerMy;
}

function findBestButtonMatch(
  query: string,
  buttons: UserGuideButton[]
): UserGuideButton | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;

  // 1. Exact or direct substring match against button labels
  for (const btn of buttons) {
    const en = (btn.labelEn || '').toLowerCase();
    const my = (btn.labelMy || '').toLowerCase();
    if ((en && (en === normalized || en.includes(normalized) || normalized.includes(en))) ||
        (my && (my === normalized || my.includes(normalized) || normalized.includes(my)))) {
      return btn;
    }
  }

  // 2. Token overlap across labels and answers
  const tokens = normalized
    .split(/[\s,?.!။၊/]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
  if (tokens.length === 0) return null;

  let bestBtn: UserGuideButton | null = null;
  let bestScore = 0;
  for (const btn of buttons) {
    const haystack = `${btn.labelEn} ${btn.labelMy} ${btn.answerEn} ${btn.answerMy}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) {
        const inLabel =
          (btn.labelEn || '').toLowerCase().includes(token) ||
          (btn.labelMy || '').toLowerCase().includes(token);
        score += inLabel ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestBtn = btn;
    }
  }

  return bestScore > 0 ? bestBtn : null;
}

export const UserGuideChat: React.FC<UserGuideChatProps> = ({
  guide,
  language,
  compactPreview = false,
  onGoToMenu,
  onGoToOrders,
}) => {
  const activeButtons = useMemo(
    () => (guide.buttons || []).filter((b) => b.active),
    [guide.buttons]
  );

  const botName =
    language === 'my'
      ? guide.botNameMy || guide.botNameEn
      : guide.botNameEn || guide.botNameMy;

  const welcomeText =
    language === 'my'
      ? guide.welcomeMessageMy || guide.welcomeMessageEn
      : guide.welcomeMessageEn || guide.welcomeMessageMy;

  const fallbackText =
    language === 'my'
      ? guide.fallbackMessageMy || guide.fallbackMessageEn
      : guide.fallbackMessageEn || guide.fallbackMessageMy;

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome-init',
      sender: 'bot',
      text: welcomeText,
      time: formatTimeNow(),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [typing, setTyping] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const replyTimerRef = useRef<number | null>(null);

  // Sync initial welcome message if chat hasn't had user interaction yet
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id.startsWith('welcome')) {
        return [
          {
            id: 'welcome-init',
            sender: 'bot',
            text: welcomeText,
            time: prev[0].time,
          },
        ];
      }
      return prev;
    });
  }, [welcomeText]);

  useEffect(() => {
    return () => {
      if (replyTimerRef.current) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, typing]);

  const appendReply = (userText: string, replyText: string, matchedButtonId?: string) => {
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
    }
    const now = formatTimeNow();
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'user',
        text: userText,
        time: now,
      },
    ]);
    setTyping(true);
    replyTimerRef.current = window.setTimeout(() => {
      setTyping(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'bot',
          text: replyText,
          time: formatTimeNow(),
          matchedButtonId,
        },
      ]);
    }, 180);
  };

  const handlePressButton = (btn: UserGuideButton) => {
    appendReply(pickLabel(btn, language), pickAnswer(btn, language), btn.id);
  };

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;
    setInputText('');

    const matched = findBestButtonMatch(text, activeButtons);
    if (matched) {
      appendReply(text, pickAnswer(matched, language), matched.id);
    } else {
      appendReply(text, fallbackText);
    }
  };

  const handleRestartChat = () => {
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
    }
    setTyping(false);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'bot',
        text: welcomeText,
        time: formatTimeNow(),
      },
    ]);
  };

  return (
    <div
      className={`rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0c1021]/95 shadow-lg flex flex-col ${
        compactPreview
          ? 'h-[500px]'
          : 'max-w-3xl mx-auto h-[calc(100vh-185px)] min-h-[540px]'
      }`}
    >
      {/* Telegram Bot Style Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#11172d] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-cyan-400 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-sm sm:text-base truncate flex items-center gap-1.5">
              <span className="truncate">{botName}</span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300 text-[10px] font-semibold shrink-0">
                BOT
              </span>
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                {language === 'my'
                  ? 'Auto-Reply · ချက်ချင်းပြန်ဖြေပေးနေသည်'
                  : 'Auto-Reply · Instant Help Guide'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!compactPreview && onGoToMenu && (
            <RippleButton
              variant="secondary"
              onClick={onGoToMenu}
              className="hidden sm:inline-flex px-2.5 py-1.5 text-xs"
            >
              <ChefHat className="w-3.5 h-3.5 text-cyan-500" />
              <span>{language === 'my' ? 'Menu ကြည့်ရန်' : 'Menu'}</span>
            </RippleButton>
          )}
          <RippleButton
            variant="ghost"
            onClick={handleRestartChat}
            className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700"
            title={language === 'my' ? 'စကားဝိုင်းအသစ်ပြန်စမည်' : 'Restart chat'}
          >
            <RotateCcw className="w-3.5 h-3.5 text-sky-500" />
            <span>{language === 'my' ? 'ပြန်စမည်' : 'Restart'}</span>
          </RippleButton>
        </div>
      </div>

      {/* Chat Message Feed */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-100/70 dark:bg-[#080c1a]"
      >
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';
          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                  isUser
                    ? 'bg-sky-600 text-white rounded-br-sm'
                    : 'bg-white dark:bg-[#131b33] text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/70 rounded-bl-sm'
                }`}
              >
                {!isUser && (
                  <div className="text-[10px] font-bold text-sky-600 dark:text-sky-400 mb-1 flex items-center gap-1">
                    <Bot className="w-3 h-3" />
                    <span>{botName}</span>
                  </div>
                )}
                <div className="text-xs sm:text-sm whitespace-pre-line leading-relaxed">
                  {msg.text}
                </div>
                <div
                  className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                    isUser ? 'text-sky-100/80' : 'text-slate-400'
                  }`}
                >
                  <span>{msg.time}</span>
                  {isUser && <CheckCheck className="w-3 h-3" />}
                </div>
              </div>
            </div>
          );
        })}

        {typing && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-white dark:bg-[#131b33] border border-slate-200/80 dark:border-slate-700/70 text-xs text-sky-500 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce [animation-delay:120ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce [animation-delay:240ms]" />
            </div>
          </div>
        )}
      </div>

      {/* Quick Action Bar for Storefront */}
      {!compactPreview && (onGoToMenu || onGoToOrders) && (
        <div className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-[#0e1428] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span className="flex items-center gap-1 truncate">
            <HelpCircle className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span className="truncate">
              {language === 'my'
                ? 'အောက်ပါခလုတ်များကို နှိပ်၍ Auto-Reply ရယူပါ'
                : 'Tap a quick button below for instant auto-reply'}
            </span>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onGoToOrders && (
              <button
                type="button"
                onClick={onGoToOrders}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-500 cursor-pointer"
              >
                <ShoppingBag className="w-3 h-3 text-cyan-500" />
                <span>{language === 'my' ? 'အော်ဒါများ' : 'My Orders'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Message Input Bar + Telegram Reply Keyboard Toggle */}
      <form
        onSubmit={handleSubmitText}
        className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f152a] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            language === 'my'
              ? 'မေးခွန်းရိုက်ထည့်ပါ (သို့) အောက်ပါခလုတ်ကို နှိပ်ပါ...'
              : 'Type a question or tap a button below...'
          }
          className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-sky-500"
        />
        <button
          type="button"
          onClick={() => setKeyboardOpen((v) => !v)}
          title={keyboardOpen ? 'Hide reply buttons' : 'Show reply buttons'}
          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-sky-500 cursor-pointer"
        >
          {keyboardOpen ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronUp className="w-4 h-4" />
          )}
        </button>
        <RippleButton
          type="submit"
          variant="primary"
          disabled={!inputText.trim()}
          className="px-3 py-2 text-xs"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{language === 'my' ? 'ပို့မည်' : 'Send'}</span>
        </RippleButton>
      </form>

      {/* Telegram-Style Bottom Reply Keyboard (Admin-Configured Questions) */}
      {keyboardOpen && (
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-100/95 dark:bg-[#0a0f20] max-h-52 overflow-y-auto shrink-0">
          {activeButtons.length === 0 ? (
            <div className="text-center text-xs text-slate-500 py-3">
              {language === 'my'
                ? 'Admin မှ မေးခွန်းခလုတ်များ မထည့်သွင်းရသေးပါ။'
                : 'No quick question buttons configured yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeButtons.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handlePressButton(btn)}
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#161f3b] hover:bg-sky-50 dark:hover:bg-sky-950/50 border border-slate-200 dark:border-slate-700/80 hover:border-sky-500/70 text-xs font-semibold text-slate-800 dark:text-slate-100 text-left shadow-xs transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2"
                >
                  <span className="truncate">{pickLabel(btn, language)}</span>
                  <Send className="w-3 h-3 text-sky-500 shrink-0 opacity-75" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
