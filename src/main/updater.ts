import type { UpdateInfo } from '../shared/types';

const RELEASES_LATEST_URL = 'https://api.github.com/repos/HappYDen-D/gpt-manager/releases/latest';

export function parseSemverTuple(raw: string): [number, number, number] | null {
  const clean = raw.trim().replace(/^v/i, '').split('-')[0];
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * Возвращает > 0 если `a > b`, < 0 если `a < b`, 0 если равны.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverTuple(a);
  const pb = parseSemverTuple(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

/**
 * Тихая одноразовая проверка последнего релиза на GitHub при запуске.
 * При отсутствии сети или совпадении версий возвращает null без ошибок и спама.
 */
export async function checkForGithubUpdate(currentVersion: string): Promise<UpdateInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(RELEASES_LATEST_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `GPT-Manager/${currentVersion}`,
      },
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      html_url?: string;
      draft?: boolean;
      prerelease?: boolean;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    if (!data || data.draft || data.prerelease || !data.tag_name) return null;

    const latestVersion = data.tag_name.replace(/^v/i, '').trim();
    if (compareSemver(latestVersion, currentVersion) <= 0) {
      return null;
    }

    const assets = Array.isArray(data.assets) ? data.assets : [];
    const portable = assets.find((a) => typeof a.name === 'string' && /portable\.exe$/i.test(a.name));
    const setup = assets.find((a) => typeof a.name === 'string' && /setup.*\.exe$/i.test(a.name));

    return {
      currentVersion,
      latestVersion,
      releaseName: data.name || `v${latestVersion}`,
      releaseUrl: data.html_url || `https://github.com/HappYDen-D/gpt-manager/releases/tag/v${latestVersion}`,
      portableUrl: portable?.browser_download_url ?? null,
      setupUrl: setup?.browser_download_url ?? null,
      publishedAt: data.published_at ?? null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
