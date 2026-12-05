export const FREE_MAX_ENTRIES = 150;
export const PRO_MAX_ENTRIES = 5000;

export type LedgerEntryType = 'expense' | 'income';
export type RecurringCadence = 'none' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
export type CapStatus = 'ok' | 'warning' | 'over' | 'uncapped';
export type BillUrgency = 'overdue' | 'due-soon' | 'scheduled';

export interface BudgetLedgerNote {
	path: string;
	title: string;
	folder: string;
	tags: string[];
	properties: Record<string, unknown>;
}

export interface BaseFilterSpec {
	folderPrefix: string | null;
	requiredTag: string | null;
	baseCurrency: string | null;
	monthFilter: string | null;
	amountProperty: string | null;
	categoryProperty: string | null;
	currencyProperty: string | null;
	dateProperty: string | null;
	typeProperty: string | null;
	recurringProperty: string | null;
	vendorProperty: string | null;
	taxProperty: string | null;
}

export interface NormalizedLedgerEntry {
	path: string;
	title: string;
	dateIso: string;
	monthKey: string;
	category: string;
	vendor: string;
	type: LedgerEntryType;
	originalAmount: number;
	currency: string;
	exchangeRate: number;
	baseAmount: number;
	unknownCurrency: boolean;
	taxDeductible: boolean;
	recurring: RecurringCadence;
}

export interface CategoryVarianceRow {
	category: string;
	spent: number;
	cap: number | null;
	remaining: number | null;
	variance: number | null;
	utilizationPct: number;
	barWidthPct: number;
	status: CapStatus;
	entryCount: number;
}

export interface RecurringBillItem {
	path: string;
	title: string;
	vendor: string;
	category: string;
	cadence: Exclude<RecurringCadence, 'none'>;
	baseAmount: number;
	originalAmount: number;
	currency: string;
	lastDateIso: string;
	nextDueIso: string;
	daysUntilDue: number;
	urgency: BillUrgency;
	monthlyEquivalent: number;
	annualEquivalent: number;
}

export interface MonthlyRollupRow {
	month: string;
	income: number;
	expense: number;
	net: number;
	savingsRatePct: number;
	taxDeductible: number;
	entryCount: number;
}

export interface CurrencySummaryRow {
	currency: string;
	rateToBase: number;
	originalTotal: number;
	baseTotal: number;
	entryCount: number;
	unknownRate: boolean;
}

export interface BudgetLedgerOptions {
	records: BudgetLedgerNote[];
	baseYaml?: string;
	baseCurrency?: string;
	currencySymbol?: string;
	currencyRates?: Record<string, number>;
	categoryCaps?: Record<string, number>;
	amountProperty?: string;
	categoryProperty?: string;
	currencyProperty?: string;
	dateProperty?: string;
	typeProperty?: string;
	recurringProperty?: string;
	vendorProperty?: string;
	taxProperty?: string;
	scopeFolder?: string;
	scopeTag?: string;
	monthFilter?: string;
	dueSoonDays?: number;
	warningThresholdPct?: number;
	referenceDateIso?: string;
	maxEntries?: number;
	isPro?: boolean;
}

export interface BudgetLedgerReport {
	baseCurrency: string;
	currencySymbol: string;
	referenceDateIso: string;
	monthFilter: string | null;
	totalMatchingEntries: number;
	scannedEntries: number;
	truncatedByFreeCap: boolean;
	totalIncome: number;
	totalExpense: number;
	netBalance: number;
	savingsRatePct: number;
	taxDeductibleTotal: number;
	recurringMonthlyBurn: number;
	recurringAnnualBurn: number;
	overBudgetCount: number;
	warningBudgetCount: number;
	overdueBillCount: number;
	dueSoonBillCount: number;
	unknownCurrencies: string[];
	entries: NormalizedLedgerEntry[];
	categories: CategoryVarianceRow[];
	recurringBills: RecurringBillItem[];
	currencies: CurrencySummaryRow[];
	monthlyRollups: MonthlyRollupRow[];
	markdownSummary: string;
	taxCsvContent: string;
	monthlyReportMarkdown: string;
}

