import 'dotenv/config';
import crypto from 'crypto';
import path from 'path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import {
  addSearchHistory,
  clearSearchHistory,
  countUsers,
  createUser,
  deleteBookmark,
  deleteSearchHistoryItem,
  findUserByEmail,
  findUserById,
  getUserStats,
  isDatabaseConfigured,
  listBookmarks,
  listSearchHistory,
  type StoredUser,
  updateUserProfile,
  upsertBookmark,
} from './src/db/postgres.ts';

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AuthedRequest extends Request {
  userId?: string;
}

const AVATAR_COLORS = [
  '#2563EB',
  '#0F766E',
  '#4338CA',
  '#B45309',
  '#0369A1',
  '#334155',
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hashPassword(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(derivedKey.toString('hex'));
    });
  });
}

async function verifyPassword(password: string, salt: string, expectedHex: string): Promise<boolean> {
  const derivedHex = await hashPassword(password, salt);
  const a = Buffer.from(derivedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded.sub;
  } catch {
    return null;
  }
}

function sanitizeUser(user: StoredUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    primaryProvider: user.primaryProvider,
    linkedProviders: user.linkedProviders,
    avatarColor: user.avatarColor,
    createdAt: user.createdAt,
  };
}

function extractUserIdFromHeader(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  return verifyToken(token);
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const uid = extractUserIdFromHeader(req);
  if (uid && UUID_REGEX.test(uid)) req.userId = uid;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const uid = extractUserIdFromHeader(req);
  if (!uid || !UUID_REGEX.test(uid)) {
    res.status(401).json({ error: 'Sesión no válida o expirada. Inicia sesión nuevamente.' });
    return;
  }
  req.userId = uid;
  next();
}

