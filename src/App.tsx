import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  Code2,
  Compass,
  Copy,
  ExternalLink,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  MessageSquare,
  Moon,
  Newspaper,
  Search,
  Send,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { AccountView } from './components/AccountView';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import type {
  BookmarkEntry,
  FollowUpTurn,
  SearchHistoryEntry,
  SearchMode,
  SearchResult,
  UserProfile,
} from './types';

type ActiveView = 'search' | 'discover' | 'history' | 'bookmarks' | 'profile';

const SEARCH_MODES: { id: SearchMode; label: string; icon: React.ReactNode }[] = [
  { id: 'todo', label: 'Todo', icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'ia', label: 'Respuesta IA', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { id: 'noticias', label: 'Noticias', icon: <Newspaper className="w-3.5 h-3.5" /> },
  { id: 'academico', label: 'Académico', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  { id: 'codigo', label: 'Código', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'imagenes', label: 'Visual', icon: <ImageIcon className="w-3.5 h-3.5" /> },
];

const QUICK_PROMPTS = [
  '¿Cómo funciona la fusión nuclear y cuáles son sus avances en 2026?',
  'Últimas noticias sobre inteligencia artificial y regulación global',
  'Guía comparativa de TypeScript vs Python para sistemas backend',
  'Mejores destinos culturales para visitar en Europa y Latinoamérica',
];

const EDITORIAL_CARDS = [
  {
    id: 'cosmos',
    category: 'Astronomía · Exploración espacial',
    title: 'Nuevos observatorios de cielo profundo y cartografía infrarroja del universo temprano',
    query: 'Avances recientes en telescopios espaciales y observatorios astronómicos 2026',
    image: '/src/assets/images/discover_science_cosmos_1797184363364.jpg',
    alt: 'Domo de observatorio astronómico bajo un cielo estrellado al anochecer',
    featured: true,
  },
  {
    id: 'architecture',
    category: 'Cultura · Arquitectura y conocimiento',
    title: 'Bibliotecas digitales y arquitectura sostenible para centros de investigación',
    query: 'Tendencias en arquitectura sostenible y bibliotecas universitarias modernas',
    image: '/src/assets/images/discover_architecture_studio_1797184363258.jpg',
    alt: 'Interior luminoso de biblioteca arquitectónica contemporánea con estanterías de roble',
    featured: false,
  },
  {
    id: 'semiconductor',
    category: 'Tecnología · Microelectrónica',
    title: 'Arquitecturas de semiconductores de 2 nm y aceleradores de cómputo neuronal',
    query: 'Innovaciones en semiconductores de 2 nanómetros y chips de inteligencia artificial',
    image: '/src/assets/images/discover_tech_semiconductor_1797184363056.jpg',
    alt: 'Fotografía macro de oblea de silicio iridiscente sobre piedra oscura',
    featured: false,
  },
  {
    id: 'climate',
    category: 'Energía · Transición climática',
    title: 'Redes eléctricas marinas y almacenamiento de energía renovable a gran escala',
    query: 'Energía eólica marina y almacenamiento en red eléctrica global',
    image: '/src/assets/images/discover_climate_ocean_1797184364295.jpg',
    alt: 'Vista aérea de fiordos nórdicos con turbinas eólicas marinas al amanecer',
    featured: false,
  },
];

const KNOWLEDGE_PORTALS = [
  {
    title: 'Ciencia y Universo',
    subtitle: 'Física, astronomía, biología y descubrimientos revisados',
    query: 'Últimos descubrimientos científicos en física y biología molecular',
  },
  {
    title: 'Tecnología y Software',
    subtitle: 'Documentación, programación, hardware y ciberseguridad',
    query: 'Mejores prácticas de arquitectura web moderna y seguridad informática',
  },
  {
    title: 'Economía y Mercados',
    subtitle: 'Tendencias macroeconómicas, innovación y comercio internacional',
    query: 'Panorama económico global e indicadores financieros actuales',
  },
  {
    title: 'Historia y Humanidades',
    subtitle: 'Civilizaciones, arte, literatura y pensamiento contemporáneo',
    query: 'Historia del Renacimiento y su impacto en la ciencia moderna',
  },
  {
    title: 'Salud y Medicina',
    subtitle: 'Investigación clínica, nutrición basada en evidencia y bienestar',
    query: 'Avances médicos recientes en longevidad y medicina preventiva',
  },
  {
    title: 'Geografía y Viajes',
    subtitle: 'Guías de ciudades, clima, rutas y patrimonio mundial',
    query: 'Patrimonio cultural de la humanidad y rutas ferroviarias panorámicas',
  },
];

const LOCAL_HISTORY_KEY = 'nexo_local_history_v1';
const LOCAL_BOOKMARKS_KEY = 'nexo_local_bookmarks_v1';
const THEME_KEY = 'nexo_theme_v1';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [activeView, setActiveView] = useState<ActiveView>('search');
  const [queryInput, setQueryInput] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('todo');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);

  // Follow-up conversation state
  const [followUpTurns, setFollowUpTurns] = useState<FollowUpTurn[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [isFollowingUp, setIsFollowingUp] = useState(false);
  const [copiedAnswer, setCopiedAnswer] = useState(false);

  // Auth & user database state (Bearer token stored strictly in React memory)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  // History & Bookmarks
  const [history, setHistory] = useState<SearchHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
      return raw ? (JSON.parse(raw) as SearchHistoryEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_BOOKMARKS_KEY);
      return raw ? (JSON.parse(raw) as BookmarkEntry[]) : [];
    } catch {
      return [];
    }
  });

  // Broken image fallback tracking
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Keyboard shortcut `/` to focus search bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setActiveView('search');
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load authenticated user's persisted DB records
  const fetchUserCollections = async (token: string) => {
    try {
      const [histRes, bmRes] = await Promise.all([
        fetch('/api/history', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/bookmarks', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (histRes.ok) {
        const histData = await histRes.json();
        setHistory(Array.isArray(histData.items) ? histData.items : []);
      }
      if (bmRes.ok) {
        const bmData = await bmRes.json();
        setBookmarks(Array.isArray(bmData.items) ? bmData.items : []);
      }
    } catch {
      // ignore transient network errors
    }
  };

  const handleAuthenticated = (token: string, authedUser: UserProfile) => {
    setAuthToken(token);
    setUser(authedUser);
    fetchUserCollections(token);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setActiveView('search');
    try {
      const rawHist = localStorage.getItem(LOCAL_HISTORY_KEY);
      const rawBm = localStorage.getItem(LOCAL_BOOKMARKS_KEY);
      setHistory(rawHist ? JSON.parse(rawHist) : []);
      setBookmarks(rawBm ? JSON.parse(rawBm) : []);
    } catch {
      setHistory([]);
      setBookmarks([]);
    }
  };

  const executeSearch = async (rawQuery: string, modeOverride?: SearchMode) => {
    const clean = rawQuery.trim();
    if (!clean) return;

    const effectiveMode = modeOverride ?? searchMode;
    setQueryInput(clean);
    if (modeOverride) setSearchMode(modeOverride);
    setActiveView('search');
    setIsSearching(true);
    setSearchError(null);
    setFollowUpTurns([]);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch('/api/search', {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: clean, mode: effectiveMode }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'No se pudo completar la búsqueda.');
        setIsSearching(false);
        return;
      }

      setSearchResult(data as SearchResult);

      if (authToken) {
        fetchUserCollections(authToken);
      } else {
        const summarySnippet = (data.answer || '')
          .replace(/[#*`>\[\]]/g, '')
          .slice(0, 180)
          .trim();
        const entry: SearchHistoryEntry = {
          id: crypto.randomUUID(),
          query: clean,
          mode: effectiveMode,
          summarySnippet,
          sourcesCount: Array.isArray(data.sources) ? data.sources.length : 0,
          createdAt: new Date().toISOString(),
        };
        setHistory((prev) => {
          const next = [entry, ...prev].slice(0, 50);
          try {
            localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    } catch {
      setSearchError('Error de conexión con el motor de búsqueda.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleFollowUpSubmit = async (questionOverride?: string) => {
    const question = (questionOverride ?? followUpInput).trim();
    if (!question || !searchResult || isFollowingUp) return;

    setIsFollowingUp(true);
    if (!questionOverride) setFollowUpInput('');

    const conversationHistory = [
      { role: 'user' as const, text: searchResult.query },
      { role: 'model' as const, text: searchResult.answer },
      ...followUpTurns.flatMap((t) => [
        { role: 'user' as const, text: t.question },
        { role: 'model' as const, text: t.reply },
      ]),
    ];

    try {
      const res = await fetch('/api/search/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchResult.query,
          history: conversationHistory,
          message: question,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFollowUpTurns((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            question,
            reply: data.reply || '',
            sources: Array.isArray(data.sources) ? data.sources : [],
          },
        ]);
      }
    } catch {
      // ignore transient errors
    } finally {
      setIsFollowingUp(false);
    }
  };

  const isUrlBookmarked = (url: string) => bookmarks.some((b) => b.url === url);

  const toggleBookmark = async (source: { title: string; url: string; domain: string; snippet: string }) => {
    const existing = bookmarks.find((b) => b.url === source.url);
    if (existing) {
      await handleDeleteBookmark(existing.id);
      return;
    }

    if (authToken) {
      const res = await fetch('/api/bookmarks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: source.title,
          url: source.url,
          snippet: source.snippet,
          query: searchResult?.query || queryInput,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setBookmarks((prev) => [data.item, ...prev]);
      }
    } else {
      const entry: BookmarkEntry = {
        id: crypto.randomUUID(),
        title: source.title,
        url: source.url,
        domain: source.domain,
        snippet: source.snippet,
        query: searchResult?.query || queryInput,
        savedAt: new Date().toISOString(),
      };
      setBookmarks((prev) => {
        const next = [entry, ...prev];
        try {
          localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  };

  const handleDeleteHistoryItem = async (id: string) => {
    if (authToken) {
      await fetch(`/api/history/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    }
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      if (!authToken) {
        try {
          localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const handleClearHistory = async () => {
    if (authToken) {
      await fetch('/api/history', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    } else {
      try {
        localStorage.removeItem(LOCAL_HISTORY_KEY);
      } catch {
        // ignore
      }
    }
    setHistory([]);
  };

  const handleDeleteBookmark = async (id: string) => {
    if (authToken) {
      await fetch(`/api/bookmarks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    }
    setBookmarks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (!authToken) {
        try {
          localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const handleUpdateProfile = async (payload: { name?: string; toggleProvider?: string }) => {
    if (!authToken) return;
    const res = await fetch('/api/auth/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
    }
  };

  const handleCopyAnswer = async () => {
    if (!searchResult?.answer) return;
    try {
      await navigator.clipboard.writeText(searchResult.answer);
      setCopiedAnswer(true);
      setTimeout(() => setCopiedAnswer(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const resetToHome = () => {
    setActiveView('search');
    setSearchResult(null);
    setSearchError(null);
    setQueryInput('');
    setFollowUpTurns([]);
  };

  const showResultsLayout = activeView === 'search' && (searchResult !== null || isSearching || searchError !== null);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#FAFAFA]/90 dark:bg-[#0B0F17]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={resetToHome}
            className="text-xl font-bold tracking-tight font-display text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Nexo
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveView('search')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'search'
                  ? 'border-blue-600 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Buscar
            </button>
            <button
              type="button"
              onClick={() => setActiveView('discover')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'discover'
                  ? 'border-blue-600 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Explorar
            </button>
            <button
              type="button"
              onClick={() => setActiveView('history')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'history'
                  ? 'border-blue-600 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Historial
            </button>
            <button
              type="button"
              onClick={() => setActiveView('bookmarks')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'bookmarks'
                  ? 'border-blue-600 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Guardados
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setActiveView('profile')}
                className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span
                  className="w-6 h-6 rounded-lg flex items-center justify-center text-white text-xs font-semibold shrink-0"
                  style={{ backgroundColor: user.avatarColor || '#2563EB' }}
                >
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[120px] truncate text-slate-800 dark:text-slate-200">
                  {user.name}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setAuthModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 text-xs font-medium transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="w-3.5 h-3.5" />
                <span>Iniciar sesión</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile quick view nav (compact) */}
      <div className="md:hidden border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
        {(['search', 'discover', 'history', 'bookmarks'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveView(tab)}
            className={`py-1 whitespace-nowrap shrink-0 ${
              activeView === tab
                ? 'text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {tab === 'search'
              ? 'Buscar'
              : tab === 'discover'
              ? 'Explorar'
              : tab === 'history'
              ? 'Historial'
              : 'Guardados'}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <main className="flex-1">
        {activeView === 'history' || activeView === 'bookmarks' || activeView === 'profile' ? (
          <AccountView
            section={activeView}
            user={user}
            history={history}
            bookmarks={bookmarks}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
            onRunSearch={(q) => executeSearch(q)}
            onDeleteHistoryItem={handleDeleteHistoryItem}
            onClearHistory={handleClearHistory}
            onDeleteBookmark={handleDeleteBookmark}
            onUpdateProfile={handleUpdateProfile}
            onLogout={handleLogout}
          />
        ) : activeView === 'discover' ? (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
            <div className="max-w-2xl">
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
                Explorar temas y actualidad
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Selección editorial y portales temáticos para investigar al instante con fuentes verificadas en tiempo real.
              </p>
            </div>

            {/* Editorial Showcase Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {EDITORIAL_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => executeSearch(card.query)}
                  className={`group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
                    card.featured ? 'lg:col-span-6' : 'lg:col-span-3'
                  }`}
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                    {!failedImages[card.id] ? (
                      <img
                        src={card.image}
                        alt={card.alt}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [card.id]: true }))}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 text-slate-500">
                        <Compass className="w-8 h-8 mb-2 opacity-60" />
                        <span className="text-xs font-medium text-center">{card.category}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{card.category}</p>
                      <h2 className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
                        {card.title}
                      </h2>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                      <span>Investigar tema</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Knowledge Portals */}
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                Portales de conocimiento
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {KNOWLEDGE_PORTALS.map((portal) => (
                  <button
                    key={portal.title}
                    type="button"
                    onClick={() => executeSearch(portal.query)}
                    className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] hover:border-blue-600/50 text-left transition-colors cursor-pointer"
                  >
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {portal.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {portal.subtitle}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : !showResultsLayout ? (
          /* Home / Start Page */
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16 space-y-16">
            {/* Hero & Search Omnibox */}
            <section className="max-w-3xl mx-auto text-center">
              <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance] leading-[1.12]">
                Encuentra respuestas precisas y fuentes reales al instante
              </h1>
              <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                Unifica búsqueda web en tiempo real, síntesis conversacional, noticias, documentación técnica y marcadores personales.
              </p>

              {/* Mode Selector Tabs */}
              <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                {SEARCH_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSearchMode(m.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      searchMode === m.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  executeSearch(queryInput);
                }}
                className="mt-4 relative"
              >
                <div className="flex items-center rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121826] shadow-sm focus-within:ring-2 focus-within:ring-blue-600/25 focus-within:border-blue-600 transition-all px-4 py-2">
                  <Search className="w-5 h-5 text-slate-400 shrink-0 mr-3" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder="Pregunta cualquier cosa, busca noticias, código o temas..."
                    aria-label="Campo de búsqueda"
                    className="flex-1 bg-transparent py-2 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
                  />
                  {queryInput && (
                    <button
                      type="button"
                      onClick={() => setQueryInput('')}
                      aria-label="Limpiar búsqueda"
                      className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!queryInput.trim()}
                    aria-label="Buscar"
                    className="ml-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Buscar</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>

              {/* Quick Suggestions */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => executeSearch(prompt)}
                    className="hover:text-blue-600 dark:hover:text-blue-400 underline decoration-slate-300 dark:decoration-slate-700 underline-offset-4 transition-colors text-left cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </section>

            {/* Safari / Yahoo Start Page Editorial Grid */}
            <section className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                  Para explorar hoy
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveView('discover')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ver todos los portales
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {EDITORIAL_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => executeSearch(card.query)}
                    className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] overflow-hidden flex flex-col hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                      {!failedImages[card.id] ? (
                        <img
                          src={card.image}
                          alt={card.alt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [card.id]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Compass className="w-6 h-6" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {card.category}
                        </p>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug line-clamp-3">
                          {card.title}
                        </h3>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : (
          /* Active Search Results View */
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
            {/* Compact Search Bar + Mode Filter Bar */}
            <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  executeSearch(queryInput);
                }}
                className="max-w-3xl flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121826] px-3.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-600/25 focus-within:border-blue-600"
              >
                <Search className="w-4 h-4 text-slate-400 shrink-0 mr-2.5" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Buscar en la web..."
                  className="flex-1 bg-transparent py-1.5 text-sm sm:text-base text-slate-900 dark:text-slate-100 focus:outline-none min-w-0"
                />
                {queryInput && (
                  <button
                    type="button"
                    onClick={() => setQueryInput('')}
                    aria-label="Limpiar"
                    className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSearching || !queryInput.trim()}
                  className="ml-2 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Buscar
                </button>
              </form>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {SEARCH_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => executeSearch(queryInput, m.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      searchMode === m.id
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {isSearching ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 py-4">
                <div className="lg:col-span-8 space-y-5">
                  <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] space-y-3">
                    <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                    <div className="h-3.5 w-11/12 rounded bg-slate-100 dark:bg-slate-800/70" />
                    <div className="h-3.5 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="py-4 border-b border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="h-3 w-36 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  ))}
                </div>
              </div>
            ) : searchError ? (
              <div
                role="alert"
                className="max-w-2xl p-5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300"
              >
                {searchError}
              </div>
            ) : searchResult ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Main Left Column: AI Synthesis + Conversational Follow-ups + Web Results */}
                <div className="lg:col-span-8 space-y-8">
                  {/* AI Synthesis Card */}
                  <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-6">
                    <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                        <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span className="text-slate-900 dark:text-slate-100 font-semibold">
                          Síntesis Nexo
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{(searchResult.elapsedMs / 1000).toFixed(2)} s</span>
                        <span aria-hidden="true">·</span>
                        <span>{searchResult.sources.length} fuentes</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyAnswer}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {copiedAnswer ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>

                    <MarkdownRenderer content={searchResult.answer} />

                    {/* Conversational Follow-up Turns */}
                    {followUpTurns.length > 0 && (
                      <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-6">
                        {followUpTurns.map((turn) => (
                          <div key={turn.id} className="space-y-3">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {turn.question}
                            </p>
                            <MarkdownRenderer content={turn.reply} />
                            {turn.sources.length > 0 && (
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                {turn.sources.map((s) => (
                                  <a
                                    key={s.url}
                                    href={s.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-2"
                                  >
                                    {s.domain}
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Follow-up Input (ChatGPT-style continuation) */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleFollowUpSubmit();
                      }}
                      className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={followUpInput}
                        onChange={(e) => setFollowUpInput(e.target.value)}
                        placeholder="Haz una pregunta de seguimiento sobre este tema..."
                        className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={isFollowingUp || !followUpInput.trim()}
                        aria-label="Enviar pregunta de seguimiento"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 text-xs font-medium transition-opacity cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isFollowingUp ? 'Pensando...' : 'Preguntar'}</span>
                      </button>
                    </form>
                  </section>

                  {/* Web Search Results (Google / Safari style) */}
                  <section className="space-y-1">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-2 border-b border-slate-200 dark:border-slate-800">
                      Resultados web verificados
                    </h2>

                    {searchResult.sources.length === 0 ? (
                      <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                        No se devolvieron enlaces web externos adicionales para esta consulta.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {searchResult.sources.map((src) => {
                          const saved = isUrlBookmarked(src.url);
                          return (
                            <article key={src.url} className="py-5 flex items-start justify-between gap-4">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                  <span className="font-mono">{src.domain}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">Fuente {src.id}</span>
                                </div>
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-center gap-1.5 text-lg font-medium text-blue-700 dark:text-blue-400 hover:underline leading-snug"
                                >
                                  <span>{src.title}</span>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" />
                                </a>
                                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                                  {src.snippet}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleBookmark(src)}
                                aria-label={saved ? 'Quitar de guardados' : 'Guardar enlace'}
                                className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                                  saved
                                    ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                                    : 'border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                                }`}
                              >
                                {saved ? (
                                  <BookmarkCheck className="w-4 h-4" />
                                ) : (
                                  <Bookmark className="w-4 h-4" />
                                )}
                              </button>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>

                {/* Right Context Sidebar */}
                <aside className="lg:col-span-4 space-y-6">
                  {searchResult.followUps.length > 0 && (
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Profundizar en la conversación
                      </h3>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {searchResult.followUps.map((fq) => (
                          <button
                            key={fq}
                            type="button"
                            onClick={() => handleFollowUpSubmit(fq)}
                            className="w-full py-2.5 text-left text-xs sm:text-sm text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <span>{fq}</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResult.relatedQueries.length > 0 && (
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Búsquedas relacionadas
                      </h3>
                      <div className="space-y-2">
                        {searchResult.relatedQueries.map((rq) => (
                          <button
                            key={rq}
                            type="button"
                            onClick={() => executeSearch(rq)}
                            className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{rq}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </aside>
              </div>
            ) : null}
          </div>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-medium text-slate-700 dark:text-slate-300">Nexo</span>
            <span aria-hidden="true">·</span>
            <span>Buscador universal de información</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden sm:inline">Atajo: presiona / para buscar</span>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Modo claro' : 'Modo oscuro'}</span>
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
