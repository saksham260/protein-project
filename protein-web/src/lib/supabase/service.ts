import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase admin client using the service_role key for writing cached
 * live store prices (`location_prices` and `redirect_links`).
 * Returns null when service credentials are not configured yet.
 */
export function createServiceClient(): SupabaseClient | null {
  const supabaseUrl = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();

  if (
    !supabaseUrl ||
    !serviceKey ||
    supabaseUrl.includes("placeholder") ||
    supabaseUrl.includes("your-project") ||
    serviceKey.includes("placeholder") ||
    serviceKey.includes("your-service-role-key") ||
    serviceKey.length < 20
  ) {
    return null;
  }

  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
