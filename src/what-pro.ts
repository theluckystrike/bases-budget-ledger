import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildBudgetLedgerReport, type BudgetLedgerNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_LEDGER: BudgetLedgerNote[] = [
	{
		path: 'Finance/2026-12-Stripe-Payout.md',
		title: 'Stripe Payout',
		folder: 'Finance',
		tags: ['ledger'],
		properties: {
			date: '2026-12-01',
			amount: 4200,
			currency: 'USD',
			category: 'Revenue',
			type: 'income',
			vendor: 'Stripe',
			tax_deductible: false,
			recurring: 'none',
		},
	},
	{
		path: 'Finance/2026-12-Cloud-Server.md',
		title: 'Cloud Server',
		folder: 'Finance',
		tags: ['ledger'],
		properties: {
			date: '2026-12-02',
			amount: 140,
			currency: 'EUR',
			category: 'Cloud',
			type: 'expense',
			vendor: 'Hetzner',
			tax_deductible: true,
			recurring: 'monthly',
		},
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'large-ledger-scans': (el) => {
		demoText(
			el,
			'Track full-year personal and indie-business ledgers without hitting scan limits.',
			'Free limit: 150 entries | Pro limit: 5,000 entries',
		);
	},
	'monthly-rollup': (el) => {
		const report = buildBudgetLedgerReport({
			records: SAMPLE_LEDGER,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		const lines = report.monthlyRollups.map(
			(m) =>
				`${m.month}: income=$${m.income.toFixed(2)} expense=$${m.expense.toFixed(2)} net=$${m.net.toFixed(2)} tax=$${m.taxDeductible.toFixed(2)}`,
		);
		demoText(el, 'Multi-month cashflow and tax-deductible rollup.', lines.join('\n'));
	},
	'tax-csv-export': (el) => {
		const report = buildBudgetLedgerReport({
			records: SAMPLE_LEDGER,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		demoText(el, 'Tax-ready RFC-4180 CSV snapshot for accountants.', report.taxCsvContent);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
