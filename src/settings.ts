import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import { FREE_MAX_ENTRIES, PRO_MAX_ENTRIES } from './engine';
import type BasesBudgetLedgerPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface BasesBudgetLedgerSettings {
	baseCurrency: string;
	currencySymbol: string;
	currencyRatesCsv: string;
	categoryCapsCsv: string;
	amountProperty: string;
	categoryProperty: string;
	currencyProperty: string;
	dateProperty: string;
	typeProperty: string;
	recurringProperty: string;
	vendorProperty: string;
	taxProperty: string;
	dueSoonDays: number;
	warningThresholdPct: number;
	scopeFolder: string;
	scopeTag: string;
	maxEntries: number;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesBudgetLedgerSettings = {
	baseCurrency: 'USD',
	currencySymbol: '$',
	currencyRatesCsv: 'USD=1, EUR=1.08, GBP=1.27, CAD=0.73, PLN=0.25',
	categoryCapsCsv: 'Cloud=350, Software=400, Food=600, Travel=500, Marketing=300',
	amountProperty: 'amount',
	categoryProperty: 'category',
	currencyProperty: 'currency',
	dateProperty: 'date',
	typeProperty: 'type',
	recurringProperty: 'recurring',
	vendorProperty: 'vendor',
	taxProperty: 'tax_deductible',
	dueSoonDays: 7,
	warningThresholdPct: 80,
	scopeFolder: '',
	scopeTag: '',
	maxEntries: FREE_MAX_ENTRIES,
	exportFolder: 'Budget-Exports',
};

export function normalizeSettings(
	raw: Partial<BasesBudgetLedgerSettings> | null | undefined,
): BasesBudgetLedgerSettings {
	const rawDue = Number(raw?.dueSoonDays);
	const dueSoonDays = Number.isFinite(rawDue)
		? Math.max(1, Math.min(30, Math.round(rawDue)))
		: DEFAULT_SETTINGS.dueSoonDays;
	const rawWarn = Number(raw?.warningThresholdPct);
	const warningThresholdPct = Number.isFinite(rawWarn)
		? Math.max(50, Math.min(99, Math.round(rawWarn)))
		: DEFAULT_SETTINGS.warningThresholdPct;
	const rawMax = Number(raw?.maxEntries);
	const maxEntries = Number.isFinite(rawMax)
		? Math.max(10, Math.min(PRO_MAX_ENTRIES, Math.round(rawMax)))
		: DEFAULT_SETTINGS.maxEntries;

	return {
		baseCurrency: (raw?.baseCurrency ?? DEFAULT_SETTINGS.baseCurrency).trim().toUpperCase() || DEFAULT_SETTINGS.baseCurrency,
		currencySymbol: (raw?.currencySymbol ?? DEFAULT_SETTINGS.currencySymbol).trim() || DEFAULT_SETTINGS.currencySymbol,
		currencyRatesCsv: (raw?.currencyRatesCsv ?? DEFAULT_SETTINGS.currencyRatesCsv).trim() || DEFAULT_SETTINGS.currencyRatesCsv,
		categoryCapsCsv: (raw?.categoryCapsCsv ?? DEFAULT_SETTINGS.categoryCapsCsv).trim(),
		amountProperty: (raw?.amountProperty ?? DEFAULT_SETTINGS.amountProperty).trim() || DEFAULT_SETTINGS.amountProperty,
		categoryProperty: (raw?.categoryProperty ?? DEFAULT_SETTINGS.categoryProperty).trim() || DEFAULT_SETTINGS.categoryProperty,
		currencyProperty: (raw?.currencyProperty ?? DEFAULT_SETTINGS.currencyProperty).trim() || DEFAULT_SETTINGS.currencyProperty,
		dateProperty: (raw?.dateProperty ?? DEFAULT_SETTINGS.dateProperty).trim() || DEFAULT_SETTINGS.dateProperty,
		typeProperty: (raw?.typeProperty ?? DEFAULT_SETTINGS.typeProperty).trim() || DEFAULT_SETTINGS.typeProperty,
		recurringProperty: (raw?.recurringProperty ?? DEFAULT_SETTINGS.recurringProperty).trim() || DEFAULT_SETTINGS.recurringProperty,
		vendorProperty: (raw?.vendorProperty ?? DEFAULT_SETTINGS.vendorProperty).trim() || DEFAULT_SETTINGS.vendorProperty,
		taxProperty: (raw?.taxProperty ?? DEFAULT_SETTINGS.taxProperty).trim() || DEFAULT_SETTINGS.taxProperty,
		dueSoonDays,
		warningThresholdPct,
		scopeFolder: (raw?.scopeFolder ?? DEFAULT_SETTINGS.scopeFolder).trim(),
		scopeTag: (raw?.scopeTag ?? DEFAULT_SETTINGS.scopeTag).trim().replace(/^#/, ''),
		maxEntries,
		exportFolder: (raw?.exportFolder ?? DEFAULT_SETTINGS.exportFolder).trim() || DEFAULT_SETTINGS.exportFolder,
	};
}

export class BasesBudgetLedgerSettingTab extends PluginSettingTab {
	private plugin: BasesBudgetLedgerPlugin;

	constructor(app: App, plugin: BasesBudgetLedgerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				type: 'group',
				name: 'Ledger and currencies',
				items: [
					{
						name: 'Base currency code',
						desc: 'Three-letter currency code used for normalized ledger totals.',
						control: { type: 'text', key: 'baseCurrency', placeholder: 'USD' },
					},
					{
						name: 'Currency symbol',
						desc: 'Prefix displayed before totals and category caps.',
						control: { type: 'text', key: 'currencySymbol', placeholder: '$' },
					},
					{
						name: 'Currency conversion rates',
						desc: 'Comma-separated rates to base currency, for example EUR=1.08, GBP=1.27.',
						control: { type: 'text', key: 'currencyRatesCsv', placeholder: 'USD=1, EUR=1.08, GBP=1.27' },
					},
					{
						name: 'Category spending caps',
						desc: 'Comma-separated monthly caps in base currency, for example Cloud=350, Software=400.',
						control: { type: 'text', key: 'categoryCapsCsv', placeholder: 'Cloud=350, Software=400' },
					},
					{
						name: 'Warning threshold (%)',
						desc: 'Percentage of a category cap that triggers a warning bar.',
						control: { type: 'text', key: 'warningThresholdPct', placeholder: '80' },
					},
					{
						name: 'Recurring bill alert window (days)',
						desc: 'Days ahead to flag upcoming recurring bills.',
						control: { type: 'text', key: 'dueSoonDays', placeholder: '7' },
					},
				],
			},
			{
				type: 'group',
				name: 'Frontmatter properties and scope',
				items: [
					{
						name: 'Amount property',
						desc: 'Frontmatter key storing each transaction amount.',
						control: { type: 'text', key: 'amountProperty', placeholder: 'amount' },
					},
					{
						name: 'Category property',
						desc: 'Frontmatter key storing the budget category.',
						control: { type: 'text', key: 'categoryProperty', placeholder: 'category' },
					},
					{
						name: 'Currency property',
						desc: 'Frontmatter key storing the transaction currency code.',
						control: { type: 'text', key: 'currencyProperty', placeholder: 'currency' },
					},
					{
						name: 'Scope folder',
						desc: 'Optional vault folder prefix limiting scanned ledger notes.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'Finance' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'ledger' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes tax-ready CSV and monthly rollup reports.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'Budget-Exports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		const val = (this.plugin.settings as unknown as Record<string, unknown>)[key];
		if (key === 'dueSoonDays' || key === 'warningThresholdPct' || key === 'maxEntries') {
			return typeof val === 'number' ? String(val) : '';
		}
		return val;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (typeof value === 'string') {
			if (key === 'baseCurrency') this.plugin.settings.baseCurrency = value;
			else if (key === 'currencySymbol') this.plugin.settings.currencySymbol = value;
			else if (key === 'currencyRatesCsv') this.plugin.settings.currencyRatesCsv = value;
			else if (key === 'categoryCapsCsv') this.plugin.settings.categoryCapsCsv = value;
			else if (key === 'amountProperty') this.plugin.settings.amountProperty = value;
			else if (key === 'categoryProperty') this.plugin.settings.categoryProperty = value;
			else if (key === 'currencyProperty') this.plugin.settings.currencyProperty = value;
			else if (key === 'scopeFolder') this.plugin.settings.scopeFolder = value;
			else if (key === 'scopeTag') this.plugin.settings.scopeTag = value;
			else if (key === 'exportFolder') this.plugin.settings.exportFolder = value;
			else if (key === 'dueSoonDays') this.plugin.settings.dueSoonDays = Number(value);
			else if (key === 'warningThresholdPct') this.plugin.settings.warningThresholdPct = Number(value);
		}
		this.plugin.settings = normalizeSettings(this.plugin.settings);
		await this.plugin.saveSettings();
	}
}
