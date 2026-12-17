import { createBrowserClient } from '@supabase/ssr';
export const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
export function client() {
  return createBrowserClient(url!, key!);
}
