# Month Finance

A personal finance plugin for Obsidian. Your data lives in a plain Markdown table, and the plugin renders **card sections below it**: how much you spent this month, average daily spending, how much went into savings, and a bar chart of spending by category.

## Features

- 📝 **The table stays plain Markdown** — the source of truth remains a regular Markdown table; the plugin never edits or hides it.
- 💸 **Spent this month** and **average daily spending** — the card shows total spending, with spending excluding savings as a subtitle. The average divides by the number of days elapsed according to the table, while "non-zero days" divides by the days that actually had expenses.
- 💰 **Earned this month and balance** — income for the month, plus a balance card that adds the optional `carryOver` (left over from last month) to income and subtracts expenses.
- 🐷 **Savings in multiple currencies** — a card listing balances from the `totalSavings` frontmatter field (e.g. `0.40 ETH`, `1500 USD`), with the amount saved this month as a smaller line. Without `totalSavings`, the net amount saved this month is shown large.
- 📈 **Spending by category bar chart** — horizontal bars with percentages and stable category colors. Dotted categories (`Food.Groceries`) collapse into a single row split into colored segments.
- 🎯 **Budget by category** — a collapsible column chart: limits are set in the frontmatter, and the fill shows how much of each limit is spent.
- 🏆 **Top expenses** — a table of the month's largest expenses with amounts and their share of total spending; it collapses into an accordion.
- 🎨 **Obsidian-style UI** — uses the theme's CSS variables (dark and light) and adapts to mobile screens.

## Usage

1. Install the plugin and enable it.
2. Click the wallet icon in the ribbon or run the **"Create finance note"** command — a note named with the current date (e.g. `11.11.2026.md`) is created with a ready-to-use table.
3. Record transactions in the table. The cards update automatically.

## Settings

The plugin adds a settings tab (**Settings → Month Finance**):

- **Currency** — BYN, USD, EUR, RUB, or a custom symbol. Used on the cards when a note does not define its own currency in the frontmatter.
- **Custom currency symbol** — shown when the currency is set to "Custom".
- **Exclude savings from average** — when enabled (the default), savings transfers are not counted in average daily spending.
- **Extra savings categories** — your own comma-separated keywords that the plugin also treats as savings.
- **Exclude categories from average daily spending** — comma-separated categories whose amounts are left out of the **Average daily spending** calculation. They still count in totals and charts; subcategories are covered too (`Food` also excludes `Food.Groceries`).
- **Days in month** — the divisor for average daily spending when the table has no day filled in.

The **Dashboard sections** group contains toggles that remove whole blocks from the note:

- **Show budget** — enables the collapsible "Budget by category" block. The limits themselves are set in the note (frontmatter `budget`), not in settings, because they belong to a specific month.
- **Show top expenses** — enables the collapsible table with the month's largest expenses.
- **Rows in the top expenses table** — the number of rows, entered manually (1 to 100, default 5). Disabled while the table is turned off.

## Table format

The table must be in a note with `finance: true` in its frontmatter. Columns are recognized by their headers (English/Russian):

| Column   | Header examples         | Description                                    |
| -------- | ----------------------- | ---------------------------------------------- |
| Day      | `Day`, `День`           | Day of month (1–31). If empty, the closest preceding day is used |
| Category | `Category`, `Категория` | For example: Groceries, Savings                |
| Name     | `Name`, `Название`      | What the transaction is                        |
| Amount   | `Amount`, `Сумма`       | Number; `−` = expense, `+` = income            |

```md
---
finance: true
currency: "₽"
---

| Day | Category  | Name                | Amount |
| :--: | :-------- | :------------------ | -----: |
|  01  | Salary    | Monthly salary      |  50000 |
|  03  | Groceries | Weekly groceries    |  -1200 |
|  08  | Savings   | Transfer to savings |  -2000 |
```

Columns can be in any order; **Amount is required**. The transaction type is determined by the sign of the amount. The currency is set in the frontmatter (`currency`); if it is not set, the currency from the plugin settings is used.

If the "Day" column is empty in a row, the plugin uses the **closest preceding day** — the last day filled in above the row. This means you don't have to number every row in a series of expenses on the same date:

```md
| Day | Category  | Name             | Amount |
| :--: | :-------- | :--------------- | -----: |
|  03  | Groceries | Weekly groceries |  -1200 |
|      | Cafe      | Lunch            |    -15 |
|      | Transport | Metro            |     -2 |
```

### Categories and subcategories

Categories can be hierarchical using dots: `Food.Groceries`, `Food.Restaurants`, `Food.Groceries.Dairy`. On the bar chart, all subcategories of the same parent (`Food`) are shown as **one row**, split into segments in shades of the parent's color. Hover over a segment to see a tooltip with the subcategory name and its spending; hover over the row label to see the breakdown across all subcategories.

```md
| Day | Category         | Name                | Amount |
| :--: | :--------------- | :------------------ | -----: |
|  02  | Food.Groceries   | Weekly groceries    |  -1200 |
|  05  | Food.Restaurants | Dinner with friends |   -800 |
```

