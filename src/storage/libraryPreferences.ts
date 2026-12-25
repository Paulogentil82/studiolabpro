import { LibraryPreferences } from '../types/studio';

const STORAGE_KEY = 'slp_library_prefs_v1';
const MAX_RECENTS = 16;

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as unknown as { localStorage?: Storage }).localStorage || null;
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

export function sanitizeTemplateIdList(list: unknown, maxItems = 100): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function loadLibraryPreferences(): LibraryPreferences {
  const storage = safeGetStorage();
  if (!storage) {
    return { favoriteTemplates: [], recentTemplates: [] };
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { favoriteTemplates: [], recentTemplates: [] };
    const parsed = JSON.parse(raw) as Partial<LibraryPreferences>;
    return {
      favoriteTemplates: sanitizeTemplateIdList(parsed?.favoriteTemplates, 100),
      recentTemplates: sanitizeTemplateIdList(parsed?.recentTemplates, MAX_RECENTS),
    };
  } catch {
    return { favoriteTemplates: [], recentTemplates: [] };
  }
}

export function saveLibraryPreferences(prefs: LibraryPreferences): LibraryPreferences {
  const clean: LibraryPreferences = {
    favoriteTemplates: sanitizeTemplateIdList(prefs.favoriteTemplates, 100),
    recentTemplates: sanitizeTemplateIdList(prefs.recentTemplates, MAX_RECENTS),
  };
  const storage = safeGetStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore quota/private-mode errors
    }
  }
  return clean;
}

export function toggleFavoriteTemplate(id: string): LibraryPreferences {
  const current = loadLibraryPreferences();
  const exists = current.favoriteTemplates.includes(id);
  const nextFavs = exists
    ? current.favoriteTemplates.filter((item) => item !== id)
    : [id, ...current.favoriteTemplates];
  return saveLibraryPreferences({
    ...current,
    favoriteTemplates: nextFavs,
  });
}

export function recordRecentTemplate(id: string): LibraryPreferences {
  const current = loadLibraryPreferences();
  const nextRecents = [id, ...current.recentTemplates.filter((item) => item !== id)].slice(
    0,
    MAX_RECENTS
  );
  return saveLibraryPreferences({
    ...current,
    recentTemplates: nextRecents,
  });
}

export function mergeLibraryPreferences(
  incoming?: Partial<LibraryPreferences> | null,
  replace = false
): LibraryPreferences {
  if (!incoming) return loadLibraryPreferences();
  const incFavs = sanitizeTemplateIdList(incoming.favoriteTemplates, 100);
  const incRecents = sanitizeTemplateIdList(incoming.recentTemplates, MAX_RECENTS);
  if (replace) {
    return saveLibraryPreferences({
      favoriteTemplates: incFavs,
      recentTemplates: incRecents,
    });
  }
  const current = loadLibraryPreferences();
  return saveLibraryPreferences({
    favoriteTemplates: sanitizeTemplateIdList([...current.favoriteTemplates, ...incFavs], 100),
    recentTemplates: sanitizeTemplateIdList([...current.recentTemplates, ...incRecents], MAX_RECENTS),
  });
}
