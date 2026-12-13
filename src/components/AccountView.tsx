import React, { useState } from 'react';
import {
  Bookmark,
  Clock,
  ExternalLink,
  LogOut,
  Search,
  Trash2,
  UserCheck,
  Check,
} from 'lucide-react';
import type { BookmarkEntry, SearchHistoryEntry, UserProfile } from '../types';

interface AccountViewProps {
  section: 'history' | 'bookmarks' | 'profile';
  user: UserProfile | null;
  history: SearchHistoryEntry[];
  bookmarks: BookmarkEntry[];
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRunSearch: (query: string) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearHistory: () => void;
  onDeleteBookmark: (id: string) => void;
  onUpdateProfile: (payload: { name?: string; toggleProvider?: string }) => Promise<void>;
  onLogout: () => void;
}

const ALL_PROVIDERS = [
  { id: 'email', label: 'Correo electrónico' },
  { id: 'google', label: 'Google' },
  { id: 'apple', label: 'Apple' },
  { id: 'microsoft', label: 'Windows / Microsoft' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'github', label: 'GitHub' },
];

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const AccountView: React.FC<AccountViewProps> = ({
  section,
  user,
  history,
  bookmarks,
  onOpenAuth,
  onRunSearch,
  onDeleteHistoryItem,
  onClearHistory,
  onDeleteBookmark,
  onUpdateProfile,
  onLogout,
}) => {
  const [nameDraft, setNameDraft] = useState(user?.name || '');
  const [savingName, setSavingName] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  if (!user && section === 'profile') {
    return (
      <section className="max-w-2xl mx-auto py-16 px-4 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          Tu cuenta de Nexo
        </h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Regístrate o inicia sesión con correo electrónico, Google, Apple, Windows o Facebook para sincronizar tu historial y enlaces guardados en la base de datos.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => onOpenAuth('register')}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors"
          >
            Crear cuenta
          </button>
        </div>
      </section>
    );
  }

  if (section === 'history') {
    return (
      <section className="max-w-4xl mx-auto py-10 px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
              Historial de búsqueda
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {user
                ? `${history.length} consultas guardadas en tu cuenta`
                : `${history.length} consultas recientes en este navegador · Inicia sesión para guardarlas en la base de datos`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {!user && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Sincronizar con cuenta
              </button>
            )}
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Limpiar historial
              </button>
            )}
          </div>
        </div>

        {history.length === 0 ? (
          <div className="py-16 text-center">
            <Clock className="w-8 h-8 mx-auto text-slate-400 mb-3" />
            <h2 className="text-base font-medium text-slate-900 dark:text-slate-100">
              Aún no hay búsquedas registradas
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Cada consulta que realices aparecerá aquí para retomarla cuando quieras.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {history.map((item) => (
              <div
                key={item.id}
                className="py-4 flex items-start justify-between gap-4 group"
              >
                <button
                  type="button"
                  onClick={() => onRunSearch(item.query)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="capitalize">{item.mode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.sourcesCount} fuentes</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(item.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-base font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                    {item.query}
                  </p>
                  {item.summarySnippet && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {item.summarySnippet}
                    </p>
                  )}
                </button>
                <div className="flex items-center gap-1 shrink-0 pt-1">
                  <button
                    type="button"
                    onClick={() => onRunSearch(item.query)}
                    aria-label="Buscar nuevamente"
                    className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHistoryItem(item.id)}
                    aria-label="Eliminar del historial"
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  if (section === 'bookmarks') {
    return (
      <section className="max-w-4xl mx-auto py-10 px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
              Enlaces guardados
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {user
                ? `${bookmarks.length} recursos guardados en tu base de datos`
                : `${bookmarks.length} recursos locales · Inicia sesión para guardarlos permanentemente`}
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Iniciar sesión
            </button>
          )}
        </div>

        {bookmarks.length === 0 ? (
          <div className="py-16 text-center">
            <Bookmark className="w-8 h-8 mx-auto text-slate-400 mb-3" />
            <h2 className="text-base font-medium text-slate-900 dark:text-slate-100">
              No tienes enlaces guardados
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Pulsa el icono de marcador en cualquier resultado de búsqueda para conservarlo aquí.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {bookmarks.map((bm) => (
              <article key={bm.id} className="py-5 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="font-mono">{bm.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(bm.savedAt)}</span>
                    {bm.query && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[200px]">Búsqueda: {bm.query}</span>
                      </>
                    )}
                  </div>
                  <a
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 text-base font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    <span>{bm.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  </a>
                  {bm.snippet && (
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {bm.snippet}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteBookmark(bm.id)}
                  aria-label="Quitar de guardados"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  // Profile section
  if (!user) return null;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setSavingName(true);
    await onUpdateProfile({ name: nameDraft.trim() });
    setSavingName(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <section className="max-w-3xl mx-auto py-10 px-4 sm:px-6 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center text-white text-lg font-semibold shrink-0"
            style={{ backgroundColor: user.avatarColor || '#2563EB' }}
          >
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
              {user.name}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {user.email} · Miembro desde {formatDate(user.createdAt)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>

      {/* Edit display name */}
      <form onSubmit={handleSaveName} className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Datos de perfil
        </h2>
        <div className="flex flex-col sm:flex-row gap-3 max-w-md">
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            minLength={2}
            maxLength={80}
            className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={savingName}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            {savingName ? 'Guardando...' : savedToast ? 'Guardado' : 'Actualizar nombre'}
          </button>
        </div>
      </form>

      {/* Linked Identity Providers */}
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Cuentas e identidades vinculadas
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Administra los proveedores asociados a tu perfil en la base de datos de Nexo.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ALL_PROVIDERS.map((prov) => {
            const isLinked = user.linkedProviders.includes(prov.id);
            return (
              <div
                key={prov.id}
                className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826]"
              >
                <div className="flex items-center gap-3">
                  <UserCheck
                    className={`w-4 h-4 ${
                      isLinked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {prov.label}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isLinked ? 'Vinculada' : 'Disponible'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ toggleProvider: prov.id })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isLinked
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {isLinked ? (
                    <span className="inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Activa
                    </span>
                  ) : (
                    'Vincular'
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
