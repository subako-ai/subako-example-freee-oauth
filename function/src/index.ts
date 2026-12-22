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

const Me = z.object({ user: z.object({ id: z.number() }) });

const ExpenseApplication = z.object({
	id: z.number(),
	issue_date: z.string().nullable().describe("申請日"),
	title: z.string(),
	total_amount: z.number().optional().describe("合計金額(円)"),
	status: z
		.enum(["draft", "in_progress", "approved", "rejected", "feedback"])
		.describe("draft:下書き、in_progress:申請中、approved:承認済、rejected:却下、feedback:差戻し"),
	deal_status: z
		.enum(["settled", "unsettled"])
		.nullable()
		.describe("settled:精算済み、unsettled:精算待ち、null:承認前か、取引がない"),
});

const ExpenseApplications = z.object({ expense_applications: z.array(ExpenseApplication) });

const listMyExpenseApplications = tool({
	name: "list_my_expense_applications",
	description: "サインインした人が自分で出した経費申請を一覧します。ほかの人の申請は返しません。",
	input: z.object({
		company_id: z.number().int().describe("list_companiesで得た事業所ID"),
		start_issue_date: z.iso.date().optional().describe("申請日の始まり(yyyy-mm-dd)"),
		end_issue_date: z.iso.date().optional().describe("申請日の終わり(yyyy-mm-dd)"),
		limit: z.number().int().min(1).max(500).default(50).describe("件数の上限。返った件数と同じなら、続きがあるかもしれない"),
	}),
	output: ExpenseApplications,
	run: async ({ company_id, start_issue_date, end_issue_date, limit }) => {
		// freee can return other people's applications too, so the applicant is fixed here and is not an input the model can set.
		const { user } = await freee("/api/1/users/me", {}, Me);
		return await freee(
			"/api/1/expense_applications",
			{
				company_id: String(company_id),
				applicant_id: String(user.id),
				limit: String(limit),
				...(start_issue_date && { start_issue_date }),
				...(end_issue_date && { end_issue_date }),
			},
			ExpenseApplications,
		);
	},
});

serve([listCompanies, listMyExpenseApplications]);
