import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'large-ledger-scans',
		line: 'Scan up to 5,000 ledger notes across your vault instead of the 150-entry free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.plugin.settings.maxEntries > FREE_MAX_ENTRIES && !isPro()) { proNotice(LARGE_LEDGER_PRO_LEAD); }',
		},
	},
	{
		id: 'monthly-rollup',
		line: 'Compare multi-month income, expenses, net savings rate, and tax-deductible totals side by side.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showMonthlyRollup && !isPro()) { proNotice(MONTHLY_ROLLUP_PRO_LEAD); }',
		},
	},
	{
		id: 'tax-csv-export',
		line: 'Export tax-ready RFC-4180 CSV ledgers and monthly Markdown rollups straight into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(TAX_CSV_EXPORT_PRO_LEAD); return; }',
		},
	},
];