### Budget by category

You can give categories a monthly limit in the note's frontmatter — in the `budget` field. The limit is specified for a top-level category (without subcategories):

```yaml
---
finance: true
currency: "₽"
budget:
    Food: 5000
    Transport: 1000
    Entertainment: 2000
---
```

The dashboard then shows a separate **"Budget by category" column chart**. All columns have the same height (100% = limit), and the fill shows how much of the limit has been spent:

- the fill color matches the category color in the "Spending by category" chart;
- under each column are the category name and the limit amount, with the usage percentage above;
- when a limit is exceeded, the overrun is shown next to the percentage in parentheses (`132% (−600 ₽)`), in red;
- hovering over a column shows a tooltip: spent / limit, percentage, remaining or overrun;
- the card header shows the total across all budgets with an overall progress bar.

Budgets are compared against spending **excluding savings**. If a category has a limit but no spending yet, it is still shown at 0%.

**Hierarchical categories.** Budgets understand dot notation just like the main chart:

- a limit on a parent (`Food: 5000`) covers all its subcategories — `Food.Groceries`, `Food.Restaurants`, and so on;
- a limit on a subcategory (`Food.Groceries: 2000`) counts only its spending;
- you can set both at once — the chart will show two separate columns: the total for `Food` and a separate one for `Food.Groceries`;
- a subcategory takes its parent's color, so you can visually tell which group it belongs to.

**Savings.** Savings categories can also have an amount in `budget` — this becomes a "save this month" goal:

```yaml
budget:
    Savings: 5000
```

It is calculated from actual transfers into savings: only contributions count toward the goal, and withdrawals do not reduce it. For these columns the logic is inverted: once the goal is reached (100% and above), the percentage turns green and the tooltip says "Goal reached" instead of "Over budget".

The chart can be disabled in the plugin settings (**Dashboard sections → "Show budget"**). The block collapses when you click its header — just like the "Top expenses" table: the header on the right shows the overall budget usage percentage (in red when over budget).

### Top expenses

Below the charts, a **"Top expenses"** table lists the month's largest expenses:

- rows are sorted by amount, with each expense's share of total spending (excluding savings) shown next to it;
- identical operations (same "Name" and "Category") are merged into one row, and the "Day" column then shows `×N` — the number of operations (hover to see the exact value);
- the colored dot on the left matches the category color in the "Spending by category" chart;
- the header on the right shows the sum of the listed expenses;
- clicking the header collapses and expands the table (accordion).

The number of rows and whether the table is shown are configured in the **Dashboard sections** settings. If the table has no "Name" column, the category is used instead of the description.

### Average daily spending

- **Average daily spending** = spending excluding savings ÷ the number of days elapsed according to the table (the last day that appears in the table). If the table has entries on the 1st, 2nd, 7th, and 8th, the sum is divided by 8. You can include savings in this calculation in the settings.
- **Non-zero-days average** = spending excluding savings ÷ the number of days that actually had spending. For the same example, it divides by 4 (there was no spending on the 3rd–6th).

Amounts from categories listed in **Exclude categories from average daily spending** (plugin settings) are subtracted from the numerator of both averages and do not count as spending days for the non-zero-days average.

If the "Day" column is empty, the average is calculated using the number of days from the settings (30 by default).

### Savings

Spending in savings categories is not included in "Spent this month" or the bar chart — it is summed up in "Savings this month" and shown as a small line on the savings card. By default, categories containing the following are recognized: _сбережен_, _накоплен_, _savings_, _сэйвинг_, _сейвинг_, _вклад_, _инвест_, _копилка_. You can set your own category in the frontmatter:

```yaml
---
finance: true
currency: "₽"
savingsCategory: "Savings"
---
```

**Withdrawing from savings.** If a savings category has a negative amount, it is treated as "took money out of savings", and the amount is subtracted from the month's savings:

| Day | Category | Name                  | Amount |
| :--: | :-------- | :-------------------- | -----: |
|  08  | Savings  | Moved to piggy bank   |   -300 |
|  20  | Savings  | Withdrew from savings |    700 |

The result for "Savings this month" is `300 − 700 = −400`, and the tooltip on the savings card shows that negative value.

Withdrawals are not counted in the budget chart: the goal shows only how much was actually put aside. For example, if you withdrew 500 and then deposited 300, the budget shows `300` (300 out of 5000, 6%), not `−200` and not `0`.

Your current total savings are set in the `totalSavings` frontmatter field — either as a single amount in the base currency or as a list in different currencies (each entry is `amount CURRENCY`):

```yaml
---
finance: true
currency: "₽"
totalSavings:
    - 0.40 ETH
    - 1500 USD
    - 2500 BYN
---
```

These values are shown large on the "Savings" card, with "saved this month" in smaller text beneath them. If `totalSavings` is not set, the card simply shows the amount saved this month.

## Development

```bash
npm install
npm run dev      # watch build to out/main.js
npm run build    # production build with type checking
```

## License

MIT
