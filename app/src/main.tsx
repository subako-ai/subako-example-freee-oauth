import { SubakoChat } from "@subako-ai/assistant-ui";
import { SubakoProvider, useSession } from "@subako-ai/react";
import { SubakoSessionClient } from "@subako-ai/sdk";
import { type ReactNode, StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./main.css";

type Freee = "loading" | "not_connected" | "active" | "reconnect_required";

// The page holds session tokens only; the server keeps the API key.
const subako = new SubakoSessionClient({
	baseUrl: import.meta.env.VITE_SUBAKO_BASE_URL ?? "https://api.us.cloud.subako.ai",
	getToken: async (sessionId) => await (await fetch(`/api/session/${sessionId}/token`)).text(),
});

async function connect(): Promise<void> {
	const { url } = (await (await fetch("/api/freee/connect", { method: "POST" })).json()) as { url: string };
	window.location.assign(url);
}

function Chat({ sessionId }: { readonly sessionId: string }): ReactNode {
	const session = useSession(sessionId, { deltas: true });
	return <SubakoChat session={session} className="thread" />;
}

function App(): ReactNode {
	const [freee, setFreee] = useState<Freee>("loading");
	const [sessionId, setSessionId] = useState<string>();

	useEffect(() => {
		void (async () => {
			const { status } = (await (await fetch("/api/freee")).json()) as { status: Exclude<Freee, "loading"> };
			setFreee(status);
			if (status === "active") {
				const created = (await (await fetch("/api/session", { method: "POST" })).json()) as { sessionId: string };
				setSessionId(created.sessionId);
			}
		})();
	}, []);

	switch (freee) {
		case "loading":
			return null;
		case "not_connected":
			return <button onClick={() => void connect()}>freeeと連携</button>;
		case "reconnect_required":
			return <button onClick={() => void connect()}>freeeと再連携</button>;
		case "active":
			return sessionId ? <Chat sessionId={sessionId} /> : null;
		default:
			return freee satisfies never;
	}
}

const container = document.getElementById("root");
if (container === null) {
	throw new Error("the page has no #root to render into");
}
createRoot(container).render(
	<StrictMode>
		<SubakoProvider client={subako}>
			<main className="page">
				<h1>freee × Subako</h1>
				<App />
			</main>
		</SubakoProvider>
	</StrictMode>,
);
