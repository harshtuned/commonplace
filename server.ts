import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

let cachedGeminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (cachedGeminiClient) return cachedGeminiClient;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  cachedGeminiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedGeminiClient;
}

const guidanceItemSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short, concrete 3-6 word heading for this principle or action.',
    },
    guidance: {
      type: Type.STRING,
      description: '1-2 concise, grounded sentences tailored to the journal entry.',
    },
  },
  required: ['title', 'guidance'],
};

const historicalParallelSchema = {
  type: Type.OBJECT,
  properties: {
    figureName: {
      type: Type.STRING,
      description: 'Full name of a real historical figure from world history.',
    },
    era: {
      type: Type.STRING,
      description: 'Concise era and place, e.g., "170 CE · Roman Empire" or "1859 · London".',
    },
    discipline: {
      type: Type.STRING,
      description: 'Primary vocation or role, e.g., "Naturalist & Author" or "Statesman & Orator".',
    },
    situation: {
      type: Type.STRING,
      description: '2 vivid, historically accurate sentences describing the analogous predicament or turning point they faced.',
    },
    howTheyDealtWithIt: {
      type: Type.STRING,
      description: '2-3 concrete sentences explaining the deliberate actions or shifts in perspective they used to navigate it, including the outcome.',
    },
    keyLesson: {
      type: Type.STRING,
      description: '1-2 crisp sentences distilling the enduring takeaway connecting their experience directly to the writer.',
    },
    quote: {
      type: Type.STRING,
      description: 'A real, accurately attributed quotation or documented maxim from this figure relevant to the episode (without surrounding quotation marks).',
    },
    quoteContext: {
      type: Type.STRING,
      description: 'Source work, letter, speech, or historical moment of the quote (e.g., "Letter to Lucilius, 64 CE").',
    },
  },
  required: [
    'figureName',
    'era',
    'discipline',
    'situation',
    'howTheyDealtWithIt',
    'keyLesson',
    'quote',
    'quoteContext',
  ],
};

const fullReflectionSchema = {
  type: Type.OBJECT,
  properties: {
    suggestedTitle: {
      type: Type.STRING,
      description: 'A refined 3-7 word editorial title capturing the essence of the journal entry.',
    },
    reflectionSummary: {
      type: Type.STRING,
      description: '1-2 thoughtful, empathetic sentences naming the core tension, emotion, or turning point in the journal entry.',
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          prompt: {
            type: Type.STRING,
            description: 'An open-ended, penetrating, non-cliché self-reflection question tailored specifically to the writer’s situation.',
          },
        },
        required: ['prompt'],
      },
      description: 'Exactly 4 distinct self-reflection questions moving from honest observation to values and next choices.',
    },
    historicalParallel: historicalParallelSchema,
    whatToDo: {
      type: Type.ARRAY,
      items: guidanceItemSchema,
      description: 'Exactly 3 practical, grounded steps the writer should take now, informed by the entry and historical precedent.',
    },
    whatNotToDo: {
      type: Type.ARRAY,
      items: guidanceItemSchema,
      description: 'Exactly 3 specific pitfalls, cognitive traps, or reactive mistakes to avoid.',
    },
  },
  required: [
    'suggestedTitle',
    'reflectionSummary',
    'questions',
    'historicalParallel',
    'whatToDo',
    'whatNotToDo',
  ],
};

const parallelOnlySchema = {
  type: Type.OBJECT,
  properties: {
    historicalParallel: historicalParallelSchema,
    whatToDo: {
      type: Type.ARRAY,
      items: guidanceItemSchema,
      description: 'Exactly 3 concise practical actions informed by this new historical precedent.',
    },
    whatNotToDo: {
      type: Type.ARRAY,
      items: guidanceItemSchema,
      description: 'Exactly 3 concise pitfalls to avoid informed by this new historical precedent.',
    },
  },
  required: ['historicalParallel', 'whatToDo', 'whatNotToDo'],
};

