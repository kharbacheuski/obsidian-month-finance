import { Transaction, TransactionType } from "./types";

type ColumnKey = "category" | "name" | "amount" | "day";

const HEADER_ALIASES: Record<ColumnKey, string[]> = {
    category: ["категория", "category", "кат", "статья"],
    name: ["название", "name", "название траты", "описание", "трата", "детали"],
    amount: ["сумма", "amount", "sum", "цена", "стоимость"],
    day: ["день", "day", "день месяца", "число", "дата"],
};

function normalizeHeader(text: string): string {
    return text
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(/[^\p{L}\p{N}/]/gu, "");
}

function matchHeader(header: string): ColumnKey | null {
    const norm = normalizeHeader(header);
    for (const [key, aliases] of Object.entries(HEADER_ALIASES) as [ColumnKey, string[]][]) {
        for (const alias of aliases) {
            if (norm.includes(normalizeHeader(alias))) return key;
        }
    }
    return null;
}

function splitRow(row: string): string[] {
    const trimmed = row.replace(/^\s*\|/, "").replace(/\|\s*$/, "");
    return trimmed.split("|").map((cell) => cell.trim());
}

function isSeparatorRow(row: string): boolean {
    return splitRow(row).every((cell) => /^:?-+:?$/.test(cell));
}

function parseType(amount: number): TransactionType {
    return Math.sign(amount) == -1 ? "expense" : "income";
}

function parseAmount(text: string): number {
    let cleaned = text.replace(/\s/g, "").replace(/[^\d.,\-+]/g, "");
    if (!cleaned) return 0;

    if (cleaned.includes(",") && cleaned.includes(".")) {
        // 1.200,50 -> 1200.50
        cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else if (cleaned.includes(",")) {
        cleaned = cleaned.replace(",", ".");
    }

    return parseFloat(cleaned) || 0;
}

function parseDay(text: string): number {
    const match = text.match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
}

function tryParseTable(rows: string[]): Transaction[] | null {
    let headerIdx = -1;
    for (let i = 0; i < rows.length; i++) {
        if (!isSeparatorRow(rows[i])) {
            headerIdx = i;
            break;
        }
    }
    if (headerIdx === -1) return null;

    const headerCells = splitRow(rows[headerIdx]);
    const columns = new Map<ColumnKey, number>();
    headerCells.forEach((cell, idx) => {
        const key = matchHeader(cell);
        if (key && !columns.has(key)) columns.set(key, idx);
    });

    if (!columns.has("amount")) return null;
    if (!columns.has("category") && !columns.has("name")) return null;

    const transactions: Transaction[] = [];
    // A row without a day inherits the closest day above it, so a series of
    // expenses on the 3rd does not need "03" repeated on every line.
    let lastDay = 0;

    for (let i = headerIdx + 1; i < rows.length; i++) {
        if (isSeparatorRow(rows[i])) continue;
        const cells = splitRow(rows[i]);
        if (cells.length < 2) continue;

        const get = (key: ColumnKey): string => {
            const idx = columns.get(key);
            return idx === undefined ? "" : (cells[idx] ?? "").trim();
        };

        let amount = parseAmount(get("amount"));
        let type = parseType(amount);

        if (amount === 0 && !type) continue;

        const category = get("category") || "Без категории";
        const rowDay = parseDay(get("day"));
        if (rowDay > 0) lastDay = rowDay;
        const day = rowDay > 0 ? rowDay : lastDay;
        const name = get("name");

        transactions.push({ day, type, category, amount, name: name || undefined });
    }

    return transactions;
}

export function parseTransactions(content: string): Transaction[] {
    const lines = content.split(/\r?\n/);
    const tables: string[][] = [];
    let current: string[] | null = null;

    for (const line of lines) {
        const trimmed = line.trim();
        const isRow = trimmed.startsWith("|") && (trimmed.match(/\|/g)?.length ?? 0) >= 2;

        if (isRow) {
            if (!current) current = [];
            current.push(trimmed);
        } else if (current) {
            tables.push(current);
            current = null;
        }
    }
    if (current) tables.push(current);

    for (const table of tables) {
        const parsed = tryParseTable(table);
        if (parsed) return parsed;
    }

    return [];
}
