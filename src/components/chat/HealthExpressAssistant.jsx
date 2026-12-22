import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  MessageSquare, X, Send, Sparkles, Phone, Upload, ArrowRight, 
  RotateCcw, ShieldCheck, CheckCircle2, ChevronDown, Activity, ChevronRight, User, PhoneCall,
  FileText, ThumbsUp, ThumbsDown, Clock, Building2, Mic, Square, Volume2, VolumeX, Loader2
} from 'lucide-react';
import { askGeminiAssistant } from '../../services/geminiService';
import { transcribeAudioBlob, synthesizeSpeech, playBase64AudioQueue } from '../../services/voiceService';
import { openWhatsApp, DEFAULT_MESSAGES } from '../../utils/whatsapp';
import { useAuth } from '../../context/AuthContext';
import { HEX_SPECIFICATION } from '../../data/chatbotKnowledge';
import ChatMarkdown from './ChatMarkdown';

export default function HealthExpressAssistant({ onOpenUploadModal }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputQuery, setInputQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('Finding the relevant information...');
  const [feedbackMap, setFeedbackMap] = useState(() => {
    try {
      const saved = localStorage.getItem('hex_chat_feedback');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // User Lead Capture (Rule 19)
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [isLeadCaptured, setIsLeadCaptured] = useState(false);
  const [showLeadPrompt, setShowLeadPrompt] = useState(false);

  // Voice (Sarvam STT + TTS)
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState(null);
  const [autoSpeakVoiceReplies, setAutoSpeakVoiceReplies] = useState(true);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [ttsLoadingId, setTtsLoadingId] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const messagesEndRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const audioPlayerRef = useRef(null);
  const inputRef = useRef(null);
  const pendingVoiceMetaRef = useRef(null);

  const stopAudioPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.stop();
      audioPlayerRef.current = null;
    }
    setSpeakingMsgId(null);
    setTtsLoadingId(null);
  };

  const stopActiveRecording = () => {
    if (recordingTimerRef.current) {
      clearTimeout(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      stopAudioPlayback();
      stopActiveRecording();
    };
  }, []);

  // Custom Event Listener for Global Open Triggers
  useEffect(() => {
    const handleCustomOpen = (event) => {
      setIsOpen(true);
      if (event.detail?.initialQuery) {
        setTimeout(() => {
          handleSendMessage(event.detail.initialQuery);
        }, 300);
      }
    };

    window.addEventListener('open-health-express-assistant', handleCustomOpen);
    return () => window.removeEventListener('open-health-express-assistant', handleCustomOpen);
  }, []);

  // Check auth or local lead state
  useEffect(() => {
    if (user?.name && user?.phone) {
      setGuestName(user.name);
      setGuestPhone(user.phone);
      setIsLeadCaptured(true);
    } else {
      const savedName = localStorage.getItem('hex_guest_name');
      const savedPhone = localStorage.getItem('hex_guest_phone');
      if (savedName && savedPhone) {
        setGuestName(savedName);
        setGuestPhone(savedPhone);
        setIsLeadCaptured(true);
      }
    }
  }, [user]);

  // Initialize Welcome Message on Open matching HEX Specs
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const activeName = guestName || (user?.name ? user.name.split(' ')[0] : '');
      const initialGreeting = {
        id: 1,
        sender: 'assistant',
        text: `Namaste${activeName ? ' ' + activeName : ''}! 👋\n\n**${HEX_SPECIFICATION.agentIdentity.greeting}**\n\nI am your **HealthExpress Care Assistant**. I can explain diagnostic services, home nursing care, pilot coverage in Bengaluru, or connect you directly with your Health Manager.`,
        quickReplies: [
          { label: "📄 Upload Prescription", action: "open_upload_modal" },
          { label: "🧪 Lab Diagnostics", action: "explore_tests" },
          { label: "🏡 Home Nursing & Care", action: "whatsapp_service_nursing" },
          { label: "📍 Bengaluru Coverage", action: "whatsapp_locality" },
          { label: "💬 Connect with Health Manager", action: "whatsapp_general" }
        ]
      };
      setMessages([initialGreeting]);

      if (!isLeadCaptured && !activeName) {
        setShowLeadPrompt(true);
      }
    }
  }, [isOpen, user, guestName, isLeadCaptured]);

  // Scroll message container to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, showLeadPrompt]);

  // Save guest lead info (Rule 19)
  const handleSaveLead = (e) => {
    if (e) e.preventDefault();
    if (!guestName.trim() || !guestPhone.trim()) return;

    localStorage.setItem('hex_guest_name', guestName.trim());
    localStorage.setItem('hex_guest_phone', guestPhone.trim());
    setIsLeadCaptured(true);
    setShowLeadPrompt(false);

    const leadConfirmedMsg = {
      id: Date.now(),
      sender: 'assistant',
      text: `Thank you, **${guestName.trim()}**! Your contact details are saved for your Health Manager. ${HEX_SPECIFICATION.agentIdentity.greeting}`
    };
    setMessages((prev) => [...prev, leadConfirmedMsg]);
  };

  const handleSpeakMessage = async (msgId, text, languageCode = null) => {
    if (!text) return;

    if (speakingMsgId === msgId || ttsLoadingId === msgId) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    setVoiceError(null);
    setTtsLoadingId(msgId);

    try {
      const { audios, mimeType } = await synthesizeSpeech(text, languageCode);
      if (!audios || audios.length === 0) {
        setTtsLoadingId(null);
        return;
      }
      setTtsLoadingId(null);
      setSpeakingMsgId(msgId);
      audioPlayerRef.current = playBase64AudioQueue(audios, mimeType, {
        onEnded: () => {
          audioPlayerRef.current = null;
          setSpeakingMsgId(null);
        },
        onError: () => {
          audioPlayerRef.current = null;
          setSpeakingMsgId(null);
          setVoiceError('Unable to play audio in this browser.');
        },
      });
    } catch (err) {
      setTtsLoadingId(null);
      setSpeakingMsgId(null);
      setVoiceError(err?.message || 'Voice playback is currently unavailable.');
    }
  };

  // Process user input via Hybrid Gemini RAG Engine
  const handleSendMessage = async (textToSend = inputQuery, voiceMeta = null) => {
    const query = textToSend.trim();
    if (!query) return;
    const effectiveVoiceMeta = voiceMeta || pendingVoiceMetaRef.current;
    pendingVoiceMetaRef.current = null;

    // Capture prior conversation history before appending the new user message (avoids duplicate turn)
    const priorHistory = messages.slice(-6);

    // Append User Message
    const userMsg = {
      id: Date.now(),
      sender: 'user',
      text: query
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    const isServiceQuery = /\b(price|cost|rate|test|cbc|package|scan|mri|ct|lab|nursing|slot|pincode|pin)\b/i.test(query);
    setLoadingLabel(
      isServiceQuery
        ? 'Checking the latest service information...'
        : 'Finding the relevant information...',
    );
    setIsTyping(true);

    let activePincode = null;
    try {
      activePincode = sessionStorage.getItem('he_user_pincode') || null;
    } catch {
      activePincode = null;
    }

    try {
      const response = await askGeminiAssistant(query, priorHistory, {
        currentPath: location.pathname,
        pincode: activePincode,
        userName: guestName || user?.name
      });

      const assistantMsg = {
        id: Date.now() + 1,
        sender: 'assistant',
        canRate: true,
        text: response.text,
        links: Array.isArray(response.links) ? response.links : [],
        sources: Array.isArray(response.sources) ? response.sources : [],
        serviceCards: Array.isArray(response.serviceCards) ? response.serviceCards : [],
        provider: response.provider || null,
        answerType: response.answerType || null,
        toolsUsed: Array.isArray(response.toolsUsed) ? response.toolsUsed : [],
        quickReplies: Array.isArray(response.quickReplies) ? response.quickReplies : [],
        whatsappMsg: response.whatsappMsg || null
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if (effectiveVoiceMeta?.fromVoice && autoSpeakVoiceReplies && assistantMsg.text) {
        handleSpeakMessage(assistantMsg.id, assistantMsg.text, effectiveVoiceMeta.languageCode || null);
      }
    } catch (e) {
      console.error("HEX processing error:", e);
      const fallbackMsg = {
        id: Date.now() + 1,
        sender: 'assistant',
        canRate: true,
        text: "I am having a brief connection glitch. Please allow me to connect you directly with your Health Manager on WhatsApp.",
        sources: [],
        serviceCards: [],
        quickReplies: [
          { label: "💬 Connect with Health Manager", action: "whatsapp_general" }
        ]
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleFeedback = (msgId, rating) => {
    if (!msgId || feedbackMap[msgId]) return;
    const next = {
      ...feedbackMap,
      [msgId]: { rating, ratedAt: new Date().toISOString() },
    };
    setFeedbackMap(next);
    try {
      localStorage.setItem('hex_chat_feedback', JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  // Handle Quick Reply Actions
  const handleQuickAction = (reply) => {
    const { label, action } = reply;

    if (action === 'open_upload_modal') {
      if (onOpenUploadModal) onOpenUploadModal();
      setIsOpen(false);
      return;
    }

    if (action === 'whatsapp_prescription') {
      openWhatsApp("Namaste Health Express! I would like to send my prescription for service coordination.");
      return;
    }

    if (action === 'whatsapp_general') {
      openWhatsApp(DEFAULT_MESSAGES.general);
      return;
    }

    if (action === 'whatsapp_service_nursing') {
      openWhatsApp("Namaste Health Express! I am interested in Home Healthcare Nursing in Bengaluru. Please provide a quotation.");
      return;
    }

    if (action === 'whatsapp_locality') {
      openWhatsApp("Namaste Health Express! I would like to check service availability in my area in Bengaluru.");
      return;
    }

    if (action === 'nav_services') {
      navigate('/services');
      setIsOpen(false);
      return;
    }

    if (action.startsWith('whatsapp_test_')) {
      const testId = action.replace('whatsapp_test_', '');
      openWhatsApp(`Namaste Health Express! I am interested in ${testId.toUpperCase()}. Please assist me with details.`);
      return;
    }

    // Default: Send chip text into chat flow
    handleSendMessage(label);
  };

  return (
    <div className="fixed z-50 bottom-[108px] right-3 md:bottom-6 md:right-6 flex flex-col items-end">
      
      {/* Floating Circular Avatar Trigger Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="group relative w-12 h-12 md:w-16 md:h-16 rounded-full border-0 transition-transform duration-300 hover:scale-110 active:scale-95 cursor-pointer shrink-0"
          aria-label="Open HealthExpress AI Assistant"
        >
          <span aria-hidden="true" className="absolute -inset-2 rounded-full bg-purple-400/30 blur-xl transition-opacity group-hover:bg-purple-500/40"></span>
          <span className="absolute inset-0 z-10 overflow-hidden rounded-full">
            <img
              src="/assistant_avatar.jpg"
              alt="HealthExpress AI Assistant Avatar"
              className="h-full w-full scale-[1.15] rounded-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.2]"
            />
          </span>
          <span className="absolute z-20 bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 animate-pulse"></span>
        </button>
      )}

      {/* HEX Chatbot Window */}
      {isOpen && (
        <div className="w-[92vw] sm:w-[420px] h-[84vh] sm:h-[640px] max-h-[740px] bg-white rounded-3xl shadow-2xl border border-purple-200/90 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-200">
          
          {/* Header */}
          <div className="bg-gradient-to-r from-purple-900 via-purple-800 to-indigo-900 p-4 text-white flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3">
              <div className="relative w-11 h-11 rounded-full overflow-hidden border-2 border-white/90 shadow-md shrink-0">
                <img src="/assistant_avatar.jpg" alt="HealthExpress Care Assistant" className="w-full h-full object-cover" />
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-purple-900"></span>
              </div>

              <div>
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <span>HealthExpress — AI Care Manager</span>
                  <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    LIVE PILOT
                  </span>
                </div>
                <div className="text-[10px] text-purple-200">
                  Health Express Informational Assistant
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const next = !autoSpeakVoiceReplies;
                  setAutoSpeakVoiceReplies(next);
                  if (!next) stopAudioPlayback();
                }}
                title={autoSpeakVoiceReplies ? 'Auto-read voice replies: ON' : 'Auto-read voice replies: OFF'}
                aria-label={autoSpeakVoiceReplies ? 'Mute auto voice replies' : 'Enable auto voice replies'}
                className="p-1.5 text-purple-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              >
                {autoSpeakVoiceReplies ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                onClick={() => {
                  stopAudioPlayback();
                  stopActiveRecording();
                  setIsOpen(false);
                }}
                className="p-1.5 text-purple-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
                aria-label="Close Assistant"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Message History Body */}
          <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-50/50 text-xs">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} space-y-2`}
              >
                <div className="flex items-start gap-2 max-w-[90%]">
                  {msg.sender === 'assistant' && (
                    <div className="w-7 h-7 rounded-full overflow-hidden border border-purple-200 shrink-0 mt-0.5 shadow-xs">
                      <img src="/assistant_avatar.jpg" alt="Avatar" className="w-full h-full object-cover" />
                    </div>
                  )}

                  <div
                    className={`p-3.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                      msg.sender === 'user'
                        ? 'bg-purple-700 text-white rounded-br-xs font-medium ml-auto'
                        : 'bg-white text-slate-800 border border-purple-100 rounded-bl-xs'
                    }`}
                  >
                    {msg.sender === 'assistant' ? (
                      <ChatMarkdown text={msg.text} onNavigate={() => setIsOpen(false)} />
                    ) : (
                      <p className="whitespace-pre-line">{msg.text}</p>
                    )}
                  </div>
                </div>

                {/* Live Service Cards (only when Supabase returned structured catalog items) */}
                {msg.sender === 'assistant' && msg.serviceCards && msg.serviceCards.length > 0 && (
                  <div className="w-full max-w-[95%] pl-9 space-y-2">
                    {msg.serviceCards.map((card, idx) => (
                      <div
                        key={card.slug || idx}
                        className="p-2.5 rounded-xl bg-white border border-purple-100 shadow-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-slate-900 text-[11px] leading-snug">
                            {card.name}
                          </div>
                          <div className="text-right shrink-0">
                            {card.price_status === 'QUOTATION_REQUIRED' || !card.selling_price ? (
                              <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">
                                Quotation Required
                              </span>
                            ) : (
                              <div className="flex items-baseline gap-1 justify-end">
                                <span className="text-xs font-extrabold text-purple-900">
                                  ₹{card.selling_price}
                                </span>
                                {card.mrp && card.mrp > card.selling_price && (
                                  <span className="text-[10px] text-slate-400 line-through">
                                    ₹{card.mrp}
                                  </span>
                                )}
                                {card.discount_percentage > 0 && (
                                  <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                                    {card.discount_percentage}% off
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600">
                          {card.provider && (
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="w-3 h-3 text-purple-500" />
                              <span>{card.provider}</span>
                            </span>
                          )}
                          {card.turnaround_time && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-purple-500" />
                              <span>{card.turnaround_time}</span>
                            </span>
                          )}
                        </div>

                        {card.patient_preparation && (
                          <div className="text-[10px] text-slate-600 bg-slate-50 px-2 py-1 rounded-lg">
                            <span className="font-semibold text-slate-700">Prep:</span> {card.patient_preparation}
                          </div>
                        )}

                        {card.url_path && (
                          <div className="pt-0.5">
                            <Link
                              to={card.url_path}
                              onClick={() => setIsOpen(false)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 hover:text-purple-900"
                            >
                              <span>View Service</span>
                              <ArrowRight className="w-3 h-3" />
                            </Link>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Source Citations (rendered only when non-empty) */}
                {msg.sender === 'assistant' && msg.sources && msg.sources.length > 0 && (
                  <div className="w-full max-w-[95%] pl-9">
                    <div className="px-2.5 py-2 rounded-xl bg-slate-100/80 border border-slate-200/80 space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Sources
                      </div>
                      <ul className="space-y-1">
                        {msg.sources.map((src, idx) => (
                          <li key={`${src.path}-${idx}`} className="flex items-center gap-1.5 text-[11px]">
                            <FileText className="w-3 h-3 text-purple-600 shrink-0" />
                            <Link
                              to={src.path}
                              onClick={() => setIsOpen(false)}
                              className="font-medium text-purple-800 hover:underline truncate"
                            >
                              {src.title}
                            </Link>
                            <span className="text-[10px] text-slate-500 shrink-0">
                              — {src.type === 'live_catalog' ? 'Live catalog' : src.type === 'verified_data' ? 'Verified guide' : 'Official website'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Clickable Page & Service Links (shown when no sources/cards already link them) */}
                {msg.links && msg.links.length > 0 && !(msg.sources && msg.sources.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5 max-w-[95%]">
                    {msg.links.map((link, idx) => (
                      <Link
                        key={idx}
                        to={link.path || '/services'}
                        onClick={() => setIsOpen(false)}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <span>{link.label || 'View Details'}</span>
                        <ArrowRight className="w-3 h-3 text-purple-600" />
                      </Link>
                    ))}
                  </div>
                )}

                {/* Answer Feedback & Listen Controls */}
                {msg.sender === 'assistant' && msg.text && (
                  <div className="flex items-center flex-wrap gap-1.5 pl-9 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleSpeakMessage(msg.id, msg.text)}
                      aria-label={speakingMsgId === msg.id ? 'Stop voice playback' : 'Listen to answer'}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
                        speakingMsgId === msg.id
                          ? 'text-purple-800 bg-purple-100 border-purple-300'
                          : 'text-slate-500 hover:text-purple-800 hover:bg-purple-50 border-transparent hover:border-purple-200'
                      }`}
                    >
                      {ttsLoadingId === msg.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : speakingMsgId === msg.id ? (
                        <Square className="w-2.5 h-2.5 fill-current" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>
                        {ttsLoadingId === msg.id ? 'Loading...' : speakingMsgId === msg.id ? 'Stop' : 'Listen'}
                      </span>
                    </button>

                    {msg.canRate && (
                      feedbackMap[msg.id] ? (
                        <span className="text-[10px] text-slate-500 font-medium">
                          Thanks for your feedback ({feedbackMap[msg.id].rating === 'up' ? 'Helpful' : 'Not helpful'})
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'up')}
                            aria-label="Mark answer helpful"
                            aria-pressed={false}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors cursor-pointer"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>Helpful</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'down')}
                            aria-label="Mark answer not helpful"
                            aria-pressed={false}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                          >
                            <ThumbsDown className="w-3 h-3" />
                            <span>Not helpful</span>
                          </button>
                        </>
                      )
                    )}
                  </div>
                )}

                {/* Direct WhatsApp Callout Banner */}
                {msg.whatsappMsg && (
                  <button
                    onClick={() => openWhatsApp(msg.whatsappMsg)}
                    className="max-w-[88%] p-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold flex items-center justify-between gap-2 shadow-xs transition-all hover:scale-[1.01]"
                  >
                    <span className="flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600/20" />
                      <span>Connect with Health Manager</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-700" />
                  </button>
                )}

                {/* Quick Action Chips */}
                {msg.quickReplies && msg.quickReplies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 max-w-[95%]">
                    {msg.quickReplies.map((reply, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleQuickAction(reply)}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-purple-50 text-purple-900 border border-purple-200 text-[11px] font-bold shadow-xs hover:border-purple-300 transition-all text-left flex items-center gap-1"
                      >
                        <span>{reply.label}</span>
                        <ChevronRight className="w-3 h-3 text-purple-400" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Rule 19: Guest Name & Phone Capture Prompt */}
            {showLeadPrompt && !isLeadCaptured && (
              <div className="p-3.5 bg-purple-50/90 border border-purple-200 rounded-2xl space-y-2 animate-in fade-in">
                <div className="text-[11px] font-extrabold text-purple-950 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-purple-600" />
                  <span>Please provide your Name & Phone Number for care coordination:</span>
                </div>
                <form onSubmit={handleSaveLead} className="space-y-2">
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your Full Name"
                    className="w-full px-3 py-1.5 bg-white border border-purple-200 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-400"
                  />
                  <input
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="10-digit Phone Number"
                    className="w-full px-3 py-1.5 bg-white border border-purple-200 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors"
                  >
                    Start Chat as {guestName || 'Guest'}
                  </button>
                </form>
              </div>
            )}

            {/* Typing Indicator */}
            {isTyping && (
              <div className="flex items-center gap-2 text-slate-400 text-xs font-medium italic pt-1 pl-8">
                <div className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-bounce"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-bounce [animation-delay:0.4s]"></span>
                </div>
                <span>{loadingLabel}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Footer Input Bar */}
          <div className="p-3 bg-white border-t border-purple-100 shrink-0 space-y-2">
            {(isRecording || isTranscribing || voiceError) && (
              <div className={`text-[11px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 ${
                voiceError
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-purple-50 text-purple-800 border border-purple-200'
              }`}>
                <span className="font-medium truncate">
                  {voiceError
                    ? voiceError
                    : isRecording
                    ? 'Listening... Tap stop when done speaking'
                    : 'Converting your voice to text...'}
                </span>
                {voiceError && (
                  <button
                    type="button"
                    onClick={() => setVoiceError(null)}
                    className="text-rose-600 hover:text-rose-800 font-bold shrink-0 cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setInputQuery(val);
                  if (!val.trim()) pendingVoiceMetaRef.current = null;
                }}
                placeholder={isRecording ? 'Listening...' : 'Ask or tap mic to speak...'}
                disabled={isRecording || isTranscribing}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white disabled:opacity-60"
              />
              <button
                type="button"
                disabled={isTranscribing || isTyping}
                onClick={async () => {
                  if (isRecording) {
                    stopActiveRecording();
                    return;
                  }
                  stopAudioPlayback();
                  setVoiceError(null);
                  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
                    setVoiceError('Voice recording is not supported in this browser.');
                    return;
                  }
                  try {
                    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
                      ? 'audio/webm'
                      : MediaRecorder.isTypeSupported('audio/mp4')
                      ? 'audio/mp4'
                      : '';
                    const recorder = preferredMime
                      ? new MediaRecorder(stream, { mimeType: preferredMime })
                      : new MediaRecorder(stream);

                    audioChunksRef.current = [];
                    mediaRecorderRef.current = recorder;

                    recorder.ondataavailable = (ev) => {
                      if (ev.data && ev.data.size > 0) {
                        audioChunksRef.current.push(ev.data);
                      }
                    };

                    recorder.onstop = async () => {
                      stream.getTracks().forEach((t) => t.stop());
                      const blob = new Blob(audioChunksRef.current, {
                        type: recorder.mimeType || 'audio/webm',
                      });
                      audioChunksRef.current = [];
                      if (blob.size === 0) return;

                      setIsTranscribing(true);
                      try {
                        const { transcript, languageCode } = await transcribeAudioBlob(blob);
                        if (!transcript) {
                          setVoiceError('Could not hear clearly. Please try speaking again.');
                        } else {
                          pendingVoiceMetaRef.current = { fromVoice: true, languageCode };
                          setInputQuery((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
                          setTimeout(() => inputRef.current?.focus(), 0);
                        }
                      } catch (err) {
                        setVoiceError(err?.message || 'Unable to transcribe audio.');
                      } finally {
                        setIsTranscribing(false);
                      }
                    };

                    recorder.start();
                    setIsRecording(true);
                    recordingTimerRef.current = setTimeout(() => {
                      stopActiveRecording();
                    }, 25_000);
                  } catch {
                    setVoiceError('Microphone permission denied. Please allow mic access or type your question.');
                  }
                }}
                aria-label={isRecording ? 'Stop voice recording' : 'Start voice input'}
                title={isRecording ? 'Stop recording' : 'Speak with HealthExpress Assistant (English / Hindi / Hinglish)'}
                className={`p-2.5 rounded-xl font-bold transition-all shrink-0 shadow-xs cursor-pointer disabled:opacity-40 ${
                  isRecording
                    ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                    : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200'
                }`}
              >
                {isTranscribing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isRecording ? (
                  <Square className="w-4 h-4 fill-current" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
              <button
                type="submit"
                disabled={!inputQuery.trim() || isRecording || isTranscribing}
                className="p-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-40 text-white font-bold transition-colors shrink-0 shadow-xs"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center justify-between text-[10px] text-slate-400 px-1 pt-0.5">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-purple-600" />
                <span>HealthExpress • Version 1.0 Informational Assistant</span>
              </span>
              <button
                onClick={() => setMessages([])}
                className="hover:text-purple-700 font-medium flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Chat</span>
              </button>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
