// The example's backend. It holds the Workspace API key, so it listens on
// loopback only; the page reaches it through Vite's proxy.
import { serve } from "@hono/node-server";
import { ConflictError, SubakoClient } from "@subako-ai/sdk";
import { Hono } from "hono";

const FREEE_ORIGIN = "https://api.freee.co.jp";
const WEB_ORIGIN = "http://localhost:5173";
const REDIRECT_URI = `${WEB_ORIGIN}/api/freee/callback`;
// A real service takes this from its own sign-in. The example has one user.
const USER_ID = "demo-user";

function env(name: string): string {
	const value = process.env[name];
	if (!value) {
		throw new Error(`${name} is not set; copy .env.sample to .env and fill it in`);
	}
	return value;
}

const agentId = env("SUBAKO_AGENT_ID");
const oauthClientId = env("SUBAKO_OAUTH_CLIENT_ID");
const subako = new SubakoClient({ apiKey: env("SUBAKO_API_KEY"), baseUrl: env("SUBAKO_BASE_URL") });

/** The user's vault, found by the service's own user id and made on first use. */
async function vaultOf(userId: string): Promise<string> {
	const find = async () => (await subako.vaults.list({ external_id: userId })).items[0]?.id;
	const found = await find();
	if (found) {
		return found;
	}
	try {
		return (await subako.vaults.create({ display_name: userId, external_id: userId })).id;
	} catch (error) {
		const raced = error instanceof ConflictError ? await find() : undefined;
		if (!raced) {
			throw error;
		}
		return raced;
	}
}

const app = new Hono();

/** The user's freee credential, when the vault holds one. */
async function freeeCredential(vaultId: string) {
	const credentials = await subako.vaults.listCredentials(vaultId);
	return credentials.items.find(
		(credential) => credential.protocol === "http" && credential.origins.includes(FREEE_ORIGIN),
	);
}

app.get("/api/freee", async (c) => {
	const credential = await freeeCredential(await vaultOf(USER_ID));
	return c.json({ status: credential?.status ?? "not_connected" });
});

app.post("/api/freee/connect", async (c) => {
	const vaultId = await vaultOf(USER_ID);
	const credential = await freeeCredential(vaultId);
	const started = credential
		? await subako.vaults.reconnectOAuth(vaultId, credential.id, { redirect_uri: REDIRECT_URI })
		: await subako.vaults.startOAuth(vaultId, {
				protocol: "http",
				origins: [FREEE_ORIGIN],
				oauth_client_id: oauthClientId,
				display_name: "freee",
				redirect_uri: REDIRECT_URI,
			});
	if (!("authorization_url" in started)) {
		return c.json({ error: "the connection was already started; try again" }, 409);
	}
	return c.json({ url: started.authorization_url });
});

app.get("/api/freee/callback", async (c) => {
	const { state, code } = c.req.query();
	if (state && code) {
		await subako.vaults.completeOAuth(await vaultOf(USER_ID), { state, code });
	}
	return c.redirect(WEB_ORIGIN);
});

app.post("/api/session", async (c) => {
	const created = await subako.sessions.create({
		agent_id: agentId,
		vault_ids: [await vaultOf(USER_ID)],
		metadata: { user_id: USER_ID },
	});
	return c.json({ sessionId: created.id });
});

app.get("/api/session/:id/token", async (c) => {
	const session = await subako.sessions.get(c.req.param("id"));
	if (session.metadata["user_id"] !== USER_ID) {
		return c.text("not your session", 403);
	}
	const minted = await subako.sessions.mintToken(session.id);
	if (!("session_token" in minted)) {
		return c.text("no token was minted; try again", 503);
	}
	return c.text(minted.session_token);
});

serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 9800 });
