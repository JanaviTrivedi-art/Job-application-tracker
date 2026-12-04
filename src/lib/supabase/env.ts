export const SUPABASE_SETUP_MESSAGE =
  "Supabase is not configured. Copy .env.example to .env.local, add your Supabase project URL and anon/publishable key, then restart the dev server.";

export function hasSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      anonKey &&
      !url.includes("YOUR_PROJECT_REF") &&
      !anonKey.includes("YOUR_SUPABASE_"),
  );
}

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!hasSupabaseConfig() || !url || !anonKey) {
    throw new Error(SUPABASE_SETUP_MESSAGE);
  }

  return { url, anonKey };
}