const DEFAULT_CURRENCY_RATES: Record<string, number> = {
	USD: 1,
	EUR: 1.08,
	GBP: 1.27,
	CAD: 0.73,
	AUD: 0.66,
	PLN: 0.25,
	JPY: 0.0067,
};

function asText(raw: unknown, fallback = ''): string {
	if (typeof raw === 'string') return raw;
	if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
	return fallback;
}

export function roundMoney(value: number): number {
	return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeIsoDate(raw: unknown): string {
	if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
		return raw.toISOString().slice(0, 10);
	}
	if (typeof raw !== 'string') return '';
	const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (!match) return '';
	const y = Number(match[1]);
	const m = Number(match[2]);
	const d = Number(match[3]);
	if (m < 1 || m > 12 || d < 1 || d > 31) return '';
	const dt = new Date(Date.UTC(y, m - 1, d));
	if (
		dt.getUTCFullYear() !== y ||
		dt.getUTCMonth() !== m - 1 ||
		dt.getUTCDate() !== d
	) {
		return '';
	}
	return `${match[1]}-${match[2]}-${match[3]}`;
}

export function parseNumericAmount(raw: unknown): number | null {
	if (typeof raw === 'number' && Number.isFinite(raw)) {
		return raw;
	}
	if (typeof raw === 'string') {
		let s = raw.trim();
		if (!s) return null;
		let isAccountingNegative = false;
		if (s.startsWith('(') && s.endsWith(')') && s.length > 2) {
			isAccountingNegative = true;
			s = s.slice(1, -1).trim();
		}
		// Strip common currency symbols and ISO currency codes at start or end
		s = s
			.replace(/^(?:USD|EUR|GBP|CAD|AUD|PLN|JPY|CHF|zł|kr)\s*/i, '')
			.replace(/\s*(?:USD|EUR|GBP|CAD|AUD|PLN|JPY|CHF|zł|kr)$/i, '')
			.replace(/[$€£¥\s]/g, '');
		if (!s) return null;

		const hasComma = s.includes(',');
		const hasDot = s.includes('.');
		if (hasComma && hasDot) {
			// Whichever separator appears last is the decimal separator
			if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
				s = s.replace(/\./g, '').replace(',', '.');
			} else {
				s = s.replace(/,/g, '');
			}
		} else if (hasComma) {
			// Single comma followed by 1 or 2 digits is a European decimal comma (e.g. 49,99)
			const parts = s.split(',');
			if (parts.length === 2 && /^\d{1,2}$/.test(parts[1] ?? '')) {
				s = `${parts[0]}.${parts[1]}`;
			} else {
				s = s.replace(/,/g, '');
			}
		}

		const parsed = Number(s);
		if (!Number.isFinite(parsed)) return null;
		return isAccountingNegative ? -Math.abs(parsed) : parsed;
	}
	return null;
}

export function parseBooleanFlag(raw: unknown): boolean {
	if (typeof raw === 'boolean') return raw;
	if (typeof raw === 'number') return raw !== 0;
	if (typeof raw === 'string') {
		const lower = raw.trim().toLowerCase();
		return lower === 'true' || lower === 'yes' || lower === '1' || lower === 'deductible';
	}
	return false;
}

export function parseRecurringCadence(raw: unknown): RecurringCadence {
	if (typeof raw !== 'string') return 'none';
	const lower = raw.trim().toLowerCase();
	if (lower === 'weekly' || lower === 'week' || lower === 'every week') return 'weekly';
	if (lower === 'monthly' || lower === 'month' || lower === 'every month') return 'monthly';
	if (lower === 'quarterly' || lower === 'quarter' || lower === 'every quarter') return 'quarterly';
	if (lower === 'annual' || lower === 'annually' || lower === 'yearly' || lower === 'year') return 'annual';
	return 'none';
}

