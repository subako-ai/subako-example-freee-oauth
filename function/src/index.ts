import { serve, tool } from "@subako-ai/function-sdk";
import { z } from "zod";

const FREEE = "https://api.freee.co.jp";

async function freee<T>(path: string, params: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
	const response = await fetch(`${FREEE}${path}?${new URLSearchParams(params)}`);
	if (!response.ok) {
		throw new Error(`freeeがエラーを返しました(${response.status}): ${await response.text()}`);
	}
	return schema.parse(await response.json());
}

const Company = z.object({ id: z.number(), display_name: z.string().nullable() });

const listCompanies = tool({
	name: "list_companies",
	description: "サインインした人が使えるfreeeの事業所を一覧します。",
	input: z.object({}),
	output: z.object({ companies: z.array(Company) }),
	run: () => freee("/api/1/companies", {}, z.object({ companies: z.array(Company) })),
});

const Deal = z.object({
	id: z.number(),
	issue_date: z.string(),
	due_date: z.string().nullable(),
	type: z.enum(["income", "expense"]),
	amount: z.number(),
	due_amount: z.number(),
	status: z.enum(["settled", "unsettled"]),
});

const listDeals = tool({
	name: "list_deals",
	description: "事業所の取引(収入と支出)を、発生日の新しい順に一覧します。",
	input: z.object({
		company_id: z.number().int().describe("list_companiesで得た事業所ID"),
		status: z.enum(["settled", "unsettled"]).optional().describe("決済済みか未決済かで絞る"),
		start_issue_date: z.iso.date().optional().describe("発生日の始まり(yyyy-mm-dd)"),
		end_issue_date: z.iso.date().optional().describe("発生日の終わり(yyyy-mm-dd)"),
		limit: z.number().int().min(1).max(100).default(20),
	}),
	output: z.object({ deals: z.array(Deal), total_count: z.number() }),
	run: async ({ company_id, status, start_issue_date, end_issue_date, limit }) => {
		const found = await freee(
			"/api/1/deals",
			{
				company_id: String(company_id),
				limit: String(limit),
				...(status && { status }),
				...(start_issue_date && { start_issue_date }),
				...(end_issue_date && { end_issue_date }),
			},
			z.object({ deals: z.array(Deal), meta: z.object({ total_count: z.number() }) }),
		);
		return { deals: found.deals, total_count: found.meta.total_count };
	},
});

serve([listCompanies, listDeals]);
