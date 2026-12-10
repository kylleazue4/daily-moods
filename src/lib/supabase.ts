/* A small Supabase client (auth, REST, RPC, storage) with no extra packages.
   Each portal has its own saved session, so a customer and an employee can both be signed in. */
type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } };
type Options = {
  url: string;
  key: string;
  storageKey: string;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  fetch?: typeof fetch;
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function createClient({ url, key, storageKey, storage, fetch: send = (...a) => fetch(...a) }: Options) {
  const base = url.replace(/\/+$/, "");
  let refreshing: Promise<void> | undefined;

  const read = (): Session | undefined => {
    const raw = storage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as Session) : undefined;
  };
  const save = (data: Session & { expires_in?: number }) =>
    storage.setItem(storageKey, JSON.stringify({ ...data, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600) }));
  const clear = () => storage.removeItem(storageKey);

  async function request(path: string, init: { method?: string; body?: unknown; token?: string; headers?: Record<string, string> } = {}) {
    const isFile = typeof Blob !== "undefined" && init.body instanceof Blob;
    let response: Response;
    try {
      response = await send(`${base}${path}`, {
        method: init.method ?? (init.body === undefined ? "GET" : "POST"),
        headers: {
          apikey: key,
          ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
          ...(isFile ? {} : { "Content-Type": "application/json" }),
          ...init.headers,
        },
        body: init.body === undefined ? undefined : isFile ? (init.body as Blob) : JSON.stringify(init.body),
      });
    } catch {
      throw new ApiError("Could not reach the server. Check your connection and try again.", 0);
    }
    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      // A proxy or outage can answer with an HTML page instead of JSON.
      throw new ApiError(
        response.ok ? "The server sent an unexpected reply. Please try again." : `The server had a problem (${response.status}). Please try again.`,
        response.status,
      );
    }
    if (!response.ok)
      throw new ApiError(data?.msg || data?.message || data?.error_description || data?.error || "The request failed.", response.status);
    return data;
  }

  async function token(): Promise<string | undefined> {
    const session = read();
    if (!session) return undefined;
    if (session.expires_at > Date.now() / 1000 + 60) return session.access_token;
    // Refresh tokens are single-use, so simultaneous requests share one refresh.
    refreshing ??= request("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: session.refresh_token } })
      .then(save)
      .catch((error) => {
        // Only a refusal ends the session; being offline or a server outage must not sign anyone out.
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) clear();
        else throw error;
      })
      .finally(() => (refreshing = undefined));
    await refreshing;
    return read()?.access_token;
  }

  const authed = async (path: string, init: Parameters<typeof request>[1] = {}) => request(path, { ...init, token: await token() });

  return {
    userId: () => read()?.user.id,

    async signIn(email: string, password: string) {
      save(await request("/auth/v1/token?grant_type=password", { body: { email: email.trim().toLowerCase(), password } }));
    },

    /** keepSession=false is used when an admin creates someone else's account. */
    async signUp(input: { email: string; password: string; name: string; phone: string }, keepSession: boolean) {
      const data = await request("/auth/v1/signup", {
        body: { email: input.email.trim().toLowerCase(), password: input.password, data: { name: input.name.trim(), phone: input.phone.trim() } },
      });
      const user = data.user ?? data;
      // With email confirmation on, Supabase hides "already registered" behind an empty identity list.
      if (user.identities && !user.identities.length) throw new ApiError("That email is already in use.", 400);
      const signedIn = Boolean(data.access_token);
      if (signedIn && keepSession) save(data);
      return { id: user.id as string, signedIn };
    },

    async signOut() {
      const current = read()?.access_token;
      clear();
      if (current) await request("/auth/v1/logout?scope=local", { method: "POST", token: current }).catch(() => undefined);
    },

    updateUser: (values: { email?: string; password?: string }) => authed("/auth/v1/user", { method: "PUT", body: values }),

    rest: <T = unknown>(path: string, init?: Parameters<typeof request>[1]) => authed(`/rest/v1/${path}`, init) as Promise<T>,

    rpc: <T = unknown>(name: string, args: object) => authed(`/rest/v1/rpc/${name}`, { body: args }) as Promise<T>,

    /** Reads every row; Supabase returns at most 1000 per request. */
    async all<T = unknown>(path: string): Promise<T[]> {
      const rows: T[] = [];
      for (;;) {
        const page: T[] = await authed(`/rest/v1/${path}${path.includes("?") ? "&" : "?"}limit=1000&offset=${rows.length}`);
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    },

    /** Private delivery photos: only people allowed by the storage policies can read them. */
    async uploadProof(path: string, file: Blob) {
      await authed(`/storage/v1/object/proofs/${path}`, { body: file, headers: { "Content-Type": file.type } });
      return path;
    },
    async downloadProof(path: string): Promise<Blob> {
      const response = await send(`${base}/storage/v1/object/authenticated/proofs/${path}`, {
        headers: { apikey: key, Authorization: `Bearer ${await token()}` },
      });
      if (!response.ok) throw new ApiError("The photo could not be loaded.", response.status);
      return response.blob();
    },

    async upload(path: string, file: Blob) {
      await authed(`/storage/v1/object/photos/${path}`, { body: file, headers: { "Content-Type": file.type } });
      return `${base}/storage/v1/object/public/photos/${path}`;
    },
  };
}
export type Client = ReturnType<typeof createClient>;
