# Subako Example: freee with OAuth

A [Subako](https://subako.ai) agent that reads freee会計 through a Function, where the freee token reaches neither the model, the Function's code, nor the app's code. A person signs in to freee once; Subako keeps the token in a Vault and attaches it to the Function's requests.

## What's inside

| Directory | What it is |
| --- | --- |
| [`function/`](function/) | A Function with two read-only tools, `list_companies` and `list_my_expense_applications`. It calls `fetch` with no credential. |
| [`app/server/`](app/server/main.ts) | A backend holding the Workspace API key: it starts and completes the freee connection, creates Sessions, and mints session tokens. |
| [`app/src/`](app/src/main.tsx) | A React page: a "freeeと連携" button, then a chat with the agent. |

## Requirements

- Node.js 22 or later
- [Subako CLI](https://github.com/subako-ai/subako-cli)
- A freee会計 account on a plan with expense claims (経費精算): ベーシック or higher for a company, プレミアム for a sole proprietor
- An application created at [freee アプリストア](https://app.secure.freee.co.jp/developers/applications)

## 1. Try it in the console

No app code is needed for this part.

1. **Upload the Function.**

   ```sh
   cd function
   npm install
   npm run build && npm run pack
   subako function create freee.tar.gz
   ```

2. **Register freee as an OAuth client.** In the console, open "OAuth client" and choose "OAuth client を登録":

   | Field | Value |
   | --- | --- |
   | Authorization endpoint | `https://accounts.secure.freee.co.jp/public_api/authorize` |
   | Token endpoint | `https://accounts.secure.freee.co.jp/public_api/token` |
   | Client ID / Client secret | From your freee application |
   | Client authentication | リクエストの Body で client secret を送る |

   Register the "Redirect URI" the page shows as the callback URL of your freee application.

3. **Sign in.** Create a Vault, choose "Credential を追加", keep "OAuth でサインイン", set "サインインの対象" to "HTTP API" and Origin to `https://api.freee.co.jp`, pick the OAuth client, and choose "サインインに進む". Sign in at freee and allow access. The console never shows the token.

4. **Create the Agent.** Add the `freee` Function with:

   | Setting | Value |
   | --- | --- |
   | ネットワーク | 許可した Host のみ: `api.freee.co.jp` |
   | Credential | `https://api.freee.co.jp` |

5. **Run it.** Start a Session with the Vault and ask, for example, "自分が今月出した経費申請は、いまどうなっている？".

`list_my_expense_applications` asks freee who signed in and always filters by that person's ID. The ID is not a tool input, so the model cannot ask for someone else's claims.

## 2. Run it from your own app

The app does what the console did, with the SDK: `vaults.startOAuth` and `vaults.completeOAuth` on the server, and `@subako-ai/react` on the page. Each user gets a Vault of their own, found by `external_id`.

1. Add `http://localhost:5173/api/freee/callback` as a callback URL of your freee application.
2. In the Agent's CORS setting, allow `http://localhost:5173`.
3. Create an API key for the Workspace, then:

   ```sh
   cd app
   npm install
   cp .env.sample .env   # fill in the API key, the Agent ID, and the OAuth client ID
   npm run server        # the backend, on 127.0.0.1:9800
   npm run dev           # the page, on http://localhost:5173
   ```

4. Open `http://localhost:5173`, choose "freeeと連携", sign in at freee, and ask the agent about your expense claims.

The example has one fixed user (`demo-user` in `app/server/main.ts`). A real service takes the user from its own sign-in.

## Where the token is

| Who | What it holds |
| --- | --- |
| The model | Tool names, arguments and results |
| The Function | The request it sends and the response it reads; Subako adds `authorization` outside the Wasm module |
| The app's server | The Workspace API key, and the `state` and `code` freee sends back; the SDK has no call that returns the token |
| The page | A session token for one Session |
| Subako's Vault | The freee access token and refresh token, encrypted |

A Function reads what the API answers, so an API that echoes its credential in a response would show it to the Function.
