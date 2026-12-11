// queries.js - all the pre-written SQL for Aura (AUREA jewellery shop)
//
// This file is the ONLY place that contains SQL.
//   LISTS   = 3 small lookups of real names (used to fix spelling)
//   Q       = the SQL text itself (one entry per query)
//   QUERIES = the menu of reports the AI can pick from (id + description
//             + which inputs it needs + which Q queries it runs)
//
// To change a query:      edit its entry in Q.
// To add a new question:  add a SQL entry in Q, then add a report in QUERIES
//                         with a clear plain-English "desc" (the AI reads it).
//
// Rules used everywhere:
//   - "Sales" = regular bills only (exchange bills are never counted).
//   - Every value goes in through ? placeholders, never into the SQL text.

'use strict';

// ---------------------------------------------------------------
// STORED QUERIES (written once, by us - the AI only picks one)
// ---------------------------------------------------------------

// Exchange bills: exchange_value > 0 OR old_gold_weight > 0
// OR estimate_type contains 'exchange'. Regular bills are all the rest.
// "Sales" always means regular bills only.

function EXCH(alias) {

    const p = alias ? alias + '.' : '';

    return `(COALESCE(${p}exchange_value,0) > 0 OR COALESCE(${p}old_gold_weight,0) > 0 OR LOWER(COALESCE(${p}estimate_type,'')) LIKE '%exchange%')`;
}

function REG(alias) {
    return `NOT ${EXCH(alias)}`;
}

// Date condition for a range. No range = all days.

function dateClause(range, col, dateOnly) {

    const column = col || 'bill_date';
    const suffix = dateOnly ? '' : ' 00:00:00';

    const parts = [];
    const values = [];

    if (range && range.start) {
        parts.push(`${column} >= ?`);
        values.push(range.start + suffix);
    }

    if (range && range.end) {
        parts.push(`${column} < ?`);
        values.push(range.end + suffix);
    }

    return {
        sql: parts.length ? parts.join(' AND ') : '1=1',
        values
    };
}

function likeValue(name) {
    return '%' + String(name).replace(/[\\%_]/g, m => '\\' + m) + '%';
}

const round2 = n => Math.round(n * 100) / 100;

// Each function returns { sql, values }.

