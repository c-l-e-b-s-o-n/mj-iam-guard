import path from 'node:path';

/**
 * Áreas que exigem sessão válida. A checagem é feita antes do fastify-static,
 * então nenhum HTML, asset ou índice de busca é servido para visitantes.
 */
const PROTECTED_ROOTS = new Set(['/docs', '/simulator']);

/**
 * Normaliza o caminho bruto da requisição para evitar bypass por barras
 * duplicadas, percent-encoding ou segmentos `..`.
 */
export function normalizePathname(value) {
  const raw = String(value ?? '')
    .split('?')[0]
    .split('#')[0]
    .replaceAll('\\', '/');

  let decoded = raw;
  for (let pass = 0; pass < 3; pass += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      // Caminho inválido: mantém a forma atual e deixa o roteador responder.
      break;
    }
  }

  const absolute = decoded.startsWith('/') ? decoded : `/${decoded}`;
  return path.posix.normalize(absolute);
}

export function isProtectedPath(value) {
  const pathname = normalizePathname(value).toLowerCase();
  return [...PROTECTED_ROOTS].some(
    (root) => pathname === root || pathname.startsWith(`${root}/`),
  );
}

/**
 * Diferencia navegação de documento de requisição de asset. Documentos vão
 * para o login com `next`; assets recebem 401 para não vazar conteúdo.
 */
export function wantsHtml(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return false;

  const accept = String(request.headers?.accept ?? '');
  if (/text\/html|application\/xhtml\+xml/i.test(accept)) return true;

  const destination = String(request.headers?.['sec-fetch-dest'] ?? '').toLowerCase();
  if (destination === 'document' || destination === 'iframe') return true;

  const pathname = normalizePathname(request.url);
  if (pathname.endsWith('/')) return true;
  const lastSegment = pathname.split('/').pop() ?? '';
  return !lastSegment.includes('.');
}

export function loginRedirectUrl(value) {
  const raw = String(value ?? '/');
  const cleaned = raw.replaceAll('\\', '/').replace(/[\u0000-\u001F\u007F]/g, '');
  const absolute = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  const safe = `/${absolute.replace(/^\/+/, '')}`;
  return `/login.html?next=${encodeURIComponent(safe)}`;
}
