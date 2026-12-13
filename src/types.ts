export type SearchMode =
  | 'todo'
  | 'ia'
  | 'noticias'
  | 'academico'
  | 'codigo'
  | 'imagenes';

export type ProviderId =
  | 'email'
  | 'google'
  | 'apple'
  | 'microsoft'
  | 'facebook'
  | 'github';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  primaryProvider: string;
  linkedProviders: string[];
  avatarColor: string;
  createdAt: string;
}

export interface SearchSource {
  id: number;
  title: string;
  url: string;
  domain: string;
  snippet: string;
}

export interface SearchResult {
  query: string;
  mode: SearchMode;
  answer: string;
  followUps: string[];
  sources: SearchSource[];
  relatedQueries: string[];
  elapsedMs: number;
}

export interface FollowUpTurn {
  id: string;
  question: string;
  reply: string;
  sources: {
    id: number;
    title: string;
    url: string;
    domain: string;
  }[];
}

export interface SearchHistoryEntry {
  id: string;
  userId?: string;
  query: string;
  mode: string;
  summarySnippet: string;
  sourcesCount: number;
  createdAt: string;
}

export interface BookmarkEntry {
  id: string;
  userId?: string;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  query: string;
  savedAt: string;
}
