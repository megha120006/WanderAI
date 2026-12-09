import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '../types/database.ts';

const PLACEHOLDER_VALUES = new Set([
  '',
  'MY_SUPABASE_URL',
  'MY_SUPABASE_ANON_KEY',
  'YOUR_SUPABASE_URL',
  'YOUR_SUPABASE_ANON_KEY',
]);

function readEnvUrl(): string {
  const raw = import.meta.env.VITE_SUPABASE_URL;
  return typeof raw === 'string' ? raw.trim() : '';
}

function readEnvAnonKey(): string {
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (typeof anon === 'string' && anon.trim()) {
    return anon.trim();
  }
  const publishable = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return typeof publishable === 'string' ? publishable.trim() : '';
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSupabaseConfigured(): boolean {
  const url = readEnvUrl();
  const key = readEnvAnonKey();
  return (
    Boolean(url) &&
    Boolean(key) &&
    !PLACEHOLDER_VALUES.has(url) &&
    !PLACEHOLDER_VALUES.has(key) &&
    isValidHttpUrl(url)
  );
}

let cachedClient: SupabaseClient<SupabaseDatabase> | null = null;

/**
 * Returns a browser-safe Supabase client using only the public anon/publishable key.
 * Returns null if VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not yet configured,
 * allowing callers to handle unconfigured environments gracefully.
 */
export function getSupabaseClient(): SupabaseClient<SupabaseDatabase> | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  if (!cachedClient) {
    cachedClient = createClient<SupabaseDatabase>(readEnvUrl(), readEnvAnonKey(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }

  return cachedClient;
}
