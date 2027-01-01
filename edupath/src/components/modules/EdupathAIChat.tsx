import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Pencil,
  Send,
  RotateCcw,
  Copy,
  Check,
  Paperclip,
  X,
  MessageSquare,
  AlertCircle,
  Loader2,
  Square,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Headphones,
  AudioLines,
} from 'lucide-react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { ApiError, streamEdupathAIMessage } from '../../lib/api';
import { buildLearnerContext } from '../../lib/ai-context';
import {
  Speaker,
  canListen,
  canSpeak,
  createRecognition,
  describeRecognitionError,
  speechLang,
  type SpeechRecognitionLike,
} from '../../lib/speech';
import { loadVoicePrefs, saveVoicePrefs, type VoicePrefs } from '../../lib/voice-prefs';
import {
  createConversation,
  deleteConversation,
  loadMessages,
  overwriteMessages,
  renameConversation,
  saveChatMessage,
  formatDateTime,
} from '../../lib/db';
import type { AIConversation, AIMessage, LearnerWorkspaceData } from '../../types/edupath';

type TutorMode = 'balanced' | 'socratic' | 'interview' | 'debug';

const MODES: Array<{ id: TutorMode; label: string; hint: string }> = [
  { id: 'balanced', label: 'Balanced', hint: 'Direct answer, then the reasoning' },
  { id: 'socratic', label: 'Socratic', hint: 'Guides you with questions' },
  { id: 'interview', label: 'Interview', hint: 'Mock technical interview' },
  { id: 'debug', label: 'Debug', hint: 'Pairs with you on a bug' },
];

const QUICK_ACTIONS = [
  { label: 'Explain a Concept', prompt: 'Explain how HTTP/HTTPS and TLS handshakes work in simple terms, with a concise technical summary.' },
  { label: 'Analyze My Skills', prompt: 'Review my current skills, assessments, and target role. Point out my biggest gaps and what I should verify next.' },
  { label: 'Create Study Plan', prompt: 'Create a balanced 7-day study plan tailored to my weekly hours and current learning objectives.' },
  { label: 'Review My Roadmap', prompt: 'Review my active learning roadmap and highlight the highest-leverage next steps and prerequisites.' },
  { label: 'Generate Practice Questions', prompt: 'Give me 5 progressive practice questions aligned to my current learning goals, and wait for my answers before revealing solutions.' },
  { label: 'Review My Project', prompt: 'Help me critique and improve one of my current projects—ask me which aspect I want reviewed first.' },
  { label: 'Prepare for Interview', prompt: 'Run a short mock technical interview question tailored to my target role or interests.' },
  { label: 'Explore Career Paths', prompt: 'Based on my interests and current background, help me compare 3 realistic technical career paths without pressuring me to commit yet.' },
];

const TEXT_FILE = /\.(txt|md|markdown|csv|json|ya?ml|log|html?|css|jsx?|tsx?|py|java|c|cpp|cs|go|rs|rb|php|sql|sh)$/i;

interface EdupathAIChatProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onRefreshWorkspace: () => Promise<void>;
}

