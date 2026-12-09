import React, { useEffect, useSyncExternalStore } from 'react';

/**
 * Minimal client-side routing for a handful of static pages.
 * Netlify already serves index.html for every path (see netlify.toml).
 */

export type Route = '/' | '/method';

const KNOWN: Route[] = ['/', '/method'];

function currentRoute(): Route {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return (KNOWN as string[]).includes(path) ? (path as Route) : '/';
}

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener('popstate', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('popstate', cb);
  };
}

export function navigate(to: string) {
  const url = new URL(to, window.location.origin);
  const samePage = url.pathname === window.location.pathname;
  window.history.pushState({}, '', url.pathname + url.hash);
  if (samePage) {
    // Same page: just move to the anchor (or the top)
    const target = url.hash ? document.getElementById(url.hash.slice(1)) : null;
    if (target) target.scrollIntoView({ behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  listeners.forEach((cb) => cb());
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, currentRoute, () => '/');
}

/** After a route change, scroll to the #hash target if any, otherwise to the top. */
export function useScrollOnRouteChange(route: Route) {
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    requestAnimationFrame(() => {
      const target = hash ? document.getElementById(hash) : null;
      if (target) target.scrollIntoView();
      else window.scrollTo(0, 0);
    });
  }, [route]);
}

/** An <a> that navigates in-app on a plain left click, and behaves normally otherwise. */
export const Link: React.FC<React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }> = ({
  to,
  onClick,
  children,
  ...rest
}) => (
  <a
    href={to}
    onClick={(e) => {
      onClick?.(e);
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(to);
    }}
    {...rest}
  >
    {children}
  </a>
);
