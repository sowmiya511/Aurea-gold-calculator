
// =====================================
// LOAD VALUES FROM PREVIOUS PAGE
// =====================================

const newTotal = Number(sessionStorage.getItem("exchangeTotal"));
const goldRate = Number(sessionStorage.getItem("exchangeRate"));

// Full details of the estimate (saved by script.js -> goToExchange)
const currentEstimate = JSON.parse(
    sessionStorage.getItem("currentEstimate") || "null"
);

if (!newTotal || !goldRate || !currentEstimate) {
    alert("Please calculate an estimate first.");
    window.location.href = "index.html";
}

function money(value) {
    return Number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

document.getElementById("rate").value = goldRate.toFixed(2);
document.getElementById("newTotal").value = money(newTotal);


// =====================================
// GOLD RATE STORAGE
// =====================================

let goldRates = {
    "24": null,
    "22": goldRate,
    "18": null,
    "14": null
};


// =====================================
// FETCH ALL GOLD RATES
// =====================================

async function loadExchangeRates() {

    const dateDisplay = document.getElementById("rateDate");

    try {

        dateDisplay.textContent = "Fetching gold rates...";

        const response = await fetch("/gold-rate", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Unable to fetch gold rates");
        }

        const data = await response.json();

        if (!data.rates) {
            throw new Error("Gold rates are missing");
        }

        // STORE ALL FOUR RATES

        const fetchedRates = data.rates;

        for (const purity of ["24", "22", "18", "14"]) {

            const value = Number(fetchedRates[purity + "K"]);

            goldRates[purity] =
                Number.isFinite(value) && value > 0
                    ? value
                    : null;
        }

        // DISPLAY GOLD RATE CARDS

        displayRate("rate24", goldRates["24"]);
        displayRate("rate22", goldRates["22"]);
        displayRate("rate18", goldRates["18"]);
        displayRate("rate14", goldRates["14"]);

        // KEEP PREVIOUS ESTIMATE'S RATE UNCHANGED

        document.getElementById("rate").value =
            goldRate.toFixed(2);

        dateDisplay.textContent =
            "India (IBJA Benchmark) | Rate date: " + data.date;

        calculateExchange();

    } catch (error) {

        console.error("Exchange Gold Rate Error:", error);

        dateDisplay.textContent =
            "Unable to refresh rates. Previous 22K rate retained.";

        displayRate("rate24", null);
        displayRate("rate22", goldRate);
        displayRate("rate18", null);
        displayRate("rate14", null);

    }
}


// =====================================
// DISPLAY INDIVIDUAL RATE
// =====================================

function displayRate(elementId, rate) {

    const element = document.getElementById(elementId);

    if (Number.isFinite(rate) && rate > 0) {

        element.textContent = "₹ " + money(rate);

    } else {

        element.textContent = "Unavailable";

    }
}


// =====================================
// CALCULATE EXCHANGE
// =====================================

function calculateExchange() {

    const weight =
        Number(document.getElementById("oldWeight").value) || 0;

    const purity =
        document.getElementById("purity").value;

    const loss =
        Number(document.getElementById("lossPercent").value) || 0;

    const selectedRate = goldRates[purity];

    const label = document.getElementById("balanceLabel");
    const amount = document.getElementById("balanceAmount");
    const note = document.getElementById("balanceNote");

    // CHECK RATE AVAILABILITY

    if (
        weight > 0 &&
        (!Number.isFinite(selectedRate) || selectedRate <= 0)
    ) {

        document.getElementById("oldValue").value = "Unavailable";
        document.getElementById("exchangeValue").value = "Unavailable";

        label.textContent = "Balance Payable";
        amount.textContent = "₹ " + money(newTotal);

        note.textContent =
            "Selected purity rate is unavailable. Please try again.";

        return;
    }

    // OLD GOLD VALUE

    const oldValue = weight * selectedRate;

    // APPLY MELTING LOSS

    const exchangeValue =
        oldValue * (1 - loss / 100);

    // BALANCE CALCULATION

    const balance = newTotal - exchangeValue;

    document.getElementById("oldValue").value =
        money(oldValue);

    document.getElementById("exchangeValue").value =
        money(exchangeValue);

    // DISPLAY BALANCE

    if (balance < 0) {

        label.textContent = "Amount Payable to Customer";

        amount.textContent =
            "₹ " + money(Math.abs(balance));

        note.textContent =
            "Old gold value is higher than the new estimate.";

    } else {

        label.textContent = "Balance Payable";

        amount.textContent =
            "₹ " + money(balance);

        note.textContent = "";

    }

}


// =====================================
// BACK BUTTON
// =====================================

function goBack() {

    window.location.href = "index.html";

}


// =====================================
// RESET BUTTON
// =====================================

function resetExchange() {

    document.getElementById("oldWeight").value = "";

    document.getElementById("lossPercent").value = "";

    document.getElementById("purity").value = "22";

    calculateExchange();

}


// =====================================
// SAVE ESTIMATE BUTTON
// (MySQL + Estimate History + PDF download + WhatsApp)
// =====================================

let isSaving = false;

// Old gold numbers (same maths as calculateExchange)
function getExchangeValues() {

    const weight =
        Number(document.getElementById("oldWeight").value) || 0;

    const purity = document.getElementById("purity").value;

    const loss =
        Number(document.getElementById("lossPercent").value) || 0;

    const rate = goldRates[purity];

    const oldValue = weight * rate;
    const exchangeValue = oldValue * (1 - loss / 100);
    const balance = newTotal - exchangeValue;

    return {
        weight,
        purity,
        loss,
        rate,
        oldValue: Number(oldValue.toFixed(2)),
        exchangeValue: Number(exchangeValue.toFixed(2)),
        balance: Number(balance.toFixed(2))
    };
}

// Fill the hidden PDF estimate
function populateExchangeEstimate(customerName, estimateNo, ex) {

    const rupees = value =>
        "₹ " + Number(value).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

    const set = (id, text) => {
        document.getElementById(id).textContent = text;
    };

    set("print-estimate-no", estimateNo);
    set("print-date", new Date().toLocaleDateString("en-IN"));
    set("print-customer", customerName);

    set("print-product-id", currentEstimate.productId || "-");
    set("print-category", currentEstimate.category || "-");
    set("print-model", currentEstimate.model || "-");
    set("print-rate", rupees(currentEstimate.goldRate));
    set("print-weight", currentEstimate.weight + " g");

    set("print-gold", rupees(currentEstimate.goldAmount));
    set("print-making-percent", currentEstimate.makingCharge + "%");
    set("print-making", rupees(currentEstimate.making));
    set("print-wastage-percent", currentEstimate.wastagePercentage + "%");
    set("print-wastage", rupees(currentEstimate.wastage));
    set("print-tax-percent", currentEstimate.taxPercentage + "%");
    set("print-tax", rupees(currentEstimate.tax));
    set("print-total", rupees(currentEstimate.total));

    set("print-old-weight", ex.weight + " g");
    set("print-old-purity", ex.purity + "K");
    set("print-old-rate", rupees(ex.rate));
    set("print-old-loss", ex.loss + "%");
    set("print-old-value", rupees(ex.oldValue));
    set("print-exchange-value", rupees(ex.exchangeValue));

    set(
        "print-balance-label",
        ex.balance < 0 ? "AMOUNT PAYABLE TO CUSTOMER" : "BALANCE PAYABLE"
    );

    set("print-balance", rupees(Math.abs(ex.balance)));
}

// Open WhatsApp with the estimate as text
function sendExchangeToWhatsApp(phoneNumber, customerName) {

    let number = phoneNumber.replace(/\D/g, "");

    if (number.length === 10) {
        number = "91" + number;
    }

    const get = id => document.getElementById(id).textContent;

    const message =
        "Hello " + customerName + ",\n\n" +
        "Thank you for visiting Aurea. Here is your gold estimate:\n\n" +
        "Estimate No: " + get("print-estimate-no") + "\n" +
        "Date: " + get("print-date") + "\n\n" +
        "*PRODUCT DETAILS*\n" +
        "Product ID: " + get("print-product-id") + "\n" +
        "Category: " + get("print-category") + "\n" +
        "Model: " + get("print-model") + "\n" +
        "Gold Rate: " + get("print-rate") + "\n" +
        "Gold Weight: " + get("print-weight") + "\n\n" +
        "*PRICE BREAKDOWN*\n" +
        "Gold Price: " + get("print-gold") + "\n" +
        "Making Charge (" + get("print-making-percent") + "): " + get("print-making") + "\n" +
        "Wastage (" + get("print-wastage-percent") + "): " + get("print-wastage") + "\n" +
        "Tax (" + get("print-tax-percent") + "): " + get("print-tax") + "\n\n" +
        "*NEW ESTIMATE TOTAL: " + get("print-total") + "*\n\n" +
        "*OLD GOLD EXCHANGE*\n" +
        "Old Gold Weight: " + get("print-old-weight") + "\n" +
        "Purity: " + get("print-old-purity") + "\n" +
        "Old Gold Rate: " + get("print-old-rate") + "\n" +
        "Melting Loss: " + get("print-old-loss") + "\n" +
        "Old Gold Value: " + get("print-old-value") + "\n" +
        "Exchange Value (after loss): " + get("print-exchange-value") + "\n\n" +
        "*" + get("print-balance-label") + ": " + get("print-balance") + "*\n\n" +
        "This is a price estimate only, not a tax invoice. " +
        "Final price may vary according to the actual gold rate and product weight.";

    window.open(
        "https://wa.me/" + number + "?text=" + encodeURIComponent(message),
        "_blank"
    );
}

async function saveEstimate() {

    if (isSaving) return;

    // 1. CHECK OLD GOLD DETAILS

    const ex = getExchangeValues();

    if (ex.weight <= 0) {
        await showMessage(
            "Unable to save",
            "Please enter the old gold weight first.",
            "error"
        );
        return;
    }

    if (!Number.isFinite(ex.rate) || ex.rate <= 0) {
        await showMessage(
            "Unable to save",
            "Selected purity rate is unavailable. Please try again.",
            "error"
        );
        return;
    }

    // 2. CUSTOMER DETAILS (form instead of prompts)

    const customer = await askCustomerDetails();

    if (!customer) {
        return;   // Cancel was clicked
    }

    const customerName = String(customer.name || "").trim();

    if (!customerName) {
        await showMessage(
            "Unable to save",
            "Please enter the customer name.",
            "error"
        );
        return;
    }

    const phoneNumber = String(customer.phone || "").replace(/\D/g, "");

    if (!/^[6-9]\d{9}$/.test(phoneNumber) &&
        !/^91[6-9]\d{9}$/.test(phoneNumber)) {
        await showMessage(
            "Unable to save",
            "Please enter a valid Indian WhatsApp number.",
            "error"
        );
        return;
    }

    // 3. DATA SENT TO MYSQL

    const estimate = {
        customer_name: customerName.trim(),
        customer_phone: phoneNumber,

        product_id: currentEstimate.productId || null,
        category: currentEstimate.category || null,
        product_name: currentEstimate.model || null,

        gold_rate: currentEstimate.goldRate || 0,
        gold_weight: currentEstimate.weight || 0,
        gold_amount: currentEstimate.goldAmount || 0,

        making_charge: currentEstimate.makingCharge || 0,
        making_amount: currentEstimate.making || 0,

        wastage_percentage: currentEstimate.wastagePercentage || 0,
        wastage_amount: currentEstimate.wastage || 0,

        tax_percentage: currentEstimate.taxPercentage || 0,
        tax_amount: currentEstimate.tax || 0,

        total_amount: currentEstimate.total || 0,

        // OLD GOLD EXCHANGE
        estimate_type: "Exchange",
        old_gold_weight: ex.weight,
        old_gold_purity: Number(ex.purity),
        melting_loss_percentage: ex.loss,
        old_gold_rate: ex.rate,
        old_gold_value: ex.oldValue,
        exchange_value: ex.exchangeValue,
        balance_payable: ex.balance
    };

    console.log("ESTIMATE SENDING TO SERVER:", estimate);

    isSaving = true;

    try {

        // SAVE IN MYSQL (this also shows it in Estimate History)

        const res = await fetch("/save-bill", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(estimate)
        });

        const message = await res.text();

        if (!res.ok) {
            throw new Error(message);
        }

        console.log("SERVER RESPONSE:", message);

        // ESTIMATE NUMBER = BILL ID (same number as in Estimate History)

        const idMatch = message.match(/Bill ID:\s*(\d+)/);

        const estimateNo = idMatch ? idMatch[1] : "EST" + Date.now();

        // SUCCESS MESSAGE (popup, same as the main page)

        await showMessage(
            "Estimate saved",
            idMatch ? "Bill ID: " + idMatch[1] : message
        );

        // PDF DOWNLOAD

        populateExchangeEstimate(customerName.trim(), estimateNo, ex);

        await generateEstimatePDF();

        // WHATSAPP

        sendExchangeToWhatsApp(phoneNumber, customerName.trim());

    } catch (err) {

        console.error("SAVE ESTIMATE ERROR:", err);

        await showMessage("Unable to save estimate", err.message, "error");

    } finally {

        isSaving = false;
    }
}


// =====================================
// INITIALIZE PAGE
// =====================================

loadExchangeRates();


function updateActiveRateCard() {
    const selectedPurity = document.getElementById("purity").value;

    document.querySelectorAll(".gold-rate-card").forEach(card => {
        card.classList.remove("active-rate");

        if (card.dataset.purity === selectedPurity) {
            card.classList.add("active-rate");
        }
    });
}

document.getElementById("purity").addEventListener("change", updateActiveRateCard);

updateActiveRateCard();