async function callGeminiWithRetry(
  prompt: string,
  systemInstruction: string,
  schema: Record<string, unknown>,
  maxRetries = 2
): Promise<string> {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: schema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });
      const text = response.text;
      if (!text || !text.trim()) {
        throw new Error('Model returned an empty response.');
      }
      return text.trim();
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      // Do not retry auth, invalid key, or bad request errors
      if (
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('400') ||
        message.includes('403') ||
        message.includes('404')
      ) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/reflect', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        content?: unknown;
        title?: unknown;
        mood?: unknown;
        mode?: unknown;
        excludeFigures?: unknown;
      };

      const content = typeof body.content === 'string' ? body.content.trim() : '';
      if (!content || content.length < 10) {
        res.status(400).json({
          error: 'Please write at least a sentence or two before generating a reflection brief.',
        });
        return;
      }

      if (content.length > 12000) {
        res.status(400).json({
          error: 'Journal entry exceeds the maximum length of 12,000 characters.',
        });
        return;
      }

      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
      const mood = typeof body.mood === 'string' ? body.mood.trim().slice(0, 32) : '';
      const mode = body.mode === 'parallel' ? 'parallel' : 'full';
      const excludeFigures = Array.isArray(body.excludeFigures)
        ? body.excludeFigures
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 12)
            .map((s) => s.trim())
        : [];

      const systemInstruction = [
        'You are the curatorial editor of Commonplace, a thoughtful historical reflection journal.',
        'Your voice is warm, clear, discerning, and grounded in real world history—never preachy, never generic therapy jargon, and never fabricated.',
        'Draw from broad world history across eras, continents, and vocations: thinkers, scientists, statesmen, artists, writers, inventors, explorers, reformers, and builders (e.g., Marie Curie, Frederick Douglass, Marcus Aurelius, Ada Lovelace, Charles Darwin, Hildegard of Bingen, Abraham Lincoln, Murasaki Shikibu, Nikola Tesla, Eleanor Roosevelt, Ibn Khaldun, Frida Kahlo, Benjamin Franklin, Florence Nightingale, Nelson Mandela, Katherine Johnson, Michel de Montaigne, Wang Yangming, etc.).',
        'Avoid defaulting repeatedly to the exact same figure unless truly unmatched; match the emotional and strategic nuance of the user’s specific predicament.',
        'Every historical episode and quotation must be historically authentic and accurately attributed. Never invent fake quotes.',
        'Keep all fields crisp, readable, and directly connected to the specific details in the writer’s journal entry.',
      ].join(' ');

      const promptParts = [
        title ? `Entry Title: ${title}` : 'Entry Title: (Untitled)',
        mood ? `Writer’s Stated Context: ${mood}` : '',
        excludeFigures.length > 0
          ? `Previously Explored Figures (MUST choose a genuinely different historical figure from a different era or discipline): ${excludeFigures.join(', ')}`
          : '',
        `Journal Entry:\n"""\n${content}\n"""`,
        mode === 'parallel'
          ? 'Surface a fresh, distinct historical parallel from world history for this entry, explaining the similar predicament, how the person dealt with it, and tailored What To Do and What Not To Do guidance.'
          : 'Analyze this journal entry and produce: (1) a concise reflection summary, (2) 4 insightful self-reflection questions directly tied to the writer’s words, (3) a real parallel from broad world history showing a similar situation and how that person dealt with it, (4) 3-4 clear, actionable steps for What To Do, and (5) 3-4 concrete pitfalls for What Not To Do.',
      ].filter(Boolean);

      const rawJson = await callGeminiWithRetry(
        promptParts.join('\n\n'),
        systemInstruction,
        mode === 'parallel' ? parallelOnlySchema : fullReflectionSchema
      );

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        res.status(502).json({
          error: 'The reflection response could not be parsed cleanly. Please try again.',
        });
        return;
      }

      res.json(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected server error.';
      console.error('Reflection API error:', message);

      if (message.includes('GEMINI_API_KEY is not configured')) {
        res.status(500).json({
          error: 'Gemini API key is not configured. Please check your Settings > Secrets panel.',
        });
        return;
      }
      if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'Your Gemini API key could not be verified. Please check it in the Settings > Secrets panel.',
        });
        return;
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Reflection quota is temporarily reached. Please wait a moment and try again.',
        });
        return;
      }

      res.status(500).json({
        error: 'Unable to generate a reflection right now. Please try again.',
      });
    }
  });

  const matchResponseSchema = {
    type: Type.OBJECT,
    properties: {
      matches: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            entryId: {
              type: Type.STRING,
              description: 'Exact ID of the matched candidate entry from the provided list.',
            },
            sharedTheme: {
              type: Type.STRING,
              description: 'Concise 2-5 word theme capturing what connects the two entries (e.g., "Leaving a familiar path").',
            },
            connection: {
              type: Type.STRING,
              description: '1 warm, grounded sentence explaining why this writer’s entry resonates with the current writer’s entry.',
            },
          },
          required: ['entryId', 'sharedTheme', 'connection'],
        },
        description: 'Up to 3 genuinely resonant community entries, ordered from strongest match to weakest. Return an empty array if no candidate shares a meaningful connection.',
      },
    },
    required: ['matches'],
  };

  app.post('/api/match', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        entry?: { title?: unknown; content?: unknown; mood?: unknown };
        candidates?: Array<{
          id?: unknown;
          title?: unknown;
          excerpt?: unknown;
          mood?: unknown;
          historicalFigureName?: unknown;
        }>;
      };

      const entryContent =
        typeof body.entry?.content === 'string' ? body.entry.content.trim().slice(0, 4000) : '';
      if (entryContent.length < 10) {
        res.json({ matches: [] });
        return;
      }

      const rawCandidates = Array.isArray(body.candidates) ? body.candidates : [];
      const candidates = rawCandidates
        .slice(0, 30)
        .map((c) => ({
          id: typeof c.id === 'string' ? c.id.trim() : '',
          title: typeof c.title === 'string' ? c.title.trim().slice(0, 120) : '',
          excerpt: typeof c.excerpt === 'string' ? c.excerpt.trim().slice(0, 420) : '',
          mood: typeof c.mood === 'string' ? c.mood.trim().slice(0, 32) : '',
          historicalFigureName:
            typeof c.historicalFigureName === 'string' ? c.historicalFigureName.trim().slice(0, 80) : '',
        }))
        .filter((c) => c.id.length > 0 && c.excerpt.length >= 10);

      if (candidates.length === 0) {
        res.json({ matches: [] });
        return;
      }

      const validIds = new Set(candidates.map((c) => c.id));
      const entryTitle =
        typeof body.entry?.title === 'string' ? body.entry.title.trim().slice(0, 160) : '';
      const entryMood =
        typeof body.entry?.mood === 'string' ? body.entry.mood.trim().slice(0, 32) : '';

      const systemInstruction = [
        'You are the curatorial librarian of Commonplace, matching a writer’s journal entry with genuinely kindred entries shared by other community writers.',
        'Look beneath surface keywords for shared human dilemmas, emotional turning points, inner tensions, or life transitions.',
        'Select at most 3 entries that truly resonate with the writer’s entry. If fewer than 3 (or none) feel genuinely related, return only the genuine matches.',
        'Use ONLY exact entryId values from the provided candidate list. Never invent IDs.',
      ].join(' ');

      const candidateBlock = candidates
        .map(
          (c, i) =>
            `[${i + 1}] id: ${c.id}\nTitle: ${c.title || 'Untitled'}\nContext: ${c.mood || 'General'}${c.historicalFigureName ? ` · Parallel: ${c.historicalFigureName}` : ''}\nExcerpt: ${c.excerpt}`
        )
        .join('\n\n');

      const prompt = [
        `Writer’s Current Entry:`,
        entryTitle ? `Title: ${entryTitle}` : '',
        entryMood ? `Context: ${entryMood}` : '',
        `Content:\n"""\n${entryContent}\n"""`,
        `Community Candidate Entries:\n\n${candidateBlock}`,
        'Return the top 1 to 3 genuinely resonant matches with a concise sharedTheme and a warm 1-sentence connection.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const rawJson = await callGeminiWithRetry(prompt, systemInstruction, matchResponseSchema, 1);

      let parsed: { matches?: Array<{ entryId?: unknown; sharedTheme?: unknown; connection?: unknown }> };
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        res.json({ matches: [] });
        return;
      }

      const seen = new Set<string>();
      const cleaned = (Array.isArray(parsed.matches) ? parsed.matches : [])
        .map((m) => ({
          entryId: typeof m.entryId === 'string' ? m.entryId.trim() : '',
          sharedTheme: typeof m.sharedTheme === 'string' ? m.sharedTheme.trim().slice(0, 80) : '',
          connection: typeof m.connection === 'string' ? m.connection.trim().slice(0, 260) : '',
        }))
        .filter((m) => {
          if (!m.entryId || !validIds.has(m.entryId) || seen.has(m.entryId) || !m.connection) {
            return false;
          }
          seen.add(m.entryId);
          return true;
        })
        .slice(0, 3);

      res.json({ matches: cleaned });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected matching error.';
      console.error('Kindred Match API error:', message);
      res.status(500).json({
        error: 'Unable to find kindred entries right now.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Commonplace server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Commonplace server:', err);
  process.exit(1);
});
