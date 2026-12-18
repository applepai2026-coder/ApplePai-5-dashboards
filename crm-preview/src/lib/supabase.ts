import type { SupabaseClient } from '@supabase/supabase-js'
import { getPortalAuthScope } from './portalAuthStorage'
import { createDemoClient } from '@/demo/client.js'
import { generation } from '@/demo/storage.js'

// Existing providers depend on the query interface. This preview never creates
// a network client or imports live environment configuration.
export const supabasePortalScope = getPortalAuthScope()
export const isSupabaseConfigured = true
export const supabase = createDemoClient(supabasePortalScope, generation()) as unknown as SupabaseClient