const Q = {

    total(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT COALESCE(SUM(total_amount),0) AS total_sales,
                         COUNT(*) AS bill_count
                  FROM bills
                  WHERE ${REG()} AND ${d.sql}`,
            values: d.values
        };
    },

    category(range, category) {
        const d = dateClause(range);
        return {
            sql: `SELECT COALESCE(SUM(total_amount),0) AS total_sales,
                         COUNT(*) AS bill_count,
                         COALESCE(SUM(gold_weight),0) AS gold_weight_grams
                  FROM bills
                  WHERE ${REG()} AND LOWER(category) = LOWER(?) AND ${d.sql}`,
            values: [category, ...d.values]
        };
    },

    // Every category that has ever sold, with its sales in this period
    // (0 if none), so "lowest category" is honest.
    categories(range) {
        const d = dateClause(range, 'b.bill_date');
        return {
            sql: `SELECT c.category AS category,
                         COALESCE(SUM(b.total_amount),0) AS total_sales,
                         COUNT(b.bill_id) AS bill_count,
                         COALESCE(SUM(b.gold_weight),0) AS gold_weight_grams
                  FROM (SELECT DISTINCT category FROM bills
                        WHERE category IS NOT NULL AND category <> '') c
                  LEFT JOIN bills b
                         ON LOWER(b.category) = LOWER(c.category)
                        AND ${REG('b')} AND ${d.sql}
                  GROUP BY c.category
                  ORDER BY total_sales DESC, c.category ASC
                  LIMIT 50`,
            values: d.values
        };
    },

    product(range, product) {
        const d = dateClause(range);
        return {
            sql: `SELECT COALESCE(SUM(total_amount),0) AS total_sales,
                         COUNT(*) AS bill_count,
                         COALESCE(SUM(gold_weight),0) AS gold_weight_grams
                  FROM bills
                  WHERE ${REG()} AND LOWER(product_name) = LOWER(?) AND ${d.sql}`,
            values: [product, ...d.values]
        };
    },

    topProducts(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT product_name,
                         MIN(category) AS category,
                         COALESCE(SUM(total_amount),0) AS total_sales,
                         COUNT(*) AS bill_count,
                         COALESCE(SUM(gold_weight),0) AS gold_weight_grams
                  FROM bills
                  WHERE ${REG()}
                    AND product_name IS NOT NULL AND product_name <> ''
                    AND ${d.sql}
                  GROUP BY product_name
                  ORDER BY total_sales DESC, product_name ASC
                  LIMIT 5`,
            values: d.values
        };
    },

    goldWeight(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT COALESCE(SUM(gold_weight),0) AS gold_weight_grams,
                         COUNT(*) AS bill_count
                  FROM bills
                  WHERE ${REG()} AND ${d.sql}`,
            values: d.values
        };
    },

    // Counts customers from all bills (regular and exchange).
    uniqueCustomers(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT COUNT(DISTINCT customer_phone) AS unique_customers
                  FROM bills
                  WHERE customer_phone IS NOT NULL AND customer_phone <> ''
                    AND ${d.sql}`,
            values: d.values
        };
    },

    exchange(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT COUNT(*) AS exchange_bill_count,
                         COALESCE(SUM(exchange_value),0) AS total_exchange_value,
                         COALESCE(SUM(balance_payable),0) AS total_balance_payable,
                         COALESCE(SUM(old_gold_weight),0) AS old_gold_weight_grams
                  FROM bills
                  WHERE ${EXCH()} AND ${d.sql}`,
            values: d.values
        };
    },

    topExchange(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT bill_id, bill_date, customer_name, product_name,
                         old_gold_weight, old_gold_purity, total_amount,
                         exchange_value, balance_payable
                  FROM bills
                  WHERE ${EXCH()} AND ${d.sql}
                  ORDER BY exchange_value DESC, bill_id DESC
                  LIMIT 1`,
            values: d.values
        };
    },

    regularVsExchange(range) {
        const d = dateClause(range);
        const E = EXCH();
        return {
            sql: `SELECT
                    COALESCE(SUM(CASE WHEN ${E} THEN 0 ELSE 1 END),0) AS regular_bill_count,
                    COALESCE(SUM(CASE WHEN ${E} THEN 0 ELSE total_amount END),0) AS regular_gross_amount,
                    COALESCE(SUM(CASE WHEN ${E} THEN 0 ELSE COALESCE(balance_payable,0) END),0) AS regular_balance_payable,
                    COALESCE(SUM(CASE WHEN ${E} THEN 1 ELSE 0 END),0) AS exchange_bill_count,
                    COALESCE(SUM(CASE WHEN ${E} THEN total_amount ELSE 0 END),0) AS exchange_gross_amount,
                    COALESCE(SUM(CASE WHEN ${E} THEN COALESCE(exchange_value,0) ELSE 0 END),0) AS exchange_value_total,
                    COALESCE(SUM(CASE WHEN ${E} THEN COALESCE(balance_payable,0) ELSE 0 END),0) AS exchange_balance_payable
                  FROM bills
                  WHERE ${d.sql}`,
            values: d.values
        };
    },

    bestDays(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT DATE_FORMAT(bill_date,'%Y-%m-%d') AS sales_date,
                         COALESCE(SUM(total_amount),0) AS total_sales,
                         COUNT(*) AS bill_count
                  FROM bills
                  WHERE ${REG()} AND ${d.sql}
                  GROUP BY DATE_FORMAT(bill_date,'%Y-%m-%d')
                  ORDER BY total_sales DESC, sales_date DESC
                  LIMIT 3`,
            values: d.values
        };
    },

    avgDaily(range) {
        const d = dateClause(range);
        return {
            sql: `SELECT COALESCE(SUM(total_amount),0) AS total_sales,
                         COUNT(DISTINCT DATE(bill_date)) AS days_with_bills,
                         COALESCE(SUM(total_amount) / NULLIF(COUNT(DISTINCT DATE(bill_date)),0),0) AS avg_daily_sales
                  FROM bills
                  WHERE ${REG()} AND ${d.sql}`,
            values: d.values
        };
    },

    customerSummary(range, name) {
        const d = dateClause(range);
        return {
            sql: `SELECT COUNT(*) AS bill_count,
                         COALESCE(SUM(total_amount),0) AS total_bill_amount,
                         COALESCE(SUM(exchange_value),0) AS total_exchange_value
                  FROM bills
                  WHERE LOWER(customer_name) LIKE LOWER(?) AND ${d.sql}`,
            values: [likeValue(name), ...d.values]
        };
    },

    customerBills(range, name) {
        const d = dateClause(range);
        return {
            sql: `SELECT bill_id, bill_date, customer_name, category, product_name,
                         gold_weight, total_amount, exchange_value, balance_payable
                  FROM bills
                  WHERE LOWER(customer_name) LIKE LOWER(?) AND ${d.sql}
                  ORDER BY bill_date DESC, bill_id DESC
                  LIMIT 30`,
            values: [likeValue(name), ...d.values]
        };
    },

    goldRateOn(date) {
        return {
            sql: `SELECT rate_date, rate_22k
                  FROM gold_rates
                  WHERE rate_date <= ?
                  ORDER BY rate_date DESC
                  LIMIT 1`,
            values: [date]
        };
    },

    goldRateLatest() {
        return {
            sql: `SELECT rate_date, rate_22k
                  FROM gold_rates
                  ORDER BY rate_date DESC
                  LIMIT 1`,
            values: []
        };
    },

    goldRateTrend(range) {
        const d = dateClause(range, 'rate_date', true);
        return {
            sql: `SELECT rate_date, rate_22k
                  FROM gold_rates
                  WHERE ${d.sql}
                  ORDER BY rate_date DESC
                  LIMIT 60`,
            values: d.values
        };
    }

};

const q = (name, query) => ({ name, sql: query.sql, values: query.values });

const one = query => [q('results', query)];

const dayOf = v => String(v).slice(0, 10);

// The report list. The AI only ever sees id + description + inputs.
//   needs: inputs the question must contain
//   range: false = this report ignores the period
//   compare: needs a period to compare with the one before it
//   build: gives the stored SQL; post: optional server-side calculations

const QUERIES = {

    total_sales: {
        desc: 'Total sales amount and number of bills (normal bills only) for a period',
        needs: [],
        build: a => one(Q.total(a.range))
    },

    category_sales: {
        desc: 'Sales of ONE named jewellery category (e.g. necklaces) for a period',
        needs: ['category'],
        build: a => one(Q.category(a.range, a.category))
    },

    category_ranking: {
        desc: 'All categories ranked by sales, highest first (use for highest / lowest / best / worst category)',
        needs: [],
        build: a => one(Q.categories(a.range))
    },

    product_sales: {
        desc: 'Sales of ONE named product / model for a period',
        needs: ['product'],
        build: a => one(Q.product(a.range, a.product))
    },

    top_products: {
        desc: 'Top 5 best-selling products / models by sales amount',
        needs: [],
        build: a => one(Q.topProducts(a.range))
    },

    gold_weight_sold: {
        desc: 'Total grams of gold sold (normal bills only)',
        needs: [],
        build: a => one(Q.goldWeight(a.range))
    },

    unique_customers: {
        desc: 'Number of different customers (by phone number)',
        needs: [],
        build: a => one(Q.uniqueCustomers(a.range))
    },

    exchange_summary: {
        desc: 'Gold exchange bills: how many, total exchange value, balance payable',
        needs: [],
        build: a => one(Q.exchange(a.range))
    },

    top_exchange_bill: {
        desc: 'The gold exchange bill with the highest exchange value',
        needs: [],
        build: a => one(Q.topExchange(a.range))
    },

    regular_vs_exchange: {
        desc: 'Comparison of regular bills versus exchange bills (counts, amounts, balance)',
        needs: [],
        build: a => one(Q.regularVsExchange(a.range))
    },

    best_sales_day: {
        desc: 'The day with the highest sales (top 3 days)',
        needs: [],
        build: a => one(Q.bestDays(a.range))
    },

    avg_daily_sales: {
        desc: 'Average sales per day (days that had bills)',
        needs: [],
        build: a => one(Q.avgDaily(a.range))
    },

    period_compare: {
        desc: 'Sales of a period compared with the period just before it (e.g. this month vs last month)',
        needs: [],
        compare: true,
        build: a => [
            q('current', Q.total(a.range)),
            q('previous', Q.total(a.prevRange))
        ],
        post: (res, a) => {

            const cur = res.current[0] || {};
            const prev = res.previous[0] || {};

            const curSales = cur.total_sales || 0;
            const prevSales = prev.total_sales || 0;

            const diff = round2(curSales - prevSales);

            return {
                current_period: a.range.label,
                current_sales: curSales,
                current_bill_count: cur.bill_count || 0,
                previous_period: a.prevRange.label,
                previous_sales: prevSales,
                previous_bill_count: prev.bill_count || 0,
                difference: diff,
                percent_change: prevSales > 0 ? round2(diff / prevSales * 100) : null,
                trend: diff > 0 ? 'increased' : diff < 0 ? 'decreased' : 'unchanged',
                calculated_by_server: 'difference and percent_change'
            };
        }
    },

    focus_category: {
        desc: 'Which category the shop should focus on (biggest sales drop vs the period before)',
        needs: [],
        compare: true,
        build: a => [
            q('current', Q.categories(a.range)),
            q('previous', Q.categories(a.prevRange))
        ],
        post: (res, a) => {

            const prevMap = new Map(
                res.previous.map(r => [String(r.category).toLowerCase(), r])
            );

            const rows = res.current.map(r => {

                const p = prevMap.get(String(r.category).toLowerCase());
                const prevSales = p ? p.total_sales : 0;

                return {
                    category: r.category,
                    current_sales: r.total_sales,
                    previous_sales: prevSales,
                    change: round2(r.total_sales - prevSales)
                };
            });

            const drops = rows
                .filter(r => r.change < 0 && r.previous_sales > 0)
                .sort((x, y) => x.change - y.change);

            const lowest = [...rows].sort(
                (x, y) => x.current_sales - y.current_sales
            )[0];

            const pick = drops[0] || lowest || null;

            return {
                current_period: a.range.label,
                previous_period: a.prevRange.label,
                focus_category: pick ? pick.category : null,
                reason: drops[0]
                    ? 'biggest sales drop compared with the previous period'
                    : 'no category dropped, so this is the lowest-earning category',
                current_sales: pick ? pick.current_sales : 0,
                previous_sales: pick ? pick.previous_sales : 0,
                change: pick ? pick.change : 0,
                percent_change: pick && pick.previous_sales > 0
                    ? round2(pick.change / pick.previous_sales * 100)
                    : null,
                all_categories: rows,
                calculated_by_server: 'change and percent_change'
            };
        },
        _empty: d => !d.focus_category
    },

    business_summary: {
        desc: 'Short business summary: total sales, categories, top products, gold sold, exchange bills',
        needs: [],
        summary: true,
        build: a => {

            const list = [
                q('total', Q.total(a.range)),
                q('categories', Q.categories(a.range)),
                q('top_products', Q.topProducts(a.range)),
                q('gold_weight', Q.goldWeight(a.range)),
                q('exchange', Q.exchange(a.range))
            ];

            if (a.prevRange) list.push(q('previous_total', Q.total(a.prevRange)));

            return list;
        },
        post: (res, a) => {

            const cur = res.total[0] || {};

            const data = {
                total_sales: cur.total_sales || 0,
                bill_count: cur.bill_count || 0,
                gold_weight_grams: (res.gold_weight[0] || {}).gold_weight_grams || 0,
                categories: res.categories,
                top_products: res.top_products,
                exchange: res.exchange[0] || {}
            };

            if (res.previous_total) {

                const prevSales = (res.previous_total[0] || {}).total_sales || 0;
                const diff = round2(data.total_sales - prevSales);

                data.previous_period = a.prevRange.label;
                data.previous_sales = prevSales;
                data.difference = diff;
                data.percent_change = prevSales > 0 ? round2(diff / prevSales * 100) : null;
                data.calculated_by_server = 'difference and percent_change';
            }

            return data;
        }
    },

    customer_bills: {
        desc: 'Bills / purchase history of ONE named customer',
        needs: ['customer'],
        build: a => [
            q('summary', Q.customerSummary(a.range, a.customer)),
            q('bills', Q.customerBills(a.range, a.customer))
        ],
        post: (res, a) => {

            const s = res.summary[0] || {};
            const count = s.bill_count || 0;

            return {
                customer_searched: a.customer,
                bill_count: count,
                total_bill_amount: s.total_bill_amount || 0,
                total_exchange_value: s.total_exchange_value || 0,
                bills: res.bills,
                note: count > res.bills.length
                    ? `Showing the latest ${res.bills.length} bills only.`
                    : undefined,
                _empty: count === 0,
                _emptyMessage: `I couldn't find any bills for "${a.customer}". Please check the spelling of the name.`
            };
        }
    },

    gold_rate_on_date: {
        desc: 'The 22K gold rate on one date (use "date", not "range")',
        needs: ['date'],
        range: false,
        build: a => one(Q.goldRateOn(a.date)),
        post: (res, a) => {

            const r = res.results[0];

            if (!r) {
                return {
                    requested_date: a.date,
                    available: false,
                    note: 'No gold rate is recorded on or before this date.'
                };
            }

            const rateDate = dayOf(r.rate_date);
            const exact = rateDate === a.date;

            return {
                requested_date: a.date,
                rate_date: rateDate,
                rate_22k_per_gram: r.rate_22k,
                available: true,
                exact_date_match: exact,
                note: exact
                    ? undefined
                    : `No rate is recorded for ${a.date}, so this is the nearest earlier rate (from ${rateDate}).`
            };
        }
    },

    gold_rate_latest: {
        desc: 'The most recent / today\'s 22K gold rate',
        needs: [],
        range: false,
        build: () => one(Q.goldRateLatest()),
        post: (res, a) => {

            const r = res.results[0];

            if (!r) return { available: false, note: 'No gold rates are recorded yet.' };

            const rateDate = dayOf(r.rate_date);

            return {
                rate_date: rateDate,
                rate_22k_per_gram: r.rate_22k,
                available: true,
                note: rateDate === a.today
                    ? undefined
                    : `Today's rate is not recorded yet. This is the latest rate, from ${rateDate}.`
            };
        }
    },

    gold_rate_trend: {
        desc: '22K gold rates over a period (list of daily rates)',
        needs: [],
        build: a => one(Q.goldRateTrend(a.range)),
        post: res => ({
            results: res.results,
            note: res.results.length >= 60 ? 'Showing the latest 60 rates only.' : undefined,
            _empty: res.results.length === 0
        })
    }

};

// Real names from the database, used only to fix spelling
// (e.g. "necklase" -> "Necklace"). Cached by chatbot.js for 10 minutes.

const LISTS = {

    categories: `
        SELECT DISTINCT category FROM products
        WHERE category IS NOT NULL AND category <> ''
        UNION
        SELECT DISTINCT category FROM bills
        WHERE category IS NOT NULL AND category <> ''
        LIMIT 100
    `,

    products: `
        SELECT DISTINCT product_name FROM products
        WHERE product_name IS NOT NULL AND product_name <> ''
        UNION
        SELECT DISTINCT product_name FROM bills
        WHERE product_name IS NOT NULL AND product_name <> ''
        LIMIT 200
    `,

    customers: `
        SELECT DISTINCT customer_name FROM bills
        WHERE customer_name IS NOT NULL AND customer_name <> ''
        LIMIT 5000
    `

};

module.exports = { QUERIES, Q, EXCH, REG, LISTS, dateClause };
