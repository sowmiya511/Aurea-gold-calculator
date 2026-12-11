
require("dotenv").config();

const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");

const app = express();

// PDF INVOICE STORAGE
const invoicesDir = path.join(__dirname, "invoices");

if (!fs.existsSync(invoicesDir)) {
    fs.mkdirSync(invoicesDir);
}

const GOLD_API_URL = "https://api.dharun.dev/v1/bullion";

app.use(cors());
app.use(express.json());

const chat = require('./chatbot');
app.post('/api/chat', chat);



// LOGIN (checks username and password from the .env file)
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (username === process.env.APP_USER && password === process.env.APP_PASS) {
    return res.json({ ok: true });
  }
  res.status(401).json({ ok: false });
});

// DISABLE CACHING
app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

// LOGIN PAGE OPENS FIRST (home.html opens only after a correct login)
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "login.html"));
});

// BLOCK PRIVATE FILES (website files stay public, server files do not)
app.use((req, res, next) => {
    const p = decodeURIComponent(req.path).toLowerCase();

    const blocked =
        ["/server.js", "/package.json", "/package-lock.json", "/_env"];

    if (
        blocked.includes(p) ||
        p.startsWith("/invoices") ||
        p.startsWith("/node_modules") ||
        p.includes("/.env")
    ) {
        return res.status(404).send("Not found");
    }

    next();
});

app.use(express.static(__dirname));

// MYSQL CONNECTION
const db = mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "gold_calculator_exchange",
    allowPublicKeyRetrieval: true
});

db.connect((err) => {
    if (err) {
        console.log("Database connection failed:", err.message);
    } else {
        console.log("MySQL Connected Successfully!");
    }
});


// =====================================
// GOLD RATE API - 24K, 22K, 18K, 14K
// =====================================

app.get("/gold-rate", async (req, res) => {

    try {

        const response = await fetch(GOLD_API_URL, {
            cache: "no-store"
        });

        if (!response.ok) {

            const errorText = await response.text();

            console.log("API STATUS:", response.status);
            console.log("API ERROR:", errorText);

            return res.status(502).json({
                error: "Unable to fetch gold rate",
                details: errorText
            });
        }

        const data = await response.json();

        console.log("GOLD API DATA:", data);

        const rates = data.data?.rates;

        if (!Array.isArray(rates)) {

            return res.status(502).json({
                error: "Invalid gold API response"
            });
        }

        // GET INDIVIDUAL PURITY RATES
        function getRate(karat) {

            const item = rates.find(rate =>
                String(rate.karat).toUpperCase() === karat
            );

            const value = Number(item?.perGram);

            return Number.isFinite(value) && value > 0
                ? value
                : null;
        }

        const goldRates = {
            "24K": getRate("24K"),
            "22K": getRate("22K"),
            "18K": getRate("18K"),
            "14K": getRate("14K")
        };

        if (!goldRates["22K"]) {

            return res.status(502).json({
                error: "22K gold rate not found"
            });
        }

        const rateDate = data.data.date;

        const today = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).format(new Date());

        const isToday = rateDate === today;

        res.json({

            city: "India (IBJA Benchmark)",

            date: rateDate,

            purity: "22K (916)",

            goldRate: goldRates["22K"],

            rates: goldRates,

            gst: 0,

            source: "IBJA",

            status: isToday
                ? "Live rate loaded successfully"
                : "Latest available rate loaded",

            isToday: isToday,

            lastUpdated: rateDate

        });

    } catch (error) {

        console.error("Gold API Error:", error);

        res.status(500).json({
            error: "Server error while fetching gold rate",
            details: error.message
        });
    }

});


// =====================================
// GET ALL BILLS
// =====================================

app.get("/bills", (req, res) => {

    db.query("SELECT * FROM bills", (err, result) => {

        if (err) {
            return res.status(500).send(err.message);
        }

        res.json(result);
    });

});


// =====================================
// SAVE BILL
// =====================================

