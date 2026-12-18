import { subscribe } from './database.js'
import { operation } from './operations.js'
import { query } from './query.js'
import { identities } from './seed.js'

function channel() {
  const callbacks = new Map()
  let off
  const api = {
    on(event, filter, fn) {
      callbacks.set(filter.table === 'staff_directory' ? 'staff_members' : filter.table, fn)
      return api
    },
    subscribe(status) {
      off = subscribe(({ tables }) => {
        if (tables) for (const fn of new Set(tables.map((k) => callbacks.get(k)).filter(Boolean))) fn()
      })
      status?.('SUBSCRIBED')
      return api
    },
    unsubscribe() {
      off?.()
      return Promise.resolve('ok')
    },
  }
  return api
}

// Preview identities have no relationship to production accounts. They only
// resolve against the local profiles, shops and staff_members tables.
export function createDemoClient(role, epoch) {
  const user = {
    id: identities[role],
    email:
      role === 'public'
        ? 'guest0@example.invalid'
        : role + Number(identities[role].slice(-4)) + '@example.invalid',
    user_metadata: { account_type: role === 'public' ? 'customer' : role },
  }
  const session = { user, access_token: 'local-preview-' + role, expires_at: 4102444800 }
  const unavailable = async () => ({
    data: {},
    error: new Error('Account credentials are disabled in CRM Preview.'),
  })
  const client = {
    from: (table) => query(table, epoch, role),
    channel,
    removeChannel: (c) => c.unsubscribe(),
    schema: () => client,
    async rpc(name, args = {}) {
      try {
        return { data: await operation(name, args, epoch, role), error: null }
      } catch (error) {
        return { data: null, error }
      }
    },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      getUser: async () => ({ data: { user }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => {
        window.parent.postMessage('applepai:close-preview', window.location.origin)
        return { error: null }
      },
      signInWithPassword: unavailable,
      signUp: unavailable,
      verifyOtp: unavailable,
      resend: unavailable,
      resetPasswordForEmail: unavailable,
      updateUser: unavailable,
      setSession: unavailable,
    },
  }
  return client
}