export function EdupathAIChat({
  uid,
  workspace,
  initialPrompt,
  onClearInitialPrompt,
  onRefreshWorkspace,
}: EdupathAIChatProps) {
  const [conversations, setConversations] = useState<AIConversation[]>(workspace.conversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(workspace.conversations[0]?.id ?? null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<TutorMode>('balanced');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [lastRequest, setLastRequest] = useState<{ content: string; attachment?: { name: string; text: string } } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [atBottom, setAtBottom] = useState(true);

  // Voice: spoken replies, dictation and hands-free conversation.
  const [voicePrefs, setVoicePrefs] = useState<VoicePrefs>(() => loadVoicePrefs());
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [interim, setInterim] = useState('');
  const [voiceNotice, setVoiceNotice] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speakerRef = useRef<Speaker | null>(null);
  const inputPrefixRef = useRef('');
  const handsFreeRef = useRef(voicePrefs.handsFree);
  const autoSpeakRef = useRef(voicePrefs.autoSpeak);
  const autoSendRef = useRef<((text: string) => void) | null>(null);
  const startListeningRef = useRef<(() => void) | null>(null);
  const speakingRef = useRef(false);
  const streamBuffer = useRef('');
  const flushTimer = useRef<number | null>(null);

  const includeContext = workspace.settings?.includeProfileInAI !== false;
  const userContext = useMemo(
    () => buildLearnerContext(workspace, { includeProfile: includeContext }),
    [workspace, includeContext],
  );

  useEffect(() => {
    setConversations(workspace.conversations);
  }, [workspace.conversations]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    let mounted = true;
    loadMessages(uid, activeConvId)
      .then((list) => {
        if (mounted) setMessages(list);
      })
      .catch(() => {
        if (mounted) setError({ message: 'Could not load messages for this conversation.', retryable: false });
      });
    return () => {
      mounted = false;
    };
  }, [uid, activeConvId]);

  // Only auto-scroll when the learner is already at the bottom of the transcript.
  useEffect(() => {
    if (atBottom) bottomRef.current?.scrollIntoView({ behavior: isLoading ? 'auto' : 'smooth' });
  }, [messages, streamingText, isLoading, atBottom]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
    };
  }, []);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      textareaRef.current?.focus();
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  // Auto-grow the composer with its content (rows={1} used to clip longer prompts).
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 144)}px`;
  }, [input]);

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) => c.title.toLowerCase().includes(q) || (c.lastMessagePreview ?? '').toLowerCase().includes(q),
    );
  }, [conversations, searchTerm]);

  const pushDelta = useCallback((text: string) => {
    streamBuffer.current += text;
    if (flushTimer.current !== null) return;
    // Batch re-renders: re-parsing markdown on every token is what makes chat UIs feel slow.
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = null;
      setStreamingText(streamBuffer.current);
    }, 40);
  }, []);

  const flushNow = useCallback(() => {
    if (flushTimer.current !== null) {
      window.clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    setStreamingText(streamBuffer.current);
  }, []);

  const handleNewConversation = async () => {
    setError(null);
    const id = await createConversation(uid, 'New conversation');
    setConversations((prev) => [
      { id, ownerId: uid, title: 'New conversation', lastMessagePreview: '', messageCount: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      ...prev,
    ]);
    setActiveConvId(id);
    setMessages([]);
    setStreamingText('');
    streamBuffer.current = '';
    textareaRef.current?.focus();
    void onRefreshWorkspace();
  };

  const handleRenameSubmit = async (convId: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    await renameConversation(uid, convId, trimmed);
    setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, title: trimmed } : c)));
    setEditingId(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    await deleteConversation(uid, convId);
    const nextList = conversations.filter((c) => c.id !== convId);
    setConversations(nextList);
    if (activeConvId === convId) {
      setActiveConvId(nextList[0]?.id ?? null);
      setMessages([]);
      setStreamingText('');
    }
    await onRefreshWorkspace();
  };

  const handleFileAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError({ message: 'Chat attachments must be 2 MB or smaller.', retryable: false });
      return;
    }
    // PDFs and images cannot be read as text: send learners to document analysis instead
    // of silently attaching kilobytes of binary noise.
    if (!TEXT_FILE.test(file.name) && !file.type.startsWith('text/')) {
      setError({
        message: 'Only text and code files can be attached to a chat. Use Learning Roadmap → Document Intelligence for PDFs and resumes.',
        retryable: false,
      });
      return;
    }
    try {
      const text = await file.text();
      setAttachment({ name: file.name, text: text.slice(0, 9500) });
      setError(null);
    } catch {
      setError({ message: 'Could not read that file.', retryable: false });
    }
  };

  const lang = useMemo(
    () => speechLang(workspace.profile?.preferredLanguage),
    [workspace.profile?.preferredLanguage],
  );

  /** Reads an answer aloud, chunk by chunk, and optionally reopens the mic. */
  const speakAnswer = useCallback(
    (text: string, messageId?: string) => {
      if (!canSpeak()) {
        setVoiceNotice('This browser cannot read answers aloud.');
        return;
      }
      const speaker = speakerRef.current ?? new Speaker(lang);
      speakerRef.current = speaker;
      speakingRef.current = true;
      setIsSpeaking(true);
      setSpeakingId(messageId ?? null);
      speaker.speak(text, {
        lang,
        rate: voicePrefs.rate,
        onEnd: () => {
          speakingRef.current = false;
          setIsSpeaking(false);
          setSpeakingId(null);
          // Hands-free loop: answer finished -> listen for the next question.
          if (handsFreeRef.current) startListeningRef.current?.();
        },
        onError: (message) => {
          speakingRef.current = false;
          setIsSpeaking(false);
          setSpeakingId(null);
          setVoiceNotice(message);
        },
      });
    },
    [lang, voicePrefs.rate],
  );

  const stopSpeaking = useCallback(() => {
    speakerRef.current?.cancel();
    speakingRef.current = false;
    setIsSpeaking(false);
    setSpeakingId(null);
  }, []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
    setInterim('');
  }, []);

  const startListening = useCallback(() => {
    if (!canListen()) {
      setVoiceNotice('Voice input is not available in this browser. Chrome, Edge and Safari support it — you can always type instead.');
      return;
    }
    const recognition = recognitionRef.current;
    if (!recognition) return;
    stopSpeaking();
    setVoiceNotice('');
    inputPrefixRef.current = input.trim() ? `${input.trim()} ` : '';
    setInterim('');
    try {
      recognition.lang = lang;
      recognition.start();
    } catch {
      // start() throws when a session is already running; nothing to do.
    }
  }, [input, lang, stopSpeaking]);

  const toggleListening = useCallback(() => {
    if (isListening) stopListening();
    else startListening();
  }, [isListening, startListening, stopListening]);

  const updateVoicePrefs = useCallback(
    (next: Partial<VoicePrefs>) => {
      const merged = saveVoicePrefs(next);
      setVoicePrefs(merged);
      handsFreeRef.current = merged.handsFree;
      autoSpeakRef.current = merged.autoSpeak;
      if (!merged.autoSpeak) stopSpeaking();
      if (merged.handsFree && !isListening) startListening();
      if (!merged.handsFree) stopListening();
    },
    [isListening, startListening, stopListening, stopSpeaking],
  );

  /** Runs one assistant turn and streams the answer into the transcript. */
  const runAssistant = useCallback(
    async (convId: string, history: AIMessage[], content: string, usedAttachment?: { name: string; text: string } | null) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      streamBuffer.current = '';
      setStreamingText('');
      setIsLoading(true);
      setError(null);
      setLastRequest({ content, attachment: usedAttachment ?? undefined });

      const historyPayload = history
        .slice(-20)
        .map((m) => ({ role: m.role, content: m.content }));

      try {
        const result = await streamEdupathAIMessage(
          {
            message: content,
            history: historyPayload,
            userContext: userContext || undefined,
            attachmentText: usedAttachment?.text,
            attachmentName: usedAttachment?.name,
            mode,
          },
          { onDelta: pushDelta, signal: controller.signal },
        );

        flushNow();
        const reply = result.reply.trim();
        const assistantMsg: AIMessage = {
          id: `tmp_a_${Date.now()}`,
          ownerId: uid,
          role: 'assistant',
          content: reply,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        await saveChatMessage(uid, convId, 'assistant', reply, history.length + 2);
        if (autoSpeakRef.current) speakAnswer(reply, assistantMsg.id);
        await onRefreshWorkspace();
      } catch (err) {
        flushNow();
        const partial = streamBuffer.current.trim();
        const aborted = controller.signal.aborted;

        if (aborted && partial) {
          // Keep whatever arrived before the learner pressed Stop.
          const kept: AIMessage = {
            id: `tmp_a_${Date.now()}`,
            ownerId: uid,
            role: 'assistant',
            content: partial,
            createdAt: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, kept]);
          await saveChatMessage(uid, convId, 'assistant', partial, history.length + 2);
        } else if (aborted) {
          setError({ message: 'Generation stopped.', retryable: true });
        } else {
          const apiError = err instanceof ApiError ? err : new ApiError('Unable to reach EDUPATH AI. Please try again.', 0);
          setError({ message: apiError.message, retryable: apiError.retryable });
        }
      } finally {
        setIsLoading(false);
        setStreamingText('');
        streamBuffer.current = '';
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [flushNow, mode, onRefreshWorkspace, pushDelta, speakAnswer, uid, userContext],
  );

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || isLoading) return;

    setInput('');
    setError(null);
    stopSpeaking();

    let convId = activeConvId;
    if (!convId) {
      const autoTitle = content.slice(0, 48) + (content.length > 48 ? '…' : '');
      convId = await createConversation(uid, autoTitle);
      setActiveConvId(convId);
    }

    const usedAttachment = attachment;
    setAttachment(null);

    const isFirst = messages.length === 0;
    const newTitle = isFirst ? content.slice(0, 48) + (content.length > 48 ? '…' : '') : undefined;
    const history = messages;

    const tempUserMsg: AIMessage = {
      id: `tmp_u_${Date.now()}`,
      ownerId: uid,
      role: 'user',
      content,
      attachmentName: usedAttachment?.name,
      createdAt: new Date().toISOString(),
    };
    setMessages([...history, tempUserMsg]);
    await saveChatMessage(uid, convId, 'user', content, history.length + 1, usedAttachment?.name, newTitle);

    await runAssistant(convId, history, content, usedAttachment);
  };

  /** Re-answers the last user message: the previous answer is replaced, not duplicated. */
  const handleRegenerate = async () => {
    if (isLoading) return;
    const lastUserIndex = messages.map((m) => m.role).lastIndexOf('user');
    if (lastUserIndex < 0 || !activeConvId) return;

    const lastUser = messages[lastUserIndex];
    const trimmed = messages.slice(0, lastUserIndex + 1);
    setMessages(trimmed);
    await overwriteMessages(uid, activeConvId, trimmed);
    await runAssistant(activeConvId, trimmed.slice(0, -1), lastUser.content, null);
  };

  const handleRetry = async () => {
    if (!lastRequest || isLoading) return;
    let convId = activeConvId;
    if (!convId) {
      convId = await createConversation(uid, lastRequest.content.slice(0, 48));
      setActiveConvId(convId);
    }
    const history = messages.slice(0, messages.length - (messages[messages.length - 1]?.role === 'user' ? 1 : 0));
    await runAssistant(convId, history, lastRequest.content, lastRequest.attachment);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard is unavailable (insecure context or denied permission).
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter breaks the line, and IME composition is never interrupted.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage();
    }
    if (e.key === 'Escape' && isLoading) {
      e.preventDefault();
      handleStop();
    }
  };

  const handleScroll = () => {
    const node = scrollRef.current;
    if (!node) return;
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
    setAtBottom(distance < 80);
  };

  /* --------------------------- Voice plumbing --------------------------- */

  useEffect(() => {
    handsFreeRef.current = voicePrefs.handsFree;
    autoSpeakRef.current = voicePrefs.autoSpeak;
  }, [voicePrefs]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Latest sendMessage, so recognition callbacks never capture a stale closure.
  useEffect(() => {
    autoSendRef.current = (text: string) => {
      void sendMessage(text);
    };
  });

  // One recognition instance for the life of the view (the API forbids reuse after end).
  useEffect(() => {
    const recognition = createRecognition(lang);
    if (!recognition) return;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      setVoiceNotice('');
    };

    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript ?? '';
        if (result.isFinal) finalText += transcript;
        else interimText += transcript;
      }
      if (interimText) setInterim(interimText);
      if (!finalText.trim()) return;
      setInterim('');
      const combined = `${inputPrefixRef.current}${finalText.trim()}`.trim();
      if (handsFreeRef.current) {
        // "Auto communicate": speak your question and it is sent immediately.
        inputPrefixRef.current = '';
        setInput('');
        autoSendRef.current?.(combined);
        return;
      }
      inputPrefixRef.current = `${combined} `;
      setInput(combined);
    };

    recognition.onerror = (event) => {
      const message = describeRecognitionError(event.error);
      if (message) setVoiceNotice(message);
      setIsListening(false);
      setInterim('');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterim('');
      inputPrefixRef.current = '';
    };

    return () => {
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        // Already stopped.
      }
      recognitionRef.current = null;
    };
  }, [lang]);

  // Leaving the view must not leave a robot talking in the background.
  useEffect(() => {
    return () => {
      speakerRef.current?.cancel();
      try {
        recognitionRef.current?.abort();
      } catch {
        // Already stopped.
      }
    };
  }, []);

  return (
    <div className="h-[calc(100vh-8.5rem)] min-h-[540px] flex rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Conversation Sidebar */}
      <aside className="hidden md:flex w-72 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1526]">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <button
            type="button"
            onClick={handleNewConversation}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New conversation
          </button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search conversations"
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredConversations.length === 0 ? (
            <p className="px-3 py-6 text-xs text-slate-400 text-center">No saved conversations yet.</p>
          ) : (
            filteredConversations.map((conv) => {
              const isActive = conv.id === activeConvId;
              return (
                <div
                  key={conv.id}
                  className={`group rounded-lg px-2.5 py-2 transition-colors ${
                    isActive ? 'bg-indigo-50 dark:bg-indigo-950/60' : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {editingId === conv.id ? (
                    <input
                      autoFocus
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={() => handleRenameSubmit(conv.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSubmit(conv.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-full px-2 py-1 text-xs rounded border border-indigo-400 bg-white dark:bg-slate-950 focus:outline-none"
                    />
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveConvId(conv.id)}
                        className="flex-1 text-left min-w-0"
                      >
                        <p className={`text-xs font-medium truncate ${isActive ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-800 dark:text-slate-200'}`}>
                          {conv.title}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {formatDateTime(conv.updatedAt) || 'Just now'}
                        </p>
                      </button>
                      <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(conv.id);
                            setEditingTitle(conv.title);
                          }}
                          aria-label="Rename conversation"
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteConversation(conv.id)}
                          aria-label="Delete conversation"
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Pane */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              EDUPATH AI
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Your Personal AI Learning Companion
              {includeContext ? ' · Profile context enabled' : ' · Profile context paused'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <div role="group" aria-label="Tutor mode" className="hidden sm:flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              {MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  aria-pressed={mode === item.id}
                  title={item.hint}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    mode === item.id
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateVoicePrefs({ autoSpeak: !voicePrefs.autoSpeak })}
                aria-pressed={voicePrefs.autoSpeak}
                title={voicePrefs.autoSpeak ? 'Stop reading answers aloud' : 'Read every answer aloud'}
                className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors ${
                  voicePrefs.autoSpeak
                    ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {voicePrefs.autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span className="sr-only">Speak answers aloud</span>
              </button>
              <button
                type="button"
                onClick={() => updateVoicePrefs({ handsFree: !voicePrefs.handsFree })}
                aria-pressed={voicePrefs.handsFree}
                title="Hands-free mode: listen, answer aloud, then listen again"
                className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                  voicePrefs.handsFree
                    ? 'border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                Hands-free
              </button>
            </div>
            <button
              type="button"
              onClick={handleNewConversation}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 sm:px-6 py-6" aria-live="polite" aria-relevant="additions text">
          {messages.length === 0 && !isLoading ? (
            <div className="max-w-2xl mx-auto py-8">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                How can I support your learning today?
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Ask about programming, cybersecurity concepts, networking, cloud fundamentals, study plans, resume feedback, or interview prep.
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Prefer talking? Tap the microphone — EDUPATH AI can listen to your question and read the answer back.
              </p>
              {userContext && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-teal-700 dark:text-teal-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  Answers are tailored to your profile, roadmap and recent practice.
                </p>
              )}

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {QUICK_ACTIONS.map((qa) => (
                  <button
                    key={qa.label}
                    type="button"
                    onClick={() => void sendMessage(qa.prompt)}
                    className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{qa.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">{qa.prompt}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg, index) => (
                <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1.5">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      {msg.role === 'user' ? 'You' : 'EDUPATH AI'}
                    </span>
                    {msg.attachmentName && <span>· {msg.attachmentName}</span>}
                    {msg.createdAt ? <span>· {formatDateTime(msg.createdAt)}</span> : null}
                  </div>
                  {msg.role === 'user' ? (
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-600 text-white px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="w-full rounded-2xl rounded-tl-sm bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 px-5 py-4">
                      <MarkdownRenderer content={msg.content} />
                      <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center gap-4 text-xs text-slate-500">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                        >
                          {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        {canSpeak() && (
                          <button
                            type="button"
                            onClick={() =>
                              speakingId === msg.id ? stopSpeaking() : speakAnswer(msg.content, msg.id)
                            }
                            className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                          >
                            {speakingId === msg.id ? (
                              <AudioLines className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>{speakingId === msg.id ? 'Stop' : 'Listen'}</span>
                          </button>
                        )}
                        {index === messages.length - 1 && !isLoading && (
                          <button
                            type="button"
                            onClick={handleRegenerate}
                            className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex flex-col items-start">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1.5">
                    <span className="font-medium text-slate-500 dark:text-slate-400">EDUPATH AI</span>
                    <span>· thinking…</span>
                  </div>
                  <div className="w-full rounded-2xl rounded-tl-sm bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 px-5 py-4">
                    {streamingText ? (
                      <>
                        <MarkdownRenderer content={streamingText} />
                        <span className="inline-block w-1.5 h-4 align-text-bottom bg-indigo-500 animate-pulse" aria-hidden="true" />
                      </>
                    ) : (
                      <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                        <span>Generating response…</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input Composer */}
        <div className="border-t border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900 shrink-0">
          <div className="max-w-3xl mx-auto space-y-2">
            {error && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="flex-1">{error.message}</span>
                {error.retryable && lastRequest && (
                  <button
                    type="button"
                    onClick={() => void handleRetry()}
                    className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Retry
                  </button>
                )}
                <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {voiceNotice && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="flex-1">{voiceNotice}</span>
                <button type="button" onClick={() => setVoiceNotice('')} aria-label="Dismiss voice message">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isSpeaking && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-900/60 text-xs text-indigo-800 dark:text-indigo-200">
                <AudioLines className="w-3.5 h-3.5 animate-pulse" />
                <span>Reading the answer aloud…</span>
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
                >
                  <Square className="w-3 h-3" />
                  Stop
                </button>
              </div>
            )}

            {attachment && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300">
                <Paperclip className="w-3.5 h-3.5" />
                <span className="max-w-[200px] truncate">{attachment.name}</span>
                <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.markdown,.csv,.json,.yml,.yaml,.log,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.sql,.sh"
                onChange={handleFileAttach}
                className="hidden"
              />
              <button
                type="button"
                onClick={toggleListening}
                aria-pressed={isListening}
                aria-label={isListening ? 'Stop listening' : 'Speak to EDUPATH AI'}
                title={
                  canListen()
                    ? isListening
                      ? 'Stop listening'
                      : 'Speak instead of typing'
                    : 'Voice input is not supported in this browser — type instead'
                }
                className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center border transition-colors ${
                  isListening
                    ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Attach text or code file"
                className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening
                    ? interim
                      ? `Listening: ${interim}`
                      : 'Listening… speak your question'
                    : 'Ask EDUPATH AI anything about your learning… (Shift+Enter for a new line)'
                }
                aria-label="Message EDUPATH AI"
                className="flex-1 min-h-[44px] max-h-36 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
              />

              {isLoading ? (
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="Stop generating"
                  className="h-11 w-11 shrink-0 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center transition-colors"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendMessage()}
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="h-11 w-11 shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center disabled:opacity-40 transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
