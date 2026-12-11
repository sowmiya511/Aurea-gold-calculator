
console.log("HISTORY JS LOADED");

let allBills = [];

// Estimates ticked for Compare (kept even when the filter changes)
const selectedIds = new Set();

// Selected type chip: all, Regular or Exchange
let currentType = "all";

// Format amount in Indian currency
function currency(value) {
    return Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Load saved estimates
async function loadHistory() {
    try {
        const response = await fetch("/bills");
        allBills = await response.json();
        displayHistory(allBills);
    } catch (error) {
        console.error("Error loading estimates:", error);
    }
}

// Is this an old gold exchange estimate?
function isExchange(bill) {
    return bill.estimate_type === "Exchange";
}

// Show purity like "22K"
function purityText(value) {
    const text = String(value || "").trim();
    if (!text) return "-";
    return text.toUpperCase().includes("K") ? text : text + "K";
}

// Balance as shown to staff (negative = payable to customer)
function balanceInfo(bill) {
    const balance = Number(
        bill.balance_payable ?? bill.total_amount ?? 0
    );

    if (balance < 0) {
        return {
            label: "AMOUNT PAYABLE TO CUSTOMER",
            amount: Math.abs(balance)
        };
    }

    return { label: "BALANCE PAYABLE", amount: balance };
}

// Display estimates in table
function displayHistory(bills) {
    const table = document.getElementById("historyTable");
    table.innerHTML = "";

    document.getElementById("resultCount").textContent =
        "Showing " + bills.length + " of " + allBills.length + " estimates";

    if (bills.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="10" style="text-align:center; padding:25px;">
                    No estimates found
                </td>
            </tr>
        `;
        return;
    }

    bills.forEach(bill => {
        const row = document.createElement("tr");

        row.innerHTML = `
        <td>
    <input type="checkbox" value="${bill.bill_id}" ${selectedIds.has(String(bill.bill_id)) ? "checked" : ""}>
</td>
            <td>${bill.bill_id}</td>
            <td>${bill.customer_name || "-"}</td>
            <td>${bill.product_name || "-"}</td>
            <td>${bill.gold_weight || "-"} g</td>
            <td>₹ ${currency(bill.total_amount)}</td>
            <td>${isExchange(bill) ? "Exchange" : "Regular"}</td>
            <td>₹ ${currency(balanceInfo(bill).amount)}${Number(bill.balance_payable) < 0 ? " (to customer)" : ""}</td>
            <td>${bill.bill_date ? new Date(bill.bill_date).toLocaleDateString("en-IN") : "-"}</td>
           <td>
    <button onclick="viewEstimate(${bill.bill_id})">View</button>
    <button onclick="printHistoryEstimate(${bill.bill_id})">Print</button>
</td>


        `;

        table.appendChild(row);
    });
}

// Search + Regular/Exchange filter (work together)
function applyFilters() {
    const searchValue =
        document.getElementById("search").value.toLowerCase();

    const typeValue = currentType;

    const filteredBills = allBills.filter(bill => {

        const matchesName =
            (bill.customer_name || "").toLowerCase().includes(searchValue);

        const billType = isExchange(bill) ? "Exchange" : "Regular";

        const matchesType =
            typeValue === "all" || billType === typeValue;

        return matchesName && matchesType;
    });

    displayHistory(filteredBills);
}

document.getElementById("search").addEventListener("input", applyFilters);

// Regular / Exchange chips
document.getElementById("typeFilter").addEventListener("click", function (event) {
    const chip = event.target.closest("button[data-type]");

    if (!chip) return;

    currentType = chip.dataset.type;

    this.querySelectorAll("button").forEach(button => {
        button.classList.toggle("active", button === chip);
    });

    applyFilters();
});

// Remember ticked estimates
document.getElementById("historyTable").addEventListener("change", function (event) {
    if (event.target.matches('input[type="checkbox"]')) {
        if (event.target.checked) {
            selectedIds.add(event.target.value);
        } else {
            selectedIds.delete(event.target.value);
        }
    }
});

// Find a particular estimate
function findEstimate(billId) {
    return allBills.find(bill => bill.bill_id == billId);
}

// VIEW ESTIMATE DETAILS
function viewEstimate(billId) {
    const bill = findEstimate(billId);

    if (!bill) {
        showAureaMessage("Estimate not found.", "Not found");
        return;
    }

    const viewWindow = window.open("", "_blank", "width=650,height=750");

    let exchangeRows = "";

    if (isExchange(bill)) {
        const balance = balanceInfo(bill);

        exchangeRows = `
                <tr><th>Estimate Type</th><td>Old Gold Exchange</td></tr>
                <tr><th>Old Gold Weight</th><td>${bill.old_gold_weight || 0} g</td></tr>
                <tr><th>Old Gold Purity</th><td>${purityText(bill.old_gold_purity)}</td></tr>
                <tr><th>Old Gold Rate</th><td>₹ ${currency(bill.old_gold_rate)}</td></tr>
                <tr><th>Melting Loss (%)</th><td>${bill.melting_loss_percentage || 0}%</td></tr>
                <tr><th>Old Gold Value</th><td>₹ ${currency(bill.old_gold_value)}</td></tr>
                <tr><th>Exchange Value</th><td>₹ ${currency(bill.exchange_value)}</td></tr>
                <tr><th>${balance.label === "BALANCE PAYABLE" ? "Balance Payable" : "Amount Payable to Customer"}</th><td><strong>₹ ${currency(balance.amount)}</strong></td></tr>
        `;
    }

    viewWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Estimate Details</title>

            <style>
                * {
                    box-sizing: border-box;
                }

                body {
                    font-family: Arial, sans-serif;
                    background: #faf5f0;
                    padding: 15px 25px;
                    color: #49383b;
                    font-size: 12px;
                    margin: 0;
                }

                h2 {
                    color: #641c35;
                    text-align: center;
                    margin: 5px 0 12px;
                    font-size: 19px;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    background: #fffdf9;
                }

               th, td {
    padding: 5px 8px;
    border-bottom: 1px solid #eee3dc;
    line-height: 1.2;
    overflow-wrap: anywhere;
}

th {
    text-align: left;
}

td {
    text-align: right !important;
}

                th {
    color: #641c35;
    width: 30%;
}

                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 8mm;
                    }

                    html, body {
                        width: 100%;
                        height: auto;
                        margin: 0;
                        padding: 0;
                        font-size: 10px;
                        background: white;
                    }

                    h2 {
                        font-size: 16px;
                        margin: 0 0 8px;
                    }

                    table {
                        page-break-inside: avoid;
                    }

                    tr {
                        page-break-inside: avoid;
                    }

                    th, td {
                        padding: 4px 7px;
                        line-height: 1.1;
                    }
                }
            </style>
        </head>

        <body>

            <h2>Estimate Details</h2>

            <table>
                <tr><th>Estimate ID</th><td>${bill.bill_id}</td></tr>
                <tr><th>Estimate Date</th><td>${bill.bill_date ? new Date(bill.bill_date).toLocaleDateString("en-IN") : "-"}</td></tr>
                <tr><th>Customer Name</th><td>${bill.customer_name || "-"}</td></tr>
                <tr><th>Product ID</th><td>${bill.product_id || "-"}</td></tr>
                <tr><th>Category</th><td>${bill.category || "-"}</td></tr>
                <tr><th>Product Name</th><td>${bill.product_name || "-"}</td></tr>
                <tr><th>Gold Rate</th><td>₹ ${currency(bill.gold_rate)}</td></tr>
                <tr><th>Gold Weight</th><td>${bill.gold_weight || "-"} g</td></tr>
                <tr><th>Gold Amount</th><td>₹ ${currency(bill.gold_amount)}</td></tr>
                <tr><th>Making Charge (%)</th><td>${bill.making_charge || 0}%</td></tr>
                <tr><th>Making Amount</th><td>₹ ${currency(bill.making_amount)}</td></tr>
                <tr><th>Wastage (%)</th><td>${bill.wastage_percentage || 0}%</td></tr>
                <tr><th>Wastage Amount</th><td>₹ ${currency(bill.wastage_amount)}</td></tr>
                <tr><th>Tax (%)</th><td>${bill.tax_percentage || 0}%</td></tr>
                <tr><th>Tax Amount</th><td>₹ ${currency(bill.tax_amount)}</td></tr>
                <tr><th>Total Amount</th><td><strong>₹ ${currency(bill.total_amount)}</strong></td></tr>
                ${exchangeRows}
            </table>

        </body>
        </html>
    `);

    viewWindow.document.close();
}

// PRINT ESTIMATE FROM HISTORY

async function printHistoryEstimate(billId) {
    const bill = findEstimate(billId);

    if (!bill) {
        showAureaMessage("Estimate not found.", "Not found");
        return;
    }

    function formatCurrency(value) {
        return "₹ " + Number(value || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    try {

        document.getElementById("print-estimate-no").textContent = bill.bill_id;
        
        document.getElementById("print-date").textContent =
            bill.bill_date
                ? new Date(bill.bill_date).toLocaleDateString("en-IN")
                : "-";

        document.getElementById("print-customer").textContent =
            bill.customer_name || "-";

        document.getElementById("print-product-id").textContent =
            bill.product_id || "-";

        document.getElementById("print-category").textContent =
            bill.category || "-";

        document.getElementById("print-model").textContent =
            bill.product_name || "-";

        document.getElementById("print-rate").textContent =
            formatCurrency(bill.gold_rate);

        document.getElementById("print-weight").textContent =
            (bill.gold_weight || "-") + " g";

        document.getElementById("print-gold").textContent =
            formatCurrency(bill.gold_amount);

        document.getElementById("print-making-percent").textContent =
            (bill.making_charge || 0) + "%";

        document.getElementById("print-making").textContent =
            formatCurrency(bill.making_amount);

        document.getElementById("print-wastage-percent").textContent =
            (bill.wastage_percentage || 0) + "%";

        document.getElementById("print-wastage").textContent =
            formatCurrency(bill.wastage_amount);

        document.getElementById("print-tax-percent").textContent =
            (bill.tax_percentage || 0) + "%";

        document.getElementById("print-tax").textContent =
            formatCurrency(bill.tax_amount);

        document.getElementById("print-total").textContent =
            formatCurrency(bill.total_amount);

        // OLD GOLD EXCHANGE SECTION
        const exchangeSection =
            document.getElementById("print-exchange-section");

        if (isExchange(bill)) {
            const balance = balanceInfo(bill);

            document.getElementById("print-total-label").textContent =
                "NEW ESTIMATE TOTAL";

            document.getElementById("print-old-weight").textContent =
                (bill.old_gold_weight || 0) + " g";

            document.getElementById("print-old-purity").textContent =
                purityText(bill.old_gold_purity);

            document.getElementById("print-old-rate").textContent =
                formatCurrency(bill.old_gold_rate);

            document.getElementById("print-old-loss").textContent =
                (bill.melting_loss_percentage || 0) + "%";

            document.getElementById("print-old-value").textContent =
                formatCurrency(bill.old_gold_value);

            document.getElementById("print-exchange-value").textContent =
                formatCurrency(bill.exchange_value);

            document.getElementById("print-balance-label").textContent =
                balance.label;

            document.getElementById("print-balance").textContent =
                formatCurrency(balance.amount);

            exchangeSection.style.display = "block";

        } else {
            document.getElementById("print-total-label").textContent =
                "TOTAL PAYABLE ESTIMATE";

            exchangeSection.style.display = "none";
        }

        await generateEstimatePDF();

    } catch (error) {
        console.error("History PDF Error:", error);
        showAureaMessage("Unable to generate PDF: " + error.message, "PDF error");
    }
}


loadHistory();





function compareEstimates() {

    const selected = Array.from(selectedIds);

    if (selected.length < 2) {
        showAureaMessage("Please select at least 2 estimates to compare.", "Select estimates");
        return;
    }

    if (selected.length > 3) {
        showAureaMessage("Please select only 2 or 3 estimates.", "Too many selected");
        return;
    }

    localStorage.setItem(
        "aureaCompareIds",
        JSON.stringify(selected)
    );

    // Jewellery images
    const jewelleryImages = [
            "asset/jewellery.jpg",
            "asset/jewellery1.jpg",
            "asset/jewellery2.jpg",
            "asset/jewellery3.jpg",
            "asset/jewellery4.jpg",
            "asset/jewellery5.jpg",
            "asset/jewellery6.jpg",
            "asset/jewellery7.jpg",
            "asset/jewellery8.jpg"
        ];

    // Select a random image different from the previous one
    const previousImage = sessionStorage.getItem("lastAureaImage");

    let randomImage;

    const availableImages = jewelleryImages.filter(
        image => image !== previousImage
    );

    randomImage = availableImages[
        Math.floor(Math.random() * availableImages.length)
    ];

    sessionStorage.setItem("lastAureaImage", randomImage);

    // Create loading screen
    const loader = document.createElement("div");
    loader.id = "aurea-loading-screen";

    loader.innerHTML = `
        <div class="aurea-loader-content">

            <h1 class="aurea-loader-logo">A U R E A</h1>

            <img
                id="aurea-loader-image"
                class="aurea-loader-image"
                src="${randomImage}"
                alt="Jewellery"
            />

            <h2>Preparing Your Comparison</h2>

            <p>
                Curating your selected jewellery estimates...
            </p>

            <div class="aurea-loader-dots">
                <span></span>
                <span></span>
                <span></span>
            </div>

        </div>
    `;

    // Loading screen styles
    const style = document.createElement("style");

    style.textContent = `

        #aurea-loading-screen {
            position: fixed;
            inset: 0;
            width: 100%;
            height: 100%;
            background: #faf5f0;
            z-index: 999999;
            display: flex;
            justify-content: center;
            align-items: center;
            animation: aureaFadeIn 0.4s ease;
        }

        .aurea-loader-content {
            text-align: center;
            padding: 25px;
            font-family: Arial, sans-serif;
            color: #641c35;
        }

        .aurea-loader-logo {
            font-family: Georgia, serif;
            font-size: 32px;
            letter-spacing: 5px;
            margin-bottom: 30px;
            color: #641c35;
        }

        .aurea-loader-image {
            width: 230px;
            height: 230px;
            object-fit: contain;
            border-radius: 18px;
            margin: 0 auto 25px;
            display: block;
            animation: aureaImageFade 0.8s ease;
        }

        .aurea-loader-content h2 {
            font-size: 22px;
            margin-bottom: 12px;
            font-weight: 500;
        }

        .aurea-loader-content p {
            font-size: 14px;
            color: #8a6571;
            margin-bottom: 25px;
        }

        .aurea-loader-dots {
            display: flex;
            justify-content: center;
            gap: 8px;
        }

        .aurea-loader-dots span {
            width: 8px;
            height: 8px;
            background: #641c35;
            border-radius: 50%;
            animation: aureaPulse 1s infinite ease-in-out;
        }

        .aurea-loader-dots span:nth-child(2) {
            animation-delay: 0.2s;
            background: #b68a43;
        }

        .aurea-loader-dots span:nth-child(3) {
            animation-delay: 0.4s;
            background: #d8c4b0;
        }

        @keyframes aureaPulse {
            0%, 100% {
                opacity: 0.3;
                transform: translateY(0);
            }

            50% {
                opacity: 1;
                transform: translateY(-5px);
            }
        }

        @keyframes aureaImageFade {
            from {
                opacity: 0;
                transform: scale(0.92);
            }

            to {
                opacity: 1;
                transform: scale(1);
            }
        }

        @keyframes aureaFadeIn {
            from {
                opacity: 0;
            }

            to {
                opacity: 1;
            }
        }

    `;

    document.head.appendChild(style);
    document.body.appendChild(loader);

    // Navigate after 2 seconds
    setTimeout(() => {
        window.location.href = "compare.html";
    }, 2000);

}


/* ===== Aurea maroon & beige message popup (replaces browser alert) ===== */
function showAureaMessage(message, title) {
    title = title || "Aurea";

    if (!document.getElementById("aureaModalStyle")) {
        const style = document.createElement("style");
        style.id = "aureaModalStyle";
        style.textContent = `
.aurea-modal-overlay{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(42, 21, 32, 0.55);animation:aureaFade .2s ease}
.aurea-modal{width:min(524px,100%);padding:32px 36px 28px;text-align:center;background:#fffdfb;border:1px solid #eadde0;border-radius:16px;box-shadow:0 24px 60px rgba(75,26,45,.25);animation:aureaPop .25s ease;font-family:inherit}
.aurea-modal-icon{width:58px;height:58px;margin:0 auto 14px;display:grid;place-items:center;border-radius:50%;background:#641c35;color:#fff;font-size:30px;font-weight:700}
.aurea-modal h3{margin:0 0 8px;color:#641c35;font-size:28px;font-weight:700}
.aurea-modal p{margin:0 0 22px;color:#6f5f64;font-size:17px;line-height:1.5}
.aurea-modal-btn{min-width:76px;padding:14px 26px;border:0;border-radius:8px;background:#641c35;color:#fff;font-size:16px;font-weight:700;cursor:pointer;transition:background .2s}
.aurea-modal-btn:hover{background:#4d1429}
@keyframes aureaFade{from{opacity:0}to{opacity:1}}
@keyframes aureaPop{from{opacity:0;transform:translateY(12px) scale(.96)}to{opacity:1;transform:none}}`;
        document.head.appendChild(style);
    }

    const old = document.getElementById("aureaModal");
    if (old) old.remove();

    const overlay = document.createElement("div");
    overlay.id = "aureaModal";
    overlay.className = "aurea-modal-overlay";
    overlay.innerHTML = `
        <div class="aurea-modal" role="alertdialog" aria-modal="true" aria-labelledby="aureaModalTitle">
            <div class="aurea-modal-icon">!</div>
            <h3 id="aureaModalTitle"></h3>
            <p></p>
            <button type="button" class="aurea-modal-btn">OK</button>
        </div>`;
    overlay.querySelector("h3").textContent = title;
    overlay.querySelector("p").textContent = message;
    document.body.appendChild(overlay);

    const close = () => {
        overlay.remove();
        document.removeEventListener("keydown", onKey);
    };
    const onKey = e => { if (e.key === "Escape") close(); };
    overlay.querySelector(".aurea-modal-btn").addEventListener("click", close);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey);
    overlay.querySelector(".aurea-modal-btn").focus();
}
