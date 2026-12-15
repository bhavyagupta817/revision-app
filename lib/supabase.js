import { createClient } from "@supabase/supabase-js";

// supabase-js appends "/rest/v1/" itself, so strip it if the env var already
// includes it (e.g. https://<project>.supabase.co/rest/v1/).
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "")
  .trim()
  .replace(/\/rest\/v1\/?$/, "")
  .replace(/\/+$/, "");

const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
