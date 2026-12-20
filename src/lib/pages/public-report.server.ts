import { workersEnv } from '../runtime';

/** A report starts in the visitor's mail app. No message is sent by Cotidal. */
export function publicReportHref(destination: unknown, origin: string, publicPath: string): string | null {
  if (typeof destination !== 'string' || !/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(destination)) return null;
  const target = new URL(publicPath, origin);
  if (target.origin !== origin || !/^\/(p|v|drinks)\/[^/]+\/?$/.test(target.pathname)) return null;
  // Never send comparison, signed-in state, bar-space content, or the incoming referrer.
  const params = new URLSearchParams({ subject: 'Cotidal public content report', body: `${target.origin}${target.pathname}\n\n` });
  return `mailto:${destination}?${params.toString().replace(/\+/g, '%20')}`;
}

/** Unset in deploy configuration until Brad supplies the report destination and owner. */
export async function publicReportLink(origin: string, path: string): Promise<string | null> {
  const env = await workersEnv();
  return publicReportHref(env?.COTIDAL_PUBLIC_REPORT_EMAIL ?? process.env.COTIDAL_PUBLIC_REPORT_EMAIL, origin, path);
}