function requireDatabase(_req: Request, res: Response, next: NextFunction) {
  if (!isDatabaseConfigured()) {
    res.status(503).json({
      error:
        'Base de datos PostgreSQL no configurada. Agrega DATABASE_URL en Settings > Secrets con tu cadena de conexión de Neon.',
    });
    return;
  }
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSearchInstruction(mode: string): string {
  const base =
    'Eres Nexo, un motor de búsqueda universal de nueva generación que combina precisión documental, síntesis inteligente y fuentes web verificadas en tiempo real. Responde siempre en el idioma de la consulta del usuario (por defecto español claro y natural). Usa formato Markdown limpio con encabezados claros, listas concretas y datos verificables. Al final de tu respuesta, agrega exactamente una sección titulada "## Preguntas relacionadas" con 3 preguntas breves de seguimiento en lista de viñetas.';

  switch (mode) {
    case 'ia':
      return `${base} Modo Respuesta Profunda: ofrece una explicación estructurada, comparativa y detallada con contexto, ejemplos prácticos y matices.`;
    case 'noticias':
      return `${base} Modo Noticias y Actualidad: prioriza eventos recientes, fechas exactas, contexto actual y principales protagonistas según los resultados web más frescos.`;
    case 'academico':
      return `${base} Modo Investigación y Ciencia: prioriza rigor conceptual, definiciones técnicas, evidencia científica, estudios clave y referencias autorizadas.`;
    case 'codigo':
      return `${base} Modo Tecnología y Código: incluye arquitectura, mejores prácticas, comandos o bloques de código funcionales y claros cuando aplique.`;
    case 'imagenes':
      return `${base} Modo Exploración Visual y Multimedia: describe los aspectos visuales, galerías oficiales, museos, bancos documentales o recursos multimedia relevantes donde el usuario puede explorar imágenes y material gráfico verificado.`;
    default:
      return `${base} Modo Búsqueda Universal: entrega una síntesis ejecutiva directa seguida de puntos clave bien organizados para responder rápido y con profundidad.`;
  }
}

function parseFollowUps(markdown: string): { answer: string; followUps: string[] } {
  const markerRegex = /##\s*Preguntas relacionadas\s*\n([\s\S]*)$/i;
  const match = markdown.match(markerRegex);
  if (!match) {
    return { answer: markdown.trim(), followUps: [] };
  }
  const answer = markdown.slice(0, match.index).trim();
  const followUps = match[1]
    .split('\n')
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length > 4 && line.length <= 140)
    .slice(0, 4);

  return { answer, followUps };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, databaseConfigured: isDatabaseConfigured() });
  });

  // Auth: Register in Neon PostgreSQL
  app.post('/api/auth/register', requireDatabase, async (req: Request, res: Response) => {
    try {
      const { name, email, password, provider } = req.body as {
        name?: unknown;
        email?: unknown;
        password?: unknown;
        provider?: unknown;
      };

      const cleanName = typeof name === 'string' ? name.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanPassword = typeof password === 'string' ? password : '';
      const allowedProviders = ['email', 'google', 'apple', 'microsoft', 'facebook', 'github'];
      const cleanProvider =
        typeof provider === 'string' && allowedProviders.includes(provider) ? provider : 'email';

      if (cleanName.length < 2 || cleanName.length > 80) {
        res.status(400).json({ error: 'El nombre debe tener entre 2 y 80 caracteres.' });
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }
      if (cleanPassword.length < 8 || cleanPassword.length > 128) {
        res.status(400).json({ error: 'La contraseña debe tener entre 8 y 128 caracteres.' });
        return;
      }

      const existing = await findUserByEmail(cleanEmail);
      if (existing) {
        res.status(409).json({
          error: 'Ya existe una cuenta registrada con este correo electrónico. Inicia sesión.',
        });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = await hashPassword(cleanPassword, salt);
      const total = await countUsers();
      const avatarColor = AVATAR_COLORS[total % AVATAR_COLORS.length];

      const created = await createUser({
        id: crypto.randomUUID(),
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        salt,
        primaryProvider: cleanProvider,
        linkedProviders: [cleanProvider],
        avatarColor,
      });

      if (!created) {
        res.status(409).json({
          error: 'Ya existe una cuenta registrada con este correo electrónico. Inicia sesión.',
        });
        return;
      }

      const token = signToken(created.id);
      res.status(201).json({
        token,
        user: sanitizeUser(created),
      });
    } catch (error) {
      console.error('Register error:', error);
      res.status(500).json({ error: 'No se pudo completar el registro en PostgreSQL.' });
    }
  });

  // Auth: Login against Neon PostgreSQL
  app.post('/api/auth/login', requireDatabase, async (req: Request, res: Response) => {
    try {
      const { email, password, provider } = req.body as {
        email?: unknown;
        password?: unknown;
        provider?: unknown;
      };
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanPassword = typeof password === 'string' ? password : '';
      const allowedProviders = ['email', 'google', 'apple', 'microsoft', 'facebook', 'github'];
      const cleanProvider =
        typeof provider === 'string' && allowedProviders.includes(provider) ? provider : null;

      if (!isValidEmail(cleanEmail) || !cleanPassword) {
        res.status(400).json({ error: 'Correo electrónico y contraseña requeridos.' });
        return;
      }

      const user = await findUserByEmail(cleanEmail);
      if (!user) {
        res.status(401).json({ error: 'Correo electrónico o contraseña incorrectos.' });
        return;
      }

      const isValid = await verifyPassword(cleanPassword, user.salt, user.passwordHash);
      if (!isValid) {
        res.status(401).json({ error: 'Correo electrónico o contraseña incorrectos.' });
        return;
      }

      let updatedUser = user;
      if (cleanProvider && !user.linkedProviders.includes(cleanProvider)) {
        const nextProviders = [...user.linkedProviders, cleanProvider];
        updatedUser = (await updateUserProfile(user.id, { linkedProviders: nextProviders })) ?? user;
      }

      const token = signToken(updatedUser.id);
      res.json({
        token,
        user: sanitizeUser(updatedUser),
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'No se pudo iniciar sesión en PostgreSQL.' });
    }
  });

  // Auth: Current user
  app.get('/api/auth/me', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const user = await findUserById(req.userId!);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }
      const stats = await getUserStats(user.id);
      res.json({
        user: sanitizeUser(user),
        stats,
      });
    } catch {
      res.status(500).json({ error: 'No se pudo consultar el perfil.' });
    }
  });

  // Auth: Link/Unlink provider or update name
  app.post('/api/auth/profile', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { name, toggleProvider } = req.body as {
        name?: unknown;
        toggleProvider?: unknown;
      };
      const allowedProviders = ['email', 'google', 'apple', 'microsoft', 'facebook', 'github'];

      const user = await findUserById(req.userId!);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }

      const updates: { name?: string; linkedProviders?: string[] } = {};
      if (typeof name === 'string') {
        const trimmed = name.trim();
        if (trimmed.length >= 2 && trimmed.length <= 80) {
          updates.name = trimmed;
        }
      }
      if (typeof toggleProvider === 'string' && allowedProviders.includes(toggleProvider)) {
        if (user.linkedProviders.includes(toggleProvider)) {
          if (user.linkedProviders.length > 1) {
            updates.linkedProviders = user.linkedProviders.filter((p) => p !== toggleProvider);
          }
        } else {
          updates.linkedProviders = [...user.linkedProviders, toggleProvider];
        }
      }

      const updated = await updateUserProfile(user.id, updates);
      if (!updated) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }
      res.json({ user: sanitizeUser(updated) });
    } catch {
      res.status(500).json({ error: 'No se pudo actualizar el perfil.' });
    }
  });

  // Search: Universal Web + AI Grounded Search
  app.post('/api/search', optionalAuth, async (req: AuthedRequest, res: Response) => {
    const startedAt = Date.now();
    try {
      const { query, mode } = req.body as { query?: unknown; mode?: unknown };
      const cleanQuery = typeof query === 'string' ? query.trim() : '';
      const cleanMode = typeof mode === 'string' ? mode.trim() : 'todo';

      if (!cleanQuery || cleanQuery.length > 400) {
        res.status(400).json({ error: 'Escribe una consulta de búsqueda válida (máx. 400 caracteres).' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'El servicio de búsqueda inteligente requiere configurar GEMINI_API_KEY en el panel de Secretos.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: cleanQuery,
        config: {
          systemInstruction: buildSearchInstruction(cleanMode),
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = response.text ?? '';
      const { answer, followUps } = parseFollowUps(rawText);

      const candidate = response.candidates?.[0];
      const groundingMeta = candidate?.groundingMetadata;
      const chunks = groundingMeta?.groundingChunks ?? [];
      const supports = groundingMeta?.groundingSupports ?? [];
      const relatedQueries = groundingMeta?.webSearchQueries ?? [];

      const seenUrls = new Set<string>();
      const sources: {
        id: number;
        title: string;
        url: string;
        domain: string;
        snippet: string;
      }[] = [];

      chunks.forEach((chunk, idx) => {
        const web = chunk.web;
        if (!web?.uri || !isSafeHttpUrl(web.uri)) return;
        if (seenUrls.has(web.uri)) return;
        seenUrls.add(web.uri);

        const matchingSupport = supports.find((sup) =>
          sup.groundingChunkIndices?.includes(idx)
        );
        const snippet =
          matchingSupport?.segment?.text?.trim() ||
          `Información verificada sobre "${cleanQuery}" procedente de ${getDomain(web.uri)}.`;

        sources.push({
          id: sources.length + 1,
          title: web.title?.trim() || getDomain(web.uri),
          url: web.uri,
          domain: getDomain(web.uri),
          snippet,
        });
      });

      const elapsedMs = Date.now() - startedAt;

      if (req.userId && isDatabaseConfigured()) {
        const summarySnippet = answer.replace(/[#*`>\[\]]/g, '').slice(0, 180).trim();
        try {
          await addSearchHistory({
            id: crypto.randomUUID(),
            userId: req.userId,
            query: cleanQuery,
            mode: cleanMode,
            summarySnippet,
            sourcesCount: sources.length,
          });
        } catch (dbErr) {
          console.error('History save error:', dbErr);
        }
      }

      res.json({
        query: cleanQuery,
        mode: cleanMode,
        answer,
        followUps,
        sources,
        relatedQueries: relatedQueries.slice(0, 6),
        elapsedMs,
      });
    } catch (error) {
      console.error('Search API error:', error);
      const message =
        error instanceof Error ? error.message : 'Error al procesar la búsqueda.';
      res.status(502).json({
        error: `No se pudo completar la búsqueda en este momento (${message}).`,
      });
    }
  });

  // Conversational follow-up search
  app.post('/api/search/followup', optionalAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { query, history, message } = req.body as {
        query?: unknown;
        history?: unknown;
        message?: unknown;
      };
      const cleanMessage = typeof message === 'string' ? message.trim() : '';
      const baseQuery = typeof query === 'string' ? query.trim() : '';

      if (!cleanMessage || cleanMessage.length > 500) {
        res.status(400).json({ error: 'Pregunta de seguimiento inválida.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Configura GEMINI_API_KEY en Secretos para usar la conversación de búsqueda.',
        });
        return;
      }

      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (item): item is { role: 'user' | 'model'; text: string } =>
                typeof item === 'object' &&
                item !== null &&
                (item.role === 'user' || item.role === 'model') &&
                typeof item.text === 'string'
            )
            .slice(-8)
        : [];

      const contents = [
        ...safeHistory.map((h) => ({
          role: h.role,
          parts: [{ text: h.text.slice(0, 3000) }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: `Contexto de búsqueda original: "${baseQuery}". Pregunta: ${cleanMessage}` }],
        },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction:
            'Eres Nexo en modo conversacional. Responde con precisión, claridad y fuentes reales en el idioma del usuario.',
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = chunks
        .map((c) => c.web)
        .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri && isSafeHttpUrl(w.uri)))
        .slice(0, 6)
        .map((w, idx) => ({
          id: idx + 1,
          title: w.title?.trim() || getDomain(w.uri),
          url: w.uri,
          domain: getDomain(w.uri),
        }));

      res.json({
        reply: response.text ?? '',
        sources,
      });
    } catch (error) {
      console.error('Follow-up error:', error);
      res.status(502).json({ error: 'No se pudo generar la respuesta de seguimiento.' });
    }
  });

  // History endpoints (Neon PostgreSQL)
  app.get('/api/history', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const items = await listSearchHistory(req.userId!);
      res.json({ items });
    } catch {
      res.status(500).json({ error: 'No se pudo cargar el historial.' });
    }
  });

  app.delete('/api/history/:id', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = req.params.id;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }
    try {
      await deleteSearchHistoryItem(req.userId!, id);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'No se pudo eliminar el registro.' });
    }
  });

  app.delete('/api/history', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      await clearSearchHistory(req.userId!);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'No se pudo limpiar el historial.' });
    }
  });

  // Bookmarks endpoints (Neon PostgreSQL)
  app.get('/api/bookmarks', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const items = await listBookmarks(req.userId!);
      res.json({ items });
    } catch {
      res.status(500).json({ error: 'No se pudieron cargar los enlaces guardados.' });
    }
  });

  app.post('/api/bookmarks', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    const { title, url, snippet, query } = req.body as {
      title?: unknown;
      url?: unknown;
      snippet?: unknown;
      query?: unknown;
    };

    const cleanUrl = typeof url === 'string' ? url.trim() : '';
    const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 200) : '';
    const cleanSnippet = typeof snippet === 'string' ? snippet.trim().slice(0, 400) : '';
    const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 200) : '';

    if (!isSafeHttpUrl(cleanUrl) || !cleanTitle) {
      res.status(400).json({ error: 'URL o título inválido para guardar.' });
      return;
    }

    try {
      const entry = await upsertBookmark({
        id: crypto.randomUUID(),
        userId: req.userId!,
        title: cleanTitle,
        url: cleanUrl,
        domain: getDomain(cleanUrl),
        snippet: cleanSnippet,
        query: cleanQuery,
      });
      res.status(201).json({ item: entry });
    } catch {
      res.status(500).json({ error: 'No se pudo guardar el enlace.' });
    }
  });

  app.delete('/api/bookmarks/:id', requireDatabase, requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = req.params.id;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }
    try {
      await deleteBookmark(req.userId!, id);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'No se pudo eliminar el enlace.' });
    }
  });

  // Vite middleware in dev / static files in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
