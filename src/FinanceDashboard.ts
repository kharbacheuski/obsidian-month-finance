import { App, getLanguage, MarkdownView, TFile } from "obsidian";
import { CURRENT_LOCALE } from "./locale";
import { FinanceStats, Transaction } from "./types";
import { FinanceTrackerSettings, resolveCurrencySymbol } from "./settings";
import { computeStats, createSavingsMatcher } from "./analytics";
import { parseTransactions } from "./parser";
import { StatCard, StatCardOptions } from "./components/StatCard";
import { CategoryChart } from "./components/CategoryChart";
import { BudgetChart } from "./components/BudgetChart";
import { TopExpensesTable } from "./components/TopExpensesTable";
import { EmptyState } from "./components/EmptyState";
import { getBudgetRows } from "./utils/budget.utils";
import { getTopExpenses } from "./utils/top-expenses.utils";
import { getCategoryColors } from "./utils/tags.utils";

const NUMBER_LOCALE = getLanguage() || "ru-RU";

export default class FinanceDashboard {
    private app: App;
    private file: TFile;
    private settings: FinanceTrackerSettings;
    private container: HTMLElement | null = null;
    private stats: FinanceStats | null = null;
    private currency: string = "₽";
    private savingsCategories: string[] | undefined;
    private totalSavings: string[] = [];
    private carryOver = 0;
    private budgets = new Map<string, number>();
    private transactions: Transaction[] = [];
    private renderId = 0;
    // Kept on the instance so the accordion state survives dashboard re-renders.
    private topExpensesCollapsed = false;
    private budgetCollapsed = false;

    constructor(app: App, file: TFile, settings: FinanceTrackerSettings) {
        this.app = app;
        this.file = file;
        this.settings = settings;
    }

    async mount(el: HTMLElement): Promise<void> {
        const table = this.findFinanceTable(el);
        const existing = el.querySelector<HTMLElement>(".finance-dashboard");

        if (existing) {
            this.container = existing;
            if (table && this.container.parentElement === table.parentElement && table.previousSibling !== this.container) {
                table.parentElement!.insertBefore(this.container, table);
            }
        } else {
            this.container = el.createDiv({ cls: "finance-dashboard" });
            if (table?.parentElement) {
                table.parentElement.insertBefore(this.container, table);
            } else {
                el.appendChild(this.container);
            }
        }

        await this.refresh();
    }

    private findFinanceTable(el: HTMLElement): HTMLTableElement | null {
        const tables = Array.from(el.querySelectorAll("table"));
        for (const table of tables) {
            const headerRow = table.querySelector("tr");
            if (!headerRow) continue;
            const headerText = Array.from(headerRow.querySelectorAll("th, td"))
                .map((c) => (c.textContent ?? "").trim().toLowerCase().replace(/\s+/g, ""))
                .join(" ");
            if (headerText.includes("сумма") || headerText.includes("amount") || headerText.includes("sum")) {
                return table;
            }
        }
        return null;
    }

    remove(): void {
        this.container?.remove();
        this.container = null;
    }

    isAttached(): boolean {
        return !!this.container && this.container.isConnected;
    }

    async refresh(): Promise<void> {
        if (!this.container) return;

        const id = ++this.renderId;
        const cache = this.app.metadataCache.getFileCache(this.file);
        const fm = cache?.frontmatter
        this.currency = fm?.currency || resolveCurrencySymbol(this.settings);
        this.savingsCategories = [
            ...(this.parseSavingsCategories(fm?.savingsCategory) ?? []),
            ...this.parseExtraSavingsCategories(this.settings.extraSavingsCategories),
        ];
        this.totalSavings = this.parseTotalSavings(fm?.totalSavings);
        this.carryOver = this.parseNumber(fm?.carryOver);
        this.budgets = this.parseBudgets(fm?.budget);

        const content = await this.readContent();
        if (id !== this.renderId) return;

        this.transactions = parseTransactions(content);
        this.stats = computeStats(this.transactions, {
            savingsCategories: this.savingsCategories,
            excludeSavingsFromAverage: this.settings.excludeSavingsFromAverage,
            excludeFromAverageCategories: this.parseExcludedCategories(this.settings.excludeFromAverageCategories),
            daysInMonth: this.settings.daysInMonth,
        });
        this.render();
    }

