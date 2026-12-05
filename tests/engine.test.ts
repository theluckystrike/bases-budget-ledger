import { describe, expect, it } from 'vitest';
import {
	buildBudgetLedgerReport,
	diffIsoDays,
	escapeCsvCell,
	formatLedgerEntryMarkdown,
	FREE_MAX_ENTRIES,
	normalizeIsoDate,
	parseBaseFilterYaml,
	parseBooleanFlag,
	parseCategoryCapsCsv,
	parseCurrencyRatesCsv,
	parseNumericAmount,
	parseRecurringCadence,
	projectNextDueDate,
	roundMoney,
	type BudgetLedgerNote,
} from '../src/engine';

function makeNote(
	id: string,
	props: Record<string, unknown>,
	folder = 'Finance',
	tags: string[] = ['ledger'],
): BudgetLedgerNote {
	return {
		path: `${folder}/${id}.md`,
		title: id,
		folder,
		tags,
		properties: props,
	};
}

describe('Bases Budget Ledger golden spec vectors', () => {
	it('Golden Vector 1: multi-currency conversion and category cap variance bars', () => {
		const records: BudgetLedgerNote[] = [
			makeNote('Cloud-EU', {
				date: '2026-12-01',
				amount: 200,
				currency: 'EUR',
				category: 'Cloud',
				type: 'expense',
				vendor: 'Hetzner',
				tax_deductible: true,
			}),
			makeNote('Cloud-US', {
				date: '2026-12-02',
				amount: 160,
				currency: 'USD',
				category: 'Cloud',
				type: 'expense',
				vendor: 'Cloudflare',
				tax_deductible: true,
			}),
			makeNote('Client-Invoice', {
				date: '2026-12-01',
				amount: 2000,
				currency: 'USD',
				category: 'Revenue',
				type: 'income',
				vendor: 'Acme Corp',
			}),
		];
		const report = buildBudgetLedgerReport({
			records,
			baseCurrency: 'USD',
			currencyRates: { USD: 1, EUR: 1.1 },
			categoryCaps: { Cloud: 350 },
			referenceDateIso: '2026-12-02',
		});
		// 200 EUR * 1.1 = 220 USD; + 160 USD = 380 USD > 350 cap
		expect(report.totalIncome).toBe(2000);
		expect(report.totalExpense).toBe(380);
		expect(report.netBalance).toBe(1620);
		expect(report.savingsRatePct).toBe(81);
		expect(report.taxDeductibleTotal).toBe(380);
		expect(report.overBudgetCount).toBe(1);
		const cloud = report.categories.find((c) => c.category === 'Cloud');
		expect(cloud?.spent).toBe(380);
		expect(cloud?.variance).toBe(-30);
		expect(cloud?.status).toBe('over');
		expect(cloud?.barWidthPct).toBe(100);
	});

	it('Golden Vector 2: Bases .base YAML filter with folder, tag, and month isolation', () => {
		const yaml = `
filters:
  and:
    - file.inFolder("Business/Ledger")
    - file.hasTag("expense")
month: 2026-12
base_currency: EUR
`;
		const records: BudgetLedgerNote[] = [
			makeNote(
				'Dec-Domain',
				{ date: '2026-12-05', amount: 50, currency: 'EUR', category: 'Software', type: 'expense' },
				'Business/Ledger',
				['expense'],
			),
			makeNote(
				'Nov-Domain',
				{ date: '2026-11-28', amount: 50, currency: 'EUR', category: 'Software', type: 'expense' },
				'Business/Ledger',
				['expense'],
			),
			makeNote(
				'Personal-Food',
				{ date: '2026-12-05', amount: 80, currency: 'EUR', category: 'Food', type: 'expense' },
				'Personal',
				['expense'],
			),
		];
		const report = buildBudgetLedgerReport({
			records,
			baseYaml: yaml,
			referenceDateIso: '2026-12-10',
		});
		expect(report.baseCurrency).toBe('EUR');
		expect(report.monthFilter).toBe('2026-12');
		expect(report.scannedEntries).toBe(1);
		expect(report.totalExpense).toBe(50);
	});

	it('Golden Vector 3: recurring bill schedule next-due projection and urgency classification', () => {
		const records: BudgetLedgerNote[] = [
			makeNote('Overdue-VPS', {
				date: '2026-10-25',
				amount: 40,
				currency: 'USD',
				category: 'Cloud',
				type: 'expense',
				recurring: 'monthly',
				vendor: 'DigitalOcean',
			}),
			makeNote('DueSoon-Figma', {
				date: '2026-11-05',
				amount: 15,
				currency: 'USD',
				category: 'Software',
				type: 'expense',
				recurring: 'monthly',
				vendor: 'Figma',
			}),
			makeNote('Annual-Domain', {
				date: '2026-06-01',
				amount: 120,
				currency: 'USD',
				category: 'Software',
				type: 'expense',
				recurring: 'annual',
				vendor: 'Porkbun',
			}),
		];
		const report = buildBudgetLedgerReport({
			records,
			referenceDateIso: '2026-12-02',
			dueSoonDays: 7,
		});
		expect(report.overdueBillCount).toBe(1);
		expect(report.dueSoonBillCount).toBe(1);
		expect(report.recurringBills[0].vendor).toBe('DigitalOcean');
		expect(report.recurringBills[0].nextDueIso).toBe('2026-11-25');
		expect(report.recurringBills[0].urgency).toBe('overdue');
		expect(report.recurringBills[1].nextDueIso).toBe('2026-12-05');
		expect(report.recurringBills[1].urgency).toBe('due-soon');
		expect(report.recurringMonthlyBurn).toBe(65);
		expect(report.recurringAnnualBurn).toBe(780);
	});

	it('Golden Vector 4: Free 150-entry cap vs Pro 5,000-entry scan', () => {
		const records: BudgetLedgerNote[] = Array.from({ length: 165 }, (_, i) =>
			makeNote(`Tx-${i + 1}`, {
				date: '2026-12-01',
				amount: 10,
				currency: 'USD',
				category: 'Ops',
				type: 'expense',
			}),
		);
		const freeReport = buildBudgetLedgerReport({
			records,
			referenceDateIso: '2026-12-02',
			isPro: false,
		});
		const proReport = buildBudgetLedgerReport({
			records,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		expect(freeReport.scannedEntries).toBe(FREE_MAX_ENTRIES);
		expect(freeReport.totalMatchingEntries).toBe(165);
		expect(freeReport.truncatedByFreeCap).toBe(true);
		expect(freeReport.totalExpense).toBe(1500);
		expect(proReport.scannedEntries).toBe(165);
		expect(proReport.truncatedByFreeCap).toBe(false);
		expect(proReport.totalExpense).toBe(1650);
	});

	it('Golden Vector 5: RFC-4180 tax CSV escaping and multi-month rollup', () => {
		const records: BudgetLedgerNote[] = [
			makeNote('Nov-Rev', {
				date: '2026-11-15',
				amount: 3000,
				currency: 'USD',
				category: 'Revenue',
				type: 'income',
				vendor: 'Acme, Inc.',
			}),
			makeNote('Nov-Tool', {
				date: '2026-11-20',
				amount: 300,
				currency: 'USD',
				category: 'Software',
				type: 'expense',
				vendor: 'Linear "Pro", LLC',
				tax_deductible: true,
			}),
			makeNote('Dec-Rev', {
				date: '2026-12-01',
				amount: 4000,
				currency: 'USD',
				category: 'Revenue',
				type: 'income',
				vendor: 'Stripe',
			}),
		];
		const report = buildBudgetLedgerReport({
			records,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		expect(report.monthlyRollups.map((m) => m.month)).toEqual(['2026-12', '2026-11']);
		expect(report.monthlyRollups[1].net).toBe(2700);
		expect(report.monthlyRollups[1].taxDeductible).toBe(300);
		expect(report.taxCsvContent).toContain('"Acme, Inc."');
		expect(report.taxCsvContent).toContain('"Linear ""Pro"", LLC"');
		expect(report.monthlyReportMarkdown).toContain('| 2026-11 |');
	});
});

describe('Bases Budget Ledger unit tests', () => {
	it('rounds currency values cleanly to two decimal places', () => {
		expect(roundMoney(10.005)).toBe(10.01);
		expect(roundMoney(19.994)).toBe(19.99);
	});

	it('normalizes valid ISO dates and rejects invalid calendar dates', () => {
		expect(normalizeIsoDate('2026-12-02')).toBe('2026-12-02');
		expect(normalizeIsoDate('2026-02-30')).toBe('');
		expect(normalizeIsoDate('not-a-date')).toBe('');
		expect(normalizeIsoDate(new Date('2026-05-10T12:00:00Z'))).toBe('2026-05-10');
	});

	it('parses formatted currency strings and rejects non-numeric input', () => {
		expect(parseNumericAmount('$1,250.50')).toBe(1250.5);
		expect(parseNumericAmount('€42.00')).toBe(42);
		expect(parseNumericAmount('abc')).toBeNull();
		expect(parseNumericAmount(null)).toBeNull();
	});

	it('parses boolean tax flags across string, number, and boolean formats', () => {
		expect(parseBooleanFlag(true)).toBe(true);
		expect(parseBooleanFlag('yes')).toBe(true);
		expect(parseBooleanFlag('deductible')).toBe(true);
		expect(parseBooleanFlag('false')).toBe(false);
		expect(parseBooleanFlag(0)).toBe(false);
	});

	it('parses recurring cadences accurately', () => {
		expect(parseRecurringCadence('weekly')).toBe('weekly');
		expect(parseRecurringCadence('Monthly')).toBe('monthly');
		expect(parseRecurringCadence('quarter')).toBe('quarterly');
		expect(parseRecurringCadence('yearly')).toBe('annual');
		expect(parseRecurringCadence('one-time')).toBe('none');
	});

	it('parses currency rate CSV and enforces base currency rate of 1', () => {
		const rates = parseCurrencyRatesCsv('EUR=1.08, GBP=1.27, USD=99', 'USD');
		expect(rates.USD).toBe(1);
		expect(rates.EUR).toBe(1.08);
		expect(rates.GBP).toBe(1.27);
	});

	it('parses category cap CSV with equals or colon separators', () => {
		const caps = parseCategoryCapsCsv('Cloud=350, Food: 600, Invalid=-5');
		expect(caps.Cloud).toBe(350);
		expect(caps.Food).toBe(600);
		expect(caps.Invalid).toBeUndefined();
	});

	it('parses custom property names from .base YAML', () => {
		const spec = parseBaseFilterYaml(`
file.inFolder("Ops/Bills")
file.hasTag("#finance")
amount_property: cost_usd
category_property: bucket
`);
		expect(spec.folderPrefix).toBe('Ops/Bills');
		expect(spec.requiredTag).toBe('finance');
		expect(spec.amountProperty).toBe('cost_usd');
		expect(spec.categoryProperty).toBe('bucket');
	});

	it('clamps month-end recurring dates safely (Jan 31 -> Feb 28)', () => {
		expect(projectNextDueDate('2026-01-31', 'monthly', '2026-02-01')).toBe('2026-02-28');
	});

	it('projects weekly and quarterly recurring schedules accurately', () => {
		expect(projectNextDueDate('2026-12-01', 'weekly', '2026-12-02')).toBe('2026-12-08');
		expect(projectNextDueDate('2026-10-15', 'quarterly', '2026-12-02')).toBe('2027-01-15');
	});

	it('computes signed day differences between ISO dates', () => {
		expect(diffIsoDays('2026-12-02', '2026-12-09')).toBe(7);
		expect(diffIsoDays('2026-12-02', '2026-11-30')).toBe(-2);
	});

	it('flags warning status when category spend crosses warning threshold', () => {
		const report = buildBudgetLedgerReport({
			records: [
				makeNote('Groceries', { date: '2026-12-02', amount: 420, category: 'Food', type: 'expense' }),
			],
			categoryCaps: { Food: 500 },
			warningThresholdPct: 80,
			referenceDateIso: '2026-12-02',
		});
		expect(report.warningBudgetCount).toBe(1);
		expect(report.categories[0].status).toBe('warning');
		expect(report.categories[0].utilizationPct).toBe(84);
	});

	it('includes zero-spend capped categories so unused budgets stay visible', () => {
		const report = buildBudgetLedgerReport({
			records: [],
			categoryCaps: { Travel: 500 },
			referenceDateIso: '2026-12-02',
		});
		expect(report.categories).toHaveLength(1);
		expect(report.categories[0].spent).toBe(0);
		expect(report.categories[0].remaining).toBe(500);
		expect(report.categories[0].status).toBe('ok');
	});

	it('reports unconfigured currencies safely without crashing', () => {
		const report = buildBudgetLedgerReport({
			records: [
				makeNote('Trip', { date: '2026-12-02', amount: 100, currency: 'CHF', category: 'Travel', type: 'expense' }),
			],
			referenceDateIso: '2026-12-02',
		});
		expect(report.unknownCurrencies).toEqual(['CHF']);
		expect(report.totalExpense).toBe(100);
		expect(report.currencies[0].unknownRate).toBe(true);
	});

	it('handles uncapped expense categories cleanly', () => {
		const report = buildBudgetLedgerReport({
			records: [
				makeNote('Misc', { date: '2026-12-02', amount: 75, category: 'Hardware', type: 'expense' }),
			],
			referenceDateIso: '2026-12-02',
		});
		expect(report.categories[0].status).toBe('uncapped');
		expect(report.categories[0].cap).toBeNull();
	});

	it('escapes commas, quotes, and newlines for RFC-4180 CSV cells', () => {
		expect(escapeCsvCell('plain')).toBe('plain');
		expect(escapeCsvCell('a,b')).toBe('"a,b"');
		expect(escapeCsvCell('a"b')).toBe('"a""b"');
		expect(escapeCsvCell('a\nb')).toBe('"a\nb"');
	});

	it('formats a complete new ledger entry Markdown template', () => {
		const md = formatLedgerEntryMarkdown({
			title: 'AWS Hosting',
			amount: 89.5,
			currency: 'usd',
			category: 'Cloud',
			type: 'expense',
			dateIso: '2026-12-02',
			vendor: 'Amazon Web Services',
			recurring: 'monthly',
			taxDeductible: true,
		});
		expect(md).toContain('amount: 89.50');
		expect(md).toContain('currency: USD');
		expect(md).toContain('tax_deductible: true');
		expect(md).toContain('# AWS Hosting');
	});

	it('skips notes that lack a valid numeric amount property', () => {
		const report = buildBudgetLedgerReport({
			records: [
				makeNote('NoAmount', { date: '2026-12-02', category: 'Food' }),
				makeNote('Valid', { date: '2026-12-02', amount: 25, category: 'Food', type: 'expense' }),
			],
			referenceDateIso: '2026-12-02',
		});
		expect(report.scannedEntries).toBe(1);
		expect(report.totalExpense).toBe(25);
	});

	it('renders Markdown summary with category variance table', () => {
		const report = buildBudgetLedgerReport({
			records: [
				makeNote('Rent', { date: '2026-12-01', amount: 1200, category: 'Office', type: 'expense' }),
			],
			categoryCaps: { Office: 1500 },
			referenceDateIso: '2026-12-02',
		});
		expect(report.markdownSummary).toContain('# Budget ledger summary (USD)');
		expect(report.markdownSummary).toContain('| Office | $1200.00 | $1500.00 | $300.00 | 80.0% | warning |');
	});

	it('parses accounting parentheses, European decimal commas, and currency suffixes accurately', () => {
		expect(parseNumericAmount('($120.50)')).toBe(-120.5);
		expect(parseNumericAmount('49,99 €')).toBe(49.99);
		expect(parseNumericAmount('1.234,56 PLN')).toBe(1234.56);
		expect(parseNumericAmount('1,234.56 USD')).toBe(1234.56);
		expect(parseNumericAmount('1,200')).toBe(1200);
		expect(parseNumericAmount('85,5 zł')).toBe(85.5);

		const report = buildBudgetLedgerReport({
			records: [
				makeNote('EU-Hosting', {
					date: '2026-12-02',
					amount: '49,99 EUR',
					currency: 'EUR',
					category: 'Cloud',
					type: 'expense',
				}),
			],
			baseCurrency: 'USD',
			currencyRates: { USD: 1, EUR: 1.1 },
			referenceDateIso: '2026-12-02',
		});
		expect(report.totalExpense).toBe(54.99);
	});
});
