import { describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian';
import BasesBudgetLedgerPlugin from '../src/main';
import { buildBudgetLedgerReport } from '../src/engine';
import { renderBudgetLedgerReport } from '../src/modal';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro, MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL } from '../src/pro';
import { PRO_VALUE_HEADLINE } from '../src/license/pro-value-card';
import manifest from '../manifest.json';

describe('BasesBudgetLedgerPlugin lifecycle', () => {
	it('normalizes settings safely within bounds', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		const normalized = normalizeSettings({
			baseCurrency: ' eur ',
			currencySymbol: '€ ',
			dueSoonDays: 99,
			warningThresholdPct: 120,
			maxEntries: 99999,
			exportFolder: '  Finance/Tax  ',
		});
		expect(normalized.baseCurrency).toBe('EUR');
		expect(normalized.currencySymbol).toBe('€');
		expect(normalized.dueSoonDays).toBe(30);
		expect(normalized.warningThresholdPct).toBe(99);
		expect(normalized.maxEntries).toBe(5000);
		expect(normalized.exportFolder).toBe('Finance/Tax');
	});

	it('loads and unloads cleanly with Free Pro state', async () => {
		const app = new App();
		const plugin = new BasesBudgetLedgerPlugin(app, manifest);
		await plugin.onload();
		expect(plugin.pro).not.toBeNull();
		expect(isPro()).toBe(false);
		expect(plugin.settings.baseCurrency).toBe('USD');
		plugin.onunload();
		expect(plugin.pro).toBeNull();
		expect(plugin.openModals.size).toBe(0);
	});

	it('evaluates an empty vault without throwing', async () => {
		const app = new App();
		const plugin = new BasesBudgetLedgerPlugin(app, manifest);
		await plugin.onload();
		const report = await plugin.evaluateCurrentVault();
		expect(report.scannedEntries).toBe(0);
		expect(report.totalExpense).toBe(0);
		plugin.onunload();
	});

	it('exposes the live GitHub Sponsors native tier URLs and 278+ catalog copy', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
		expect(PRO_VALUE_HEADLINE).toContain('278+');
	});

	it('renders accessible progressbars and supports keyboard open for recurring bills', () => {
		const report = buildBudgetLedgerReport({
			records: [
				{
					path: 'Finance/Hosting.md',
					title: 'Hosting',
					folder: 'Finance',
					tags: ['finance'],
					properties: {
						amount: 80,
						category: 'Software',
						currency: 'USD',
						date: '2026-12-01',
						type: 'expense',
						recurring: 'monthly',
						vendor: 'CloudHost',
					},
				},
			],
			baseCurrency: 'USD',
			currencySymbol: '$',
			currencyRates: { USD: 1 },
			categoryCaps: { Software: 100 },
			amountProperty: 'amount',
			categoryProperty: 'category',
			currencyProperty: 'currency',
			dateProperty: 'date',
			typeProperty: 'type',
			recurringProperty: 'recurring',
			vendorProperty: 'vendor',
			taxProperty: 'tax_deductible',
			scopeFolder: '',
			scopeTag: '',
			dueSoonDays: 7,
			warningThresholdPct: 80,
			maxEntries: 250,
			referenceDateIso: '2026-12-06',
			isPro: false,
		});

		const host = document.createElement('div');
		const onOpenNote = vi.fn();
		renderBudgetLedgerReport(host, report, { onOpenNote });

		expect(host.querySelector('[role="region"][aria-label="Budget ledger summary"]')).not.toBeNull();
		const progress = host.querySelector('[role="progressbar"]');
		expect(progress?.getAttribute('aria-label')).toBe('Software budget usage');
		expect(progress?.getAttribute('aria-valuenow')).toBe('80');

		const billBtn = host.querySelector('.bbl-bill-title') as HTMLElement | null;
		expect(billBtn?.getAttribute('role')).toBe('button');
		expect(billBtn?.getAttribute('tabindex')).toBe('0');
		billBtn?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		expect(onOpenNote).toHaveBeenCalledWith('Finance/Hosting.md');
	});

	it('recovers gracefully when reading an active .base file fails', async () => {
		const app = new App();
		const plugin = new BasesBudgetLedgerPlugin(app, manifest);
		await plugin.onload();

		const baseFile = { path: 'Finance/Ledger.base', extension: 'base' } as never;
		vi.spyOn(app.workspace, 'getActiveFile').mockReturnValue(baseFile);
		vi.spyOn(app.vault, 'cachedRead').mockRejectedValue(new Error('File read error'));

		const report = await plugin.evaluateCurrentVault();
		expect(report.scannedEntries).toBe(0);
		plugin.onunload();
	});
});