export function parseKeyValueNumberMap(csv: string): Record<string, number> {
	const result: Record<string, number> = {};
	for (const chunk of csv.split(/[,\n]/)) {
		const trimmed = chunk.trim();
		if (!trimmed) continue;
		const sepIdx = trimmed.indexOf('=');
		const colonIdx = trimmed.indexOf(':');
		const idx = sepIdx >= 0 ? sepIdx : colonIdx;
		if (idx <= 0) continue;
		const key = trimmed.slice(0, idx).trim();
		const val = parseNumericAmount(trimmed.slice(idx + 1));
		if (key && val !== null && val > 0) {
			result[key] = val;
		}
	}
	return result;
}

export function parseCurrencyRatesCsv(csv: string, baseCurrency = 'USD'): Record<string, number> {
	const normalizedBase = baseCurrency.trim().toUpperCase() || 'USD';
	const parsed = parseKeyValueNumberMap(csv);
	const rates: Record<string, number> = {};
	for (const [k, v] of Object.entries(parsed)) {
		rates[k.trim().toUpperCase()] = v;
	}
	rates[normalizedBase] = 1;
	return rates;
}

export function parseCategoryCapsCsv(csv: string): Record<string, number> {
	return parseKeyValueNumberMap(csv);
}

export function parseBaseFilterYaml(yamlText: string | undefined): BaseFilterSpec {
	const spec: BaseFilterSpec = {
		folderPrefix: null,
		requiredTag: null,
		baseCurrency: null,
		monthFilter: null,
		amountProperty: null,
		categoryProperty: null,
		currencyProperty: null,
		dateProperty: null,
		typeProperty: null,
		recurringProperty: null,
		vendorProperty: null,
		taxProperty: null,
	};
	if (!yamlText || !yamlText.trim()) return spec;

	const folderMatch = yamlText.match(/file\.inFolder\(\s*['"]([^'"]+)['"]\s*\)/);
	if (folderMatch?.[1]) spec.folderPrefix = folderMatch[1].trim().replace(/^\/+|\/+$/g, '');

	const tagMatch = yamlText.match(/file\.hasTag\(\s*['"]#?([^'"]+)['"]\s*\)/);
	if (tagMatch?.[1]) spec.requiredTag = tagMatch[1].trim().replace(/^#/, '');

	const kvPairs: Array<[RegExp, keyof BaseFilterSpec]> = [
		[/^\s*folder\s*:\s*['"]?([^'"\n#]+)['"]?/m, 'folderPrefix'],
		[/^\s*tag\s*:\s*['"]?#?([^'"\n#]+)['"]?/m, 'requiredTag'],
		[/^\s*base_currency\s*:\s*['"]?([A-Za-z]{3})['"]?/m, 'baseCurrency'],
		[/^\s*month\s*:\s*['"]?(\d{4}-\d{2})['"]?/m, 'monthFilter'],
		[/^\s*amount_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'amountProperty'],
		[/^\s*category_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'categoryProperty'],
		[/^\s*currency_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'currencyProperty'],
		[/^\s*date_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'dateProperty'],
		[/^\s*type_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'typeProperty'],
		[/^\s*recurring_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'recurringProperty'],
		[/^\s*vendor_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'vendorProperty'],
		[/^\s*tax_property\s*:\s*['"]?([A-Za-z0-9_-]+)['"]?/m, 'taxProperty'],
	];

	for (const [regex, key] of kvPairs) {
		const m = yamlText.match(regex);
		if (m && m[1]) {
			const val = m[1].trim();
			if (val) {
				spec[key] = key === 'baseCurrency' ? val.toUpperCase() : val;
			}
		}
	}

	return spec;
}

function addCadenceToIso(dateIso: string, cadence: Exclude<RecurringCadence, 'none'>): string {
	const [yStr, mStr, dStr] = dateIso.split('-');
	const y = Number(yStr);
	const m = Number(mStr);
	const d = Number(dStr);
	if (cadence === 'weekly') {
		const dt = new Date(Date.UTC(y, m - 1, d + 7));
		return dt.toISOString().slice(0, 10);
	}
	const monthsToAdd = cadence === 'monthly' ? 1 : cadence === 'quarterly' ? 3 : 12;
	const targetMonthIndex = (m - 1) + monthsToAdd;
	const targetYear = y + Math.floor(targetMonthIndex / 12);
	const targetMonth = (targetMonthIndex % 12) + 1;
	const maxDayInTarget = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
	const clampedDay = Math.min(d, maxDayInTarget);
	return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function diffIsoDays(fromIso: string, toIso: string): number {
	const a = Date.parse(`${fromIso}T00:00:00Z`);
	const b = Date.parse(`${toIso}T00:00:00Z`);
	if (Number.isNaN(a) || Number.isNaN(b)) return 0;
	return Math.round((b - a) / 86_400_000);
}

export function projectNextDueDate(
	lastDateIso: string,
	cadence: Exclude<RecurringCadence, 'none'>,
	referenceDateIso: string,
): string {
	let next = addCadenceToIso(lastDateIso, cadence);
	let guard = 0;
	while (diffIsoDays(referenceDateIso, next) < -365 && guard < 120) {
		next = addCadenceToIso(next, cadence);
		guard += 1;
	}
	return next;
}

export function escapeCsvCell(value: string | number | boolean): string {
	const str = String(value);
	if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

export function buildBudgetLedgerReport(options: BudgetLedgerOptions): BudgetLedgerReport {
	const baseSpec = parseBaseFilterYaml(options.baseYaml);
	const baseCurrency = (baseSpec.baseCurrency ?? options.baseCurrency ?? 'USD').trim().toUpperCase() || 'USD';
	const currencySymbol = (options.currencySymbol ?? '$').trim() || '$';
	const referenceDateIso = normalizeIsoDate(options.referenceDateIso) || new Date().toISOString().slice(0, 10);
	const dueSoonDays = Math.max(1, Math.min(30, Math.round(options.dueSoonDays ?? 7)));
	const warningThresholdPct = Math.max(50, Math.min(99, Math.round(options.warningThresholdPct ?? 80)));
	const isPro = Boolean(options.isPro);
	const requestedMax = Math.max(1, Math.min(PRO_MAX_ENTRIES, Math.round(options.maxEntries ?? (isPro ? PRO_MAX_ENTRIES : FREE_MAX_ENTRIES))));
	const effectiveLimit = isPro ? requestedMax : Math.min(requestedMax, FREE_MAX_ENTRIES);

	const rates: Record<string, number> = {
		...DEFAULT_CURRENCY_RATES,
		...(options.currencyRates ?? {}),
	};
	rates[baseCurrency] = 1;

	const caps: Record<string, number> = {};
	for (const [k, v] of Object.entries(options.categoryCaps ?? {})) {
		if (v > 0) caps[k.trim().toLowerCase()] = v;
	}
	const capDisplayNames = new Map<string, string>();
	for (const k of Object.keys(options.categoryCaps ?? {})) {
		capDisplayNames.set(k.trim().toLowerCase(), k.trim());
	}

	const amountProp = baseSpec.amountProperty ?? options.amountProperty ?? 'amount';
	const categoryProp = baseSpec.categoryProperty ?? options.categoryProperty ?? 'category';
	const currencyProp = baseSpec.currencyProperty ?? options.currencyProperty ?? 'currency';
	const dateProp = baseSpec.dateProperty ?? options.dateProperty ?? 'date';
	const typeProp = baseSpec.typeProperty ?? options.typeProperty ?? 'type';
	const recurringProp = baseSpec.recurringProperty ?? options.recurringProperty ?? 'recurring';
	const vendorProp = baseSpec.vendorProperty ?? options.vendorProperty ?? 'vendor';
	const taxProp = baseSpec.taxProperty ?? options.taxProperty ?? 'tax_deductible';

	const folderFilter = (baseSpec.folderPrefix ?? options.scopeFolder ?? '').trim().replace(/^\/+|\/+$/g, '');
	const tagFilter = (baseSpec.requiredTag ?? options.scopeTag ?? '').trim().replace(/^#/, '').toLowerCase();
	const monthFilter = (baseSpec.monthFilter ?? options.monthFilter ?? '').trim() || null;

	const filteredNotes: BudgetLedgerNote[] = [];
	for (const rec of options.records) {
		if (folderFilter) {
			const normFolder = rec.folder.replace(/^\/+|\/+$/g, '');
			if (normFolder !== folderFilter && !normFolder.startsWith(`${folderFilter}/`)) {
				continue;
			}
		}
		if (tagFilter) {
			const hasTag = rec.tags.some((t) => t.replace(/^#/, '').toLowerCase() === tagFilter);
			if (!hasTag) continue;
		}
		const amount = parseNumericAmount(rec.properties[amountProp]);
		if (amount === null) continue;
		const dateIso = normalizeIsoDate(rec.properties[dateProp]) || referenceDateIso;
		if (monthFilter && !dateIso.startsWith(monthFilter)) continue;
		filteredNotes.push(rec);
	}

	const totalMatchingEntries = filteredNotes.length;
	const truncatedByFreeCap = !isPro && totalMatchingEntries > effectiveLimit;
	const slicedNotes = filteredNotes.slice(0, effectiveLimit);

	const entries: NormalizedLedgerEntry[] = [];
	const unknownCurrencySet = new Set<string>();

	for (const rec of slicedNotes) {
		const rawAmount = parseNumericAmount(rec.properties[amountProp]) ?? 0;
		const rawType = asText(rec.properties[typeProp], '').trim().toLowerCase();
		let type: LedgerEntryType = 'expense';
		if (rawType === 'income' || rawType === 'revenue' || rawType === 'payout') {
			type = 'income';
		} else if (rawType === 'expense' || rawType === 'bill' || rawType === 'cost') {
			type = 'expense';
		} else if (rawAmount < 0) {
			type = 'expense';
		}
		const absOriginal = roundMoney(Math.abs(rawAmount));
		const rawCurr = asText(rec.properties[currencyProp], baseCurrency).trim().toUpperCase() || baseCurrency;
		const knownRate = rates[rawCurr];
		const unknownCurrency = knownRate === undefined;
		if (unknownCurrency) unknownCurrencySet.add(rawCurr);
		const exchangeRate = unknownCurrency ? 1 : knownRate;
		const baseAmount = roundMoney(absOriginal * exchangeRate);
		const dateIso = normalizeIsoDate(rec.properties[dateProp]) || referenceDateIso;
		const monthKey = dateIso.slice(0, 7);
		const category = asText(rec.properties[categoryProp], 'Uncategorized').trim() || 'Uncategorized';
		const vendor = asText(rec.properties[vendorProp], rec.title).trim() || rec.title;
		const taxDeductible = parseBooleanFlag(rec.properties[taxProp]);
		const recurring = parseRecurringCadence(rec.properties[recurringProp]);

		entries.push({
			path: rec.path,
			title: rec.title,
			dateIso,
			monthKey,
			category,
			vendor,
			type,
			originalAmount: absOriginal,
			currency: rawCurr,
			exchangeRate,
			baseAmount,
			unknownCurrency,
			taxDeductible,
			recurring,
		});
	}

	entries.sort((a, b) => b.dateIso.localeCompare(a.dateIso) || a.title.localeCompare(b.title));

	let totalIncome = 0;
	let totalExpense = 0;
	let taxDeductibleTotal = 0;

	const catSpend = new Map<string, { display: string; spent: number; count: number }>();
	const currencyAgg = new Map<string, { original: number; base: number; count: number; rate: number; unknown: boolean }>();
	const monthAgg = new Map<string, { income: number; expense: number; tax: number; count: number }>();
	const recurringBills: RecurringBillItem[] = [];

	for (const e of entries) {
		if (e.type === 'income') {
			totalIncome += e.baseAmount;
		} else {
			totalExpense += e.baseAmount;
			const catKey = e.category.toLowerCase();
			const existing = catSpend.get(catKey) ?? { display: e.category, spent: 0, count: 0 };
			existing.spent += e.baseAmount;
			existing.count += 1;
			catSpend.set(catKey, existing);
		}
		if (e.taxDeductible && e.type === 'expense') {
			taxDeductibleTotal += e.baseAmount;
		}

		const cRow = currencyAgg.get(e.currency) ?? {
			original: 0,
			base: 0,
			count: 0,
			rate: e.exchangeRate,
			unknown: e.unknownCurrency,
		};
		cRow.original += e.originalAmount;
		cRow.base += e.baseAmount;
		cRow.count += 1;
		currencyAgg.set(e.currency, cRow);

		const mRow = monthAgg.get(e.monthKey) ?? { income: 0, expense: 0, tax: 0, count: 0 };
		if (e.type === 'income') mRow.income += e.baseAmount;
		else mRow.expense += e.baseAmount;
		if (e.taxDeductible && e.type === 'expense') mRow.tax += e.baseAmount;
		mRow.count += 1;
		monthAgg.set(e.monthKey, mRow);

		if (e.recurring !== 'none' && e.type === 'expense') {
			const nextDueIso = projectNextDueDate(e.dateIso, e.recurring, referenceDateIso);
			const daysUntilDue = diffIsoDays(referenceDateIso, nextDueIso);
			const urgency: BillUrgency =
				daysUntilDue < 0 ? 'overdue' : daysUntilDue <= dueSoonDays ? 'due-soon' : 'scheduled';
			const monthlyEquivalent =
				e.recurring === 'weekly'
					? roundMoney((e.baseAmount * 52) / 12)
					: e.recurring === 'monthly'
						? e.baseAmount
						: e.recurring === 'quarterly'
							? roundMoney(e.baseAmount / 3)
							: roundMoney(e.baseAmount / 12);
			const annualEquivalent =
				e.recurring === 'weekly'
					? roundMoney(e.baseAmount * 52)
					: e.recurring === 'monthly'
						? roundMoney(e.baseAmount * 12)
						: e.recurring === 'quarterly'
							? roundMoney(e.baseAmount * 4)
							: e.baseAmount;
			recurringBills.push({
				path: e.path,
				title: e.title,
				vendor: e.vendor,
				category: e.category,
				cadence: e.recurring,
				baseAmount: e.baseAmount,
				originalAmount: e.originalAmount,
				currency: e.currency,
				lastDateIso: e.dateIso,
				nextDueIso,
				daysUntilDue,
				urgency,
				monthlyEquivalent,
				annualEquivalent,
			});
		}
	}

	// Include configured caps even when spent is 0
	for (const [catKey, display] of capDisplayNames.entries()) {
		if (!catSpend.has(catKey)) {
			catSpend.set(catKey, { display, spent: 0, count: 0 });
		}
	}

	const categories: CategoryVarianceRow[] = [];
	for (const [catKey, agg] of catSpend.entries()) {
		const spent = roundMoney(agg.spent);
		const cap = caps[catKey] ?? null;
		if (cap !== null) {
			const variance = roundMoney(cap - spent);
			const remaining = roundMoney(Math.max(0, cap - spent));
			const utilizationPct = roundMoney((spent / cap) * 100);
			const barWidthPct = Math.min(100, Math.max(0, Math.round(utilizationPct)));
			const status: CapStatus =
				spent > cap ? 'over' : utilizationPct >= warningThresholdPct ? 'warning' : 'ok';
			categories.push({
				category: capDisplayNames.get(catKey) ?? agg.display,
				spent,
				cap: roundMoney(cap),
				remaining,
				variance,
				utilizationPct,
				barWidthPct,
				status,
				entryCount: agg.count,
			});
		} else {
			categories.push({
				category: agg.display,
				spent,
				cap: null,
				remaining: null,
				variance: null,
				utilizationPct: 0,
				barWidthPct: spent > 0 ? 100 : 0,
				status: 'uncapped',
				entryCount: agg.count,
			});
		}
	}

	const statusRank: Record<CapStatus, number> = { over: 0, warning: 1, ok: 2, uncapped: 3 };
	categories.sort(
		(a, b) =>
			statusRank[a.status] - statusRank[b.status] ||
			b.utilizationPct - a.utilizationPct ||
			b.spent - a.spent ||
			a.category.localeCompare(b.category),
	);

	recurringBills.sort((a, b) => a.daysUntilDue - b.daysUntilDue || b.baseAmount - a.baseAmount);

	const currencies: CurrencySummaryRow[] = [...currencyAgg.entries()]
		.map(([currency, agg]) => ({
			currency,
			rateToBase: agg.rate,
			originalTotal: roundMoney(agg.original),
			baseTotal: roundMoney(agg.base),
			entryCount: agg.count,
			unknownRate: agg.unknown,
		}))
		.sort((a, b) => b.baseTotal - a.baseTotal || a.currency.localeCompare(b.currency));

	const monthlyRollups: MonthlyRollupRow[] = [...monthAgg.entries()]
		.map(([month, agg]) => {
			const income = roundMoney(agg.income);
			const expense = roundMoney(agg.expense);
			const net = roundMoney(income - expense);
			const savingsRatePct = income > 0 ? roundMoney((net / income) * 100) : 0;
			return {
				month,
				income,
				expense,
				net,
				savingsRatePct,
				taxDeductible: roundMoney(agg.tax),
				entryCount: agg.count,
			};
		})
		.sort((a, b) => b.month.localeCompare(a.month));

	totalIncome = roundMoney(totalIncome);
	totalExpense = roundMoney(totalExpense);
	const netBalance = roundMoney(totalIncome - totalExpense);
	const savingsRatePct = totalIncome > 0 ? roundMoney((netBalance / totalIncome) * 100) : 0;
	taxDeductibleTotal = roundMoney(taxDeductibleTotal);
	const recurringMonthlyBurn = roundMoney(
		recurringBills.reduce((acc, b) => acc + b.monthlyEquivalent, 0),
	);
	const recurringAnnualBurn = roundMoney(
		recurringBills.reduce((acc, b) => acc + b.annualEquivalent, 0),
	);

	const overBudgetCount = categories.filter((c) => c.status === 'over').length;
	const warningBudgetCount = categories.filter((c) => c.status === 'warning').length;
	const overdueBillCount = recurringBills.filter((b) => b.urgency === 'overdue').length;
	const dueSoonBillCount = recurringBills.filter((b) => b.urgency === 'due-soon').length;

	const mdLines: string[] = [
		`# Budget ledger summary (${baseCurrency})`,
		'',
		`- Reference date: ${referenceDateIso}`,
		`- Entries scanned: ${entries.length}`,
		`- Total income: ${currencySymbol}${totalIncome.toFixed(2)}`,
		`- Total expenses: ${currencySymbol}${totalExpense.toFixed(2)}`,
		`- Net balance: ${currencySymbol}${netBalance.toFixed(2)} (${savingsRatePct.toFixed(1)}% savings rate)`,
		`- Tax-deductible expenses: ${currencySymbol}${taxDeductibleTotal.toFixed(2)}`,
		`- Recurring monthly burn: ${currencySymbol}${recurringMonthlyBurn.toFixed(2)}`,
		'',
		'## Category caps and variance',
		'',
		'| Category | Spent | Cap | Variance | Utilization | Status |',
		'| --- | ---: | ---: | ---: | ---: | --- |',
	];
	for (const cat of categories) {
		const capCell = cat.cap !== null ? `${currencySymbol}${cat.cap.toFixed(2)}` : 'Uncapped';
		const varCell = cat.variance !== null ? `${currencySymbol}${cat.variance.toFixed(2)}` : 'N/A';
		const utilCell = cat.cap !== null ? `${cat.utilizationPct.toFixed(1)}%` : 'N/A';
		mdLines.push(
			`| ${cat.category} | ${currencySymbol}${cat.spent.toFixed(2)} | ${capCell} | ${varCell} | ${utilCell} | ${cat.status} |`,
		);
	}

	const csvHeader = [
		'date',
		'title',
		'vendor',
		'category',
		'type',
		'original_amount',
		'currency',
		'exchange_rate',
		'base_amount',
		'base_currency',
		'tax_deductible',
		'recurring',
		'path',
	].join(',');

	const csvRows = entries.map((e) =>
		[
			escapeCsvCell(e.dateIso),
			escapeCsvCell(e.title),
			escapeCsvCell(e.vendor),
			escapeCsvCell(e.category),
			escapeCsvCell(e.type),
			escapeCsvCell(e.originalAmount.toFixed(2)),
			escapeCsvCell(e.currency),
			escapeCsvCell(e.exchangeRate),
			escapeCsvCell(e.baseAmount.toFixed(2)),
			escapeCsvCell(baseCurrency),
			escapeCsvCell(e.taxDeductible ? 'yes' : 'no'),
			escapeCsvCell(e.recurring),
			escapeCsvCell(e.path),
		].join(','),
	);
	const taxCsvContent = [csvHeader, ...csvRows].join('\n');

	const rollupLines: string[] = [
		`# Monthly budget rollup (${baseCurrency})`,
		'',
		'| Month | Income | Expenses | Net | Savings rate | Tax deductible | Entries |',
		'| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
	];
	for (const r of monthlyRollups) {
		rollupLines.push(
			`| ${r.month} | ${currencySymbol}${r.income.toFixed(2)} | ${currencySymbol}${r.expense.toFixed(2)} | ${currencySymbol}${r.net.toFixed(2)} | ${r.savingsRatePct.toFixed(1)}% | ${currencySymbol}${r.taxDeductible.toFixed(2)} | ${r.entryCount} |`,
		);
	}

	return {
		baseCurrency,
		currencySymbol,
		referenceDateIso,
		monthFilter,
		totalMatchingEntries,
		scannedEntries: entries.length,
		truncatedByFreeCap,
		totalIncome,
		totalExpense,
		netBalance,
		savingsRatePct,
		taxDeductibleTotal,
		recurringMonthlyBurn,
		recurringAnnualBurn,
		overBudgetCount,
		warningBudgetCount,
		overdueBillCount,
		dueSoonBillCount,
		unknownCurrencies: [...unknownCurrencySet].sort(),
		entries,
		categories,
		recurringBills,
		currencies,
		monthlyRollups,
		markdownSummary: mdLines.join('\n'),
		taxCsvContent,
		monthlyReportMarkdown: rollupLines.join('\n'),
	};
}

export function formatLedgerEntryMarkdown(params: {
	title: string;
	amount: number;
	currency: string;
	category: string;
	type: LedgerEntryType;
	dateIso: string;
	vendor?: string;
	recurring?: RecurringCadence;
	taxDeductible?: boolean;
}): string {
	return [
		'---',
		`date: ${params.dateIso}`,
		`amount: ${roundMoney(Math.abs(params.amount)).toFixed(2)}`,
		`currency: ${params.currency.trim().toUpperCase() || 'USD'}`,
		`category: ${params.category.trim() || 'General'}`,
		`type: ${params.type}`,
		`vendor: ${params.vendor?.trim() || params.title}`,
		`recurring: ${params.recurring ?? 'none'}`,
		`tax_deductible: ${params.taxDeductible ? 'true' : 'false'}`,
		'tags:',
		'  - ledger',
		'---',
		'',
		`# ${params.title}`,
		'',
		'Notes and receipt details.',
		'',
	].join('\n');
}
