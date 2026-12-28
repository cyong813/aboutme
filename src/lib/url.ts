/** Prefixes an internal path with the folder the site is served from (/aboutme). */
export function withBase(path: string, base: string = import.meta.env.BASE_URL): string {
  if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(path)) {
    throw new Error(`withBase only accepts internal paths, got "${path}"`);
  }
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}
