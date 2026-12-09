import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "./supabase.ts";

type Call = { url: string; init: RequestInit };

function setup(replies: { status?: number; body?: unknown }[], saved?: object) {
  const calls: Call[] = [];
  const memory = new Map<string, string>(saved ? [["s", JSON.stringify(saved)]] : []);
  const client = createClient({
    url: "https://x.test",
    key: "anon",
    storageKey: "s",
    storage: {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => void memory.set(k, v),
      removeItem: (k) => void memory.delete(k),
    },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      const reply = replies.shift() ?? { body: [] };
      return new Response(reply.status === 204 ? null : JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
    },
  });
  return { client, calls, memory };
}
const header = (call: Call, name: string) => (call.init.headers as Record<string, string>)[name];
const future = () => Math.floor(Date.now() / 1000) + 3600;

test("signing in stores the session and later requests use its token", async () => {
  const { client, calls } = setup([{ body: { access_token: "a1", refresh_token: "r1", expires_in: 3600, user: { id: "u1", email: "a@b.c" } } }, { body: [] }]);
  await client.signIn("A@B.c ", "pw");
  assert.equal(client.userId(), "u1");
  await client.rest("products");
  assert.equal(calls[1].url, "https://x.test/rest/v1/products");
  assert.equal(header(calls[1], "Authorization"), "Bearer a1");
});

test("an expired session is refreshed once even when requests arrive together", async () => {
  const { client, calls } = setup(
    [{ body: { access_token: "new", refresh_token: "r2", expires_in: 3600, user: { id: "u1" } } }],
    { access_token: "old", refresh_token: "r1", expires_at: 1, user: { id: "u1" } },
  );
  await Promise.all([client.rest("a"), client.rest("b")]);
  assert.equal(calls.filter((c) => c.url.includes("refresh_token")).length, 1);
  assert.equal(header(calls[2], "Authorization"), "Bearer new");
});

test("a rejected refresh signs out; a network failure does not", async () => {
  const old = { access_token: "old", refresh_token: "r1", expires_at: 1, user: { id: "u1" } };
  const rejected = setup([{ status: 400, body: { error_description: "bad" } }], old);
  await rejected.client.rest("a");
  assert.equal(rejected.client.userId(), undefined);

  const offline = setup([{ status: 503, body: {} }], old);
  await assert.rejects(offline.client.rest("a"));
  assert.equal(offline.client.userId(), "u1");
});

test("database error messages reach the caller", async () => {
  const { client } = setup([{ status: 400, body: { message: "Not enough stock (Bun)." } }]);
  await assert.rejects(client.rpc("place_online_order", {}), /Not enough stock/);
});

test("empty replies are fine and long lists are read page by page", async () => {
  const page = Array.from({ length: 1000 }, (_, i) => i);
  const { client, calls } = setup([{ status: 204 }, { body: page }, { body: [1] }]);
  assert.equal(await client.rpc("x", {}), undefined);
  assert.equal((await client.all("orders?select=*")).length, 1001);
  assert.match(calls[2].url, /offset=1000/);
});

test("signing up returns the new id without replacing the current session", async () => {
  const current = { access_token: "admin", refresh_token: "r", expires_at: future(), user: { id: "boss" } };
  const { client } = setup([{ body: { id: "n1", identities: [{}] } }, { body: { id: "n2", identities: [] } }], current);
  const made = await client.signUp({ email: "n@x.test", password: "pw", name: "N", phone: "" }, false);
  assert.equal(made.id, "n1");
  assert.equal(client.userId(), "boss");
  await assert.rejects(client.signUp({ email: "n@x.test", password: "pw", name: "N", phone: "" }, false), /already/);
});

test("a network failure becomes a readable error", async () => {
  const client = createClient({
    url: "https://x.test", key: "anon", storageKey: "s",
    storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
    fetch: async () => { throw new TypeError("Failed to fetch"); },
  });
  await assert.rejects(() => client.rest("products"), (error: Error) => /could not reach the server/i.test(error.message));
});

test("an HTML error page from a proxy becomes a readable error", async () => {
  const client = createClient({
    url: "https://x.test", key: "anon", storageKey: "s",
    storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
    fetch: async () => new Response("<html>Bad gateway</html>", { status: 502 }),
  });
  await assert.rejects(() => client.rest("products"), (error: Error & { status?: number }) => error.status === 502 && /try again/i.test(error.message));
});

test("being offline while refreshing does not sign the person out", async () => {
  const memory = new Map<string, string>([["s", JSON.stringify({ access_token: "old", refresh_token: "r", expires_at: 1, user: { id: "u1" } })]]);
  const client = createClient({
    url: "https://x.test", key: "anon", storageKey: "s",
    storage: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v), removeItem: (k) => void memory.delete(k) },
    fetch: async () => { throw new TypeError("Failed to fetch"); },
  });
  await assert.rejects(() => client.rest("products"));
  assert.equal(client.userId(), "u1");
});
