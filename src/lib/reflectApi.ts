import type { CommunityEntry, EntryMood, KindredMatch, ReflectionApiResponse } from '../types/journal';

export async function requestReflection(params: {
  content: string;
  title?: string;
  mood?: EntryMood;
  mode?: 'full' | 'parallel';
  excludeFigures?: string[];
}): Promise<ReflectionApiResponse> {
  const response = await fetch('/api/reflect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const payload = (await response.json().catch(() => ({}))) as { error?: string } & Partial<ReflectionApiResponse>;

  if (!response.ok) {
    throw new Error(payload.error || 'Could not generate a reflection brief right now.');
  }

  if (!payload.historicalParallel?.figureName) {
    throw new Error('The reflection returned incomplete historical details. Please try again.');
  }

  return payload as ReflectionApiResponse;
}

export async function requestKindredMatches(params: {
  entry: { title?: string; content: string; mood?: EntryMood };
  candidates: CommunityEntry[];
}): Promise<KindredMatch[]> {
  if (params.candidates.length === 0) return [];

  const candidateMap = new Map<string, CommunityEntry>();
  const compactCandidates = params.candidates.slice(0, 30).map((c) => {
    candidateMap.set(c.id, c);
    return {
      id: c.id,
      title: c.title,
      excerpt: c.content.slice(0, 420),
      mood: c.mood,
      historicalFigureName: c.historicalFigureName,
    };
  });

  const response = await fetch('/api/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entry: params.entry,
      candidates: compactCandidates,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    matches?: Array<{ entryId: string; sharedTheme: string; connection: string }>;
  };

  if (!response.ok) {
    throw new Error(payload.error || 'Unable to find kindred entries right now.');
  }

  const results: KindredMatch[] = [];
  for (const item of payload.matches ?? []) {
    const entry = candidateMap.get(item.entryId);
    if (entry) {
      results.push({
        entry,
        sharedTheme: item.sharedTheme || 'Shared Reflection',
        connection: item.connection,
      });
    }
  }
  return results;
}