    private async readContent(): Promise<string> {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (view && view.file === this.file && view.getMode() === "source") {
            return view.editor.getValue();
        }
        return this.app.vault.cachedRead(this.file);
    }

    private parseSavingsCategories(raw: unknown): string[] | undefined {
        if (typeof raw === "string") return [raw];
        if (Array.isArray(raw)) return raw.filter((x): x is string => typeof x === "string");
        return undefined;
    }

    private parseExtraSavingsCategories(raw: string): string[] {
        return this.parseCategoryList(raw);
    }

    private parseExcludedCategories(raw: string): string[] {
        return this.parseCategoryList(raw);
    }

    private parseCategoryList(raw: string): string[] {
        return raw
            .split(/[\n,;]+/)
            .map((item) => item.trim())
            .filter(Boolean);
    }

    private parseNumber(raw: unknown): number {
        const value = typeof raw === "number" ? raw : parseFloat(String(raw));
        return Number.isFinite(value) ? value : 0;
    }

    private parseBudgets(raw: unknown): Map<string, number> {
        const result = new Map<string, number>();
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;

        for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
            const name = key.trim();
            const amount = this.parseNumber(value);
            if (!name || amount <= 0) continue;
            result.set(name, amount);
        }
        return result;
    }

    private parseTotalSavings(raw: unknown): string[] {
        const items = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
        const result: string[] = [];
        for (const item of items) {
            const entry = this.formatSavingsEntry(item);
            if (entry) result.push(entry);
        }
        return result;
    }

    private formatSavingsEntry(raw: unknown): string | null {
        if (typeof raw === "number" && Number.isFinite(raw)) {
            return this.formatAmount(raw);
        }
        if (typeof raw === "string") {
            const text = raw.trim();
            if (!text) return null;
            if (/[a-zа-яё]/i.test(text)) return text;
            const amount = parseFloat(text.replace(/[\s\u00a0]/g, ""));
            return Number.isFinite(amount) ? this.formatAmount(amount) : text;
        }
        return null;
    }

    private render(): void {
        if (!this.container) return;
        this.container.empty();

        if (!this.stats || this.stats.count === 0) {
            new EmptyState({
                title: CURRENT_LOCALE.emptyTitle,
                hint: CURRENT_LOCALE.emptyHint,
            }).render(this.container);
            return;
        }

        this.renderOverviewCards();

        const categoryStats = [...this.stats.categories, ...this.stats.savingsCategories];

        // One palette for both charts so a category keeps the same color everywhere.
        const colorMap = getCategoryColors([
            ...categoryStats.map((cat) => cat.category),
            ...this.budgets.keys(),
        ]);

        this.renderCategoryChart(colorMap);
        this.renderBudgetChart(colorMap);
        this.renderTopExpenses(colorMap);
    }

    private renderOverviewCards(): void {
        const grid = this.container!.createDiv({ cls: "finance-cards" });

        const balance = this.carryOver + this.stats!.totalIncome - this.stats!.totalExpense;
        const savedThisMonth = this.stats!.savings;

        const cards: StatCardOptions[] = [
            {
                icon: "trending-up",
                label: CURRENT_LOCALE.earnedThisMonth,
                value: this.formatAmount(this.stats!.totalIncome),
                sub: this.carryOver > 0 ? `${CURRENT_LOCALE.carryOverLabel}: ${this.formatAmount(this.carryOver)}` : undefined,
                tone: "pos",
            },
            {
                icon: "trending-down",
                label: CURRENT_LOCALE.spentThisMonth,
                value: this.formatAmount(this.stats!.totalExpense),
                tone: "neg",
                sub: `${CURRENT_LOCALE.expenseExclSavings}: ${this.formatAmount(this.stats!.expenseExclSavings)}`,
            },
            {
                icon: "calendar",
                label: CURRENT_LOCALE.avgDailyExpense,
                value: this.formatAmount(this.stats!.avgDailyExpense),
                sub: `${CURRENT_LOCALE.nonZeroAvgDailyExpense}: ${this.formatAmount(this.stats!.nonZeroAvgDailyExpense)}`,
            },
            {
                icon: "wallet",
                label: CURRENT_LOCALE.balanceLabel,
                value: this.formatAmount(balance),
            },
            {
                icon: "piggy-bank",
                label: CURRENT_LOCALE.savingsLabel,
                value: this.totalSavings.length
                    ? this.totalSavings.join(" / ")
                    : this.formatAmount(savedThisMonth),
                sub: this.totalSavings.length && savedThisMonth !== 0
                    ? `${CURRENT_LOCALE.savings}: ${this.formatAmount(savedThisMonth)}`
                    : undefined,
                tone: !this.totalSavings.length && savedThisMonth !== 0
                    ? (savedThisMonth > 0 ? "pos" : "neg")
                    : "",
            },
        ];

        for (const opts of cards) {
            new StatCard(opts).render(grid);
        }
    }

    private renderCategoryChart(colorMap: Map<string, string>): void {
        new CategoryChart({
            title: CURRENT_LOCALE.categoriesTitle,
            emptyText: CURRENT_LOCALE.emptyChart,
            categories: this.stats!.categories,
            totalExpense: this.stats!.expenseExclSavings,
            formatAmount: (value) => this.formatAmount(value),
            colorMap,
        }).render(this.container!);
    }

    private renderBudgetChart(colorMap: Map<string, string>): void {
        if (!this.settings.showBudget || !this.budgets.size) return;

        const rows = getBudgetRows(
            this.transactions,
            this.budgets,
            createSavingsMatcher(this.savingsCategories),
        );
        if (!rows.length) return;

        new BudgetChart({
            title: CURRENT_LOCALE.budgetChartTitle,
            emptyText: CURRENT_LOCALE.budgetChartEmpty,
            totalLabel: CURRENT_LOCALE.budgetTotalLabel,
            remainingLabel: CURRENT_LOCALE.budgetRemaining,
            overLabel: CURRENT_LOCALE.budgetOver,
            doneLabel: CURRENT_LOCALE.budgetDone,
            rows,
            formatAmount: (value) => this.formatAmount(value),
            colorMap,
            collapsed: this.budgetCollapsed,
            onToggle: (collapsed) => {
                this.budgetCollapsed = collapsed;
            },
        }).render(this.container!);
    }

    private renderTopExpenses(colorMap: Map<string, string>): void {
        if (!this.settings.showTopExpenses) return;

        const rows = getTopExpenses(
            this.transactions,
            this.settings.topExpensesCount,
            createSavingsMatcher(this.savingsCategories),
        );

        new TopExpensesTable({
            title: CURRENT_LOCALE.topExpensesTitle,
            emptyText: CURRENT_LOCALE.topExpensesEmpty,
            columnExpense: CURRENT_LOCALE.topExpensesColumnExpense,
            columnDay: CURRENT_LOCALE.topExpensesColumnDay,
            columnAmount: CURRENT_LOCALE.topExpensesColumnAmount,
            operationsLabel: CURRENT_LOCALE.topExpensesOperations,
            shownSumLabel: CURRENT_LOCALE.topExpensesShownSum,
            rows,
            totalExpense: this.stats!.expenseExclSavings,
            formatAmount: (value) => this.formatAmount(value),
            colorMap,
            collapsed: this.topExpensesCollapsed,
            onToggle: (collapsed) => {
                this.topExpensesCollapsed = collapsed;
            },
        }).render(this.container!);
    }

    private formatAmount(value: number): string {
        const abs = Math.abs(value).toLocaleString(NUMBER_LOCALE, { maximumFractionDigits: 2 });
        const prefix = value < 0 ? "−" : "";
        return `${prefix}${abs} ${this.currency}`;
    }
}
