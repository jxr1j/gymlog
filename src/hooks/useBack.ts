import { useNavigate } from 'react-router';

/**
 * Goes back in the app's history, or to `fallback` when the page was opened
 * directly (deep link, restored PWA) so "back" never leaves the app.
 */
export function useBack(fallback = '/'): () => void {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}

/** Parent route used when there is no in-app history to go back to. */
export function parentPath(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'routines' || parts[0] === 'split') return '/';
  if (parts[0] === 'settings') return parts.length > 1 ? '/settings' : '/';
  if (parts[0] === 'nutrition') return '/nutrition';
  return parts.length > 1 ? `/${parts.slice(0, -1).join('/')}` : '/';
}