app.post("/save-bill", (req, res) => {

    console.log("RECEIVED DATA:", req.body);
    console.log("INSERT QUERY STARTED");

    const {
        customer_name,
        customer_phone,
        product_id,
        category,
        product_name,
        gold_rate,
        gold_weight,
        gold_amount,
        making_charge,
        making_amount,
        wastage_percentage,
        wastage_amount,
        tax_percentage,
        tax_amount,
        total_amount,

        // OLD GOLD EXCHANGE (optional)
        estimate_type = "Regular",
        old_gold_weight = 0,
        old_gold_purity = 0,
        melting_loss_percentage = 0,
        old_gold_rate = 0,
        old_gold_value = 0,
        exchange_value = 0,
        balance_payable = total_amount
    } = req.body;

    const estimateType =
        estimate_type === "Exchange" ? "Exchange" : "Regular";

    if (!customer_name || !customer_phone) {

        return res.status(400).send(
            "Customer name and WhatsApp number are required!"
        );
    }

    const sql = `
        INSERT INTO bills (
            customer_name,
            customer_phone,
            product_id,
            category,
            product_name,
            gold_rate,
            gold_weight,
            gold_amount,
            making_charge,
            making_amount,
            wastage_percentage,
            wastage_amount,
            tax_percentage,
            tax_amount,
            total_amount,
            estimate_type,
            old_gold_weight,
            old_gold_purity,
            melting_loss_percentage,
            old_gold_rate,
            old_gold_value,
            exchange_value,
            balance_payable
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
        customer_name,
        customer_phone,
        product_id,
        category,
        product_name,
        gold_rate,
        gold_weight,
        gold_amount,
        making_charge,
        making_amount,
        wastage_percentage,
        wastage_amount,
        tax_percentage,
        tax_amount,
        total_amount,
        estimateType,
        old_gold_weight,
        old_gold_purity,
        melting_loss_percentage,
        old_gold_rate,
        old_gold_value,
        exchange_value,
        balance_payable
    ];

    db.query(sql, values, (err, result) => {

        if (err) {

            console.log("Error saving estimate:", err.message);

            return res.status(500).send(err.message);
        }

        console.log("INSERT SUCCESS! Bill ID:", result.insertId);
        console.log("INSERTED VALUES:", values);

        res.send(
            "Complete Estimate Saved Successfully! Bill ID: " +
            result.insertId
        );

    });

});


// =====================================
// GET PRODUCTS
// =====================================

app.get("/products", (req, res) => {

    db.query("SELECT * FROM products", (err, result) => {

        if (err) {
            return res.status(500).send(err.message);
        }

        res.json(result);
    });

});

// =====================================
// DASHBOARD API
// =====================================

const q = (sql, params = []) =>
    new Promise((resolve, reject) =>
        db.query(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)))
    );

app.get("/api/dashboard", async (req, res) => {

    try {
                await saveTodayRate();

        const monthStart = "DATE_FORMAT(CURDATE(), '%Y-%m-01')";

        const [daily, rates, categories, types, oldGold, topModels] =
            await Promise.all([

                // sales per day, last 30 days
                q(`SELECT DATE(bill_date) AS d, SUM(total_amount) AS value
                   FROM bills
                   WHERE bill_date >= CURDATE() - INTERVAL 29 DAY
                   GROUP BY DATE(bill_date) ORDER BY d`),

                // 22K rate per day, last 30 days
                q(`SELECT rate_date, rate_22k FROM gold_rates
                   WHERE rate_date >= CURDATE() - INTERVAL 29 DAY
                   ORDER BY rate_date`),

                // sales by category, this month
                q(`SELECT category AS name, SUM(total_amount) AS value
                   FROM bills WHERE bill_date >= ${monthStart}
                   GROUP BY category ORDER BY value DESC`),

                // regular vs exchange, this month
                q(`SELECT LOWER(COALESCE(estimate_type, 'Regular')) AS type,
                          COUNT(*) AS count, SUM(total_amount) AS value
                   FROM bills WHERE bill_date >= ${monthStart}
                   GROUP BY LOWER(COALESCE(estimate_type, 'Regular'))`),

                // old gold grams, last 3 months
                q(`SELECT DATE_FORMAT(bill_date, '%Y-%m') AS ym,
                          SUM(old_gold_weight) AS g
                   FROM bills
                   WHERE LOWER(estimate_type) = 'exchange'
                     AND bill_date >= DATE_FORMAT(CURDATE() - INTERVAL 2 MONTH, '%Y-%m-01')
                   GROUP BY ym`),

                // top 5 models, this month
                q(`SELECT product_name AS name, category, COUNT(*) AS count
                   FROM bills WHERE bill_date >= ${monthStart}
                   GROUP BY product_name, category
                   ORDER BY count DESC LIMIT 5`)
            ]);

        const pick = name =>
            types.find(t => t.type === name) || { count: 0, value: 0 };

        // always return 3 months, with 0 for months that had no exchange
        const oldGoldGrams = [];

        for (let i = 2; i >= 0; i--) {

            const d = new Date();
            d.setDate(1);
            d.setMonth(d.getMonth() - i);

            const ym = d.getFullYear() + "-" +
                String(d.getMonth() + 1).padStart(2, "0");

            const row = oldGold.find(r => r.ym === ym);

            oldGoldGrams.push({
                month: d.toLocaleString("en-US", { month: "short" }),
                g: row ? Number(Number(row.g).toFixed(2)) : 0
            });
        }

        res.json({

            daily: daily.map(r => ({
                date: new Date(r.d).getTime(),
                value: Number(r.value)
            })),

            rates: rates.map(r => ({
                date: new Date(r.rate_date).getTime(),
                rate: Number(r.rate_22k)
            })),

            categories: categories.map(r => ({
                name: r.name || "Other",
                value: Number(r.value)
            })),

            types: {
                regular: {
                    count: pick("regular").count,
                    value: Number(pick("regular").value)
                },
                exchange: {
                    count: pick("exchange").count,
                    value: Number(pick("exchange").value)
                },
                oldGoldGrams
            },

            topModels: topModels.map(r => ({
                name: r.name,
                category: r.category,
                count: r.count
            }))
        });

    } catch (err) {

        console.error("Dashboard error:", err);

        res.status(500).json({ error: err.message });
    }

});


// =====================================
// CATEGORY SALES FOR ANY MONTH
// =====================================

app.get("/api/category-sales", async (req, res) => {

    try {

        const now = new Date();
        const current = now.getFullYear() + "-" +
            String(now.getMonth() + 1).padStart(2, "0");

        const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month || "")
            ? req.query.month
            : current;

        const [monthRows, rows] = await Promise.all([

            q(`SELECT DISTINCT DATE_FORMAT(bill_date, '%Y-%m') AS ym
               FROM bills WHERE bill_date IS NOT NULL
               ORDER BY ym DESC`),

            q(`SELECT category AS name, SUM(total_amount) AS value
               FROM bills
               WHERE bill_date >= ? AND bill_date < DATE_ADD(?, INTERVAL 1 MONTH)
               GROUP BY category ORDER BY value DESC`,
               [month + "-01", month + "-01"])
        ]);

        res.json({
            month,
            months: monthRows.map(r => r.ym),
            categories: rows.map(r => ({
                name: r.name || "Other",
                value: Number(r.value)
            }))
        });

    } catch (err) {

        console.error("Category sales error:", err);

        res.status(500).json({ error: err.message });
    }
});

// =====================================
// TOP MODELS FOR ANY MONTH
// =====================================

app.get("/api/top-models", async (req, res) => {

    try {

        const now = new Date();
        const current = now.getFullYear() + "-" +
            String(now.getMonth() + 1).padStart(2, "0");

        const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month || "")
            ? req.query.month
            : current;

        const [monthRows, rows] = await Promise.all([

            q(`SELECT DISTINCT DATE_FORMAT(bill_date, '%Y-%m') AS ym
               FROM bills WHERE bill_date IS NOT NULL
               ORDER BY ym DESC`),

            q(`SELECT product_name AS name, category, COUNT(*) AS count
               FROM bills
               WHERE bill_date >= ? AND bill_date < DATE_ADD(?, INTERVAL 1 MONTH)
               GROUP BY product_name, category
               ORDER BY count DESC LIMIT 5`,
               [month + "-01", month + "-01"])
        ]);

        res.json({
            month,
            months: monthRows.map(r => r.ym),
            models: rows.map(r => ({
                name: r.name,
                category: r.category,
                count: r.count
            }))
        });

    } catch (err) {

        console.error("Top models error:", err);

        res.status(500).json({ error: err.message });
    }
});


// =====================================
// TOP CUSTOMERS (ALL TIME OR ANY MONTH)
// =====================================

app.get("/api/top-customers", async (req, res) => {

    try {

        const isMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month || "");

        const dateFilter = isMonth
            ? "AND bill_date >= ? AND bill_date < DATE_ADD(?, INTERVAL 1 MONTH)"
            : "";

        const params = isMonth
            ? [req.query.month + "-01", req.query.month + "-01"]
            : [];

        const [monthRows, rows] = await Promise.all([

            q(`SELECT DISTINCT DATE_FORMAT(bill_date, '%Y-%m') AS ym
               FROM bills WHERE bill_date IS NOT NULL
               ORDER BY ym DESC`),

            q(`SELECT customer_phone,
                      MAX(customer_name) AS name,
                      COUNT(*)           AS bills,
                      SUM(total_amount)  AS spent
               FROM bills
               WHERE customer_phone IS NOT NULL ${dateFilter}
               GROUP BY customer_phone
               ORDER BY spent DESC
               LIMIT 8`, params)
        ]);

        res.json({
            months: monthRows.map(r => r.ym),
            customers: rows.map(r => ({
                name: r.name || "Unknown",
                tail: String(r.customer_phone).slice(-4),
                bills: r.bills,
                spent: Number(r.spent)
            }))
        });

    } catch (err) {

        console.error("Top customers error:", err);

        res.status(500).json({ error: err.message });
    }
});

// =====================================
// SAVE TODAY'S 22K RATE
// =====================================

async function saveTodayRate() {

    try {

        const response = await fetch(GOLD_API_URL, { cache: "no-store" });

        if (!response.ok) return;

        const data = await response.json();
        const rates = data.data?.rates;
        const rateDate = data.data?.date;

        if (!Array.isArray(rates) || !rateDate) return;

        const item = rates.find(r => String(r.karat).toUpperCase() === "22K");
        const rate = Number(item?.perGram);

        if (!Number.isFinite(rate) || rate <= 0) return;

        // one row per date: saving the same date again just updates it
        await q(
            `INSERT INTO gold_rates (rate_date, rate_22k) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE rate_22k = VALUES(rate_22k)`,
            [rateDate, rate]
        );

        console.log("Saved 22K rate:", rateDate, rate);

    } catch (err) {

        console.log("Could not save gold rate:", err.message);
    }
}

saveTodayRate();                                 // when the server starts
setInterval(saveTodayRate, 3 * 60 * 60 * 1000);  // then every 3 hours

// =====================================
// START SERVER
// =====================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

    console.log("Server running on port " + PORT);

});
