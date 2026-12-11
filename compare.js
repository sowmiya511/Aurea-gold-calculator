/* Aurea comparison page
   Reads the selected estimate IDs from localStorage: aureaCompareIds
   and loads the matching saved estimates from GET /bills.
*/
const selectedIds = readSelectedIds();
let selectedEstimates = [];
let activeOccasion = "daily";

const money = value => "₹" + Number(value || 0).toLocaleString("en-IN", {maximumFractionDigits: 2});
const number = value => Number(value || 0);
const firstValue = (obj, keys, fallback = 0) => {
  for (const key of keys) {
    if (obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== "") return obj[key];
  }
  return fallback;
};

function readSelectedIds() {
  try {
    const ids = JSON.parse(localStorage.getItem("aureaCompareIds") || "[]");
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
}

function normalizeEstimate(item) {
  const weight = number(firstValue(item, ["weight", "gold_weight", "product_weight"]));
  const gold = number(firstValue(item, ["gold_amount", "goldAmount", "gold_value", "goldValue"], 0));
  const making = number(firstValue(item, ["making_amount", "making_charge_amount", "makingChargeAmount"], 0));
  const wastage = number(firstValue(item, ["wastage_amount", "wastage_charge_amount", "wastageAmount"], 0));
  const tax = number(firstValue(item, ["tax_amount", "gst_amount", "taxAmount"], 0));
  const total = number(firstValue(item, ["total_amount", "total_payable", "total", "grand_total", "totalAmount"], gold + making + wastage + tax));
  const category = firstValue(item, ["category", "product_category"], "Jewellery");
  const name = firstValue(item, ["product_name", "model_name", "model", "name"], "Selected jewellery");
  const makingRate = number(firstValue(item, ["making_charge", "making_percentage", "making_percent", "making_rate"], 0));
  const wastageRate = number(firstValue(item, ["wastage", "wastage_percentage", "wastage_percent", "wastage_rate"], 0));
  const goldValue = gold || Math.max(0, total - making - wastage - tax);
  const chargeTotal = making + wastage;
  return {
    raw: item,
    id: String(firstValue(item, ["id", "bill_id", "estimate_id", "billId"], "")),
    category: String(category),
    name: String(name),
    weight,
    gold: goldValue,
    making,
    wastage,
    tax,
    total,
    makingRate,
    wastageRate,
    goldShare: total > 0 ? (goldValue / total) * 100 : 0,
    pricePerGram: weight > 0 ? total / weight : 0,
    chargesPerGram: weight > 0 ? chargeTotal / weight : 0
  };
}

function render() {
  const container = document.getElementById("comparisonContainer");
  const empty = document.getElementById("emptyMessage");
  const breakdown = document.getElementById("breakdownSection");
  const recommendation = document.getElementById("recommendationCard");

  if (selectedEstimates.length < 2) {
    container.innerHTML = "";
    empty.hidden = false;
    breakdown.hidden = true;
    recommendation.hidden = true;
    return;
  }
  empty.hidden = true;
  breakdown.hidden = false;
  recommendation.hidden = false;
  document.getElementById("selectionCount").textContent = `${selectedEstimates.length} pieces selected`;
  container.style.setProperty("--item-count", selectedEstimates.length);
  breakdown.style.setProperty("--item-count", selectedEstimates.length);

  const metrics = [
    ["Total payable", x => money(x.total), true],
    ["Gold weight", x => `${x.weight.toFixed(2)} g`],
    ["Gold value", x => money(x.gold)],
    ["Making charges", x => money(x.making)],
    ["Wastage charges", x => money(x.wastage)],
    ["Tax", x => money(x.tax)],
    ["Gold value share", x => `${x.goldShare.toFixed(2)}%`],
    ["Price per gram", x => x.weight ? money(x.pricePerGram) : "—"],
    ["Charges per gram", x => x.weight ? money(x.chargesPerGram) : "—"]
  ];

  let markup = `<div class="metric-label" style="background:transparent;color:var(--wine)">FEATURES</div>`;
  selectedEstimates.forEach((item, index) => {
    markup += `<div class="product-heading">
      <span class="product-index">0${index + 1}</span>
      <i class="ti ti-diamond product-icon"></i>
      <span class="product-name">${escapeHtml(item.name)}</span>
      <span class="product-meta">${escapeHtml(item.category)}</span>
    </div>`;
  });

  metrics.forEach(([label, format, strong]) => {
    markup += `<div class="metric-label">${label}</div>`;
    selectedEstimates.forEach(item => {
      const value = format(item);
      markup += `<div class="metric-value ${strong ? "strong" : ""}">${value}</div>`;
    });
  });
  container.innerHTML = markup;

  renderBreakdown();
  renderRecommendation();
}

function renderBreakdown() {
  const container = document.getElementById("breakdownContainer");
  let html = `<div class="breakdown-label">Cost split</div>`;
  selectedEstimates.forEach(item => {
    const total = item.gold + item.making + item.wastage + item.tax;
    const safeTotal = total > 0 ? total : 1;
    const parts = [
      ["gold-segment", item.gold],
      ["making-segment", item.making],
      ["wastage-segment", item.wastage],
      ["tax-segment", item.tax]
    ];
    html += `<div class="breakdown-item"><div class="stacked-bar" role="img" aria-label="Gold ${share(item.gold,safeTotal)}%, making ${share(item.making,safeTotal)}%, wastage ${share(item.wastage,safeTotal)}%, tax ${share(item.tax,safeTotal)}%">`;
    parts.forEach(([cls, amount]) => {
      html += `<span class="${cls}" style="width:${share(amount,safeTotal)}%"></span>`;
    });
    html += `</div></div>`;
  });
  container.innerHTML = html;
}
function share(part, total) { return Math.max(0, Math.min(100, number(part) / total * 100)); }


// CHANGED: new renderRecommendation shows the processing animation,
// then calls buildRecommendation() after a short delay
let aiTimer;

function renderRecommendation() {
  if (selectedEstimates.length < 2) return;

  const card = document.getElementById("recommendationCard");
  const title = document.getElementById("aiTitle");
  const status = document.getElementById("aiStatus");

  card.classList.add("processing");
  title.textContent = "Analysing your estimates…";
  status.innerHTML = '<i class="ti ti-loader-2"></i> Processing';

  clearTimeout(aiTimer);
  aiTimer = setTimeout(() => {
    buildRecommendation();
    title.textContent = "AI recommendation";
    status.innerHTML = '<i class="ti ti-wand"></i> Personalised insight';
    card.classList.remove("processing");
  }, 1800);
}


// CHANGED: renamed from renderRecommendation (logic is unchanged)
function buildRecommendation() {
  const budget = number(document.getElementById("budgetInput").value);
  const sortedGold = [...selectedEstimates].sort((a,b) => b.goldShare - a.goldShare);
  const sortedCharges = [...selectedEstimates].sort((a,b) => a.chargesPerGram - b.chargesPerGram);
  const sortedGram = [...selectedEstimates].sort((a,b) => a.pricePerGram - b.pricePerGram);
  const occasion = activeOccasion;
  let preferred = occasion === "investment" ? sortedGold[0] :
                  occasion === "wedding" ? [...selectedEstimates].sort((a,b) => b.weight-a.weight)[0] :
                  occasion === "gift" ? [...selectedEstimates].sort((a,b) => a.total-b.total)[0] :
                  sortedCharges[0];

  const withinBudget = budget > 0 ? selectedEstimates.filter(x => x.total <= budget) : [];
  const budgetLine = budget > 0
    ? (withinBudget.length
        ? `${withinBudget.length} of ${selectedEstimates.length} selected estimates are within your ${money(budget)} budget.`
        : `None of the selected estimates currently fit within your ${money(budget)} budget.`)
    : "Add a budget above to see which selected estimates fall within your spending range.";

  const reasons = [];
  reasons.push(`${preferred.name} has been highlighted for ${occasionLabel(occasion).toLowerCase()} because ${reasonFor(occasion, preferred)}.`);
  if (sortedGold[0].goldShare > 0) reasons.push(`${sortedGold[0].name} has the highest gold-value share among these selections (${sortedGold[0].goldShare.toFixed(2)}%).`);
  if (sortedCharges[0].weight > 0) reasons.push(`${sortedCharges[0].name} has the lowest combined making and wastage charges per gram (${money(sortedCharges[0].chargesPerGram)} / g).`);
  if (sortedGram[0].weight > 0) reasons.push(`${sortedGram[0].name} has the lowest total price per gram (${money(sortedGram[0].pricePerGram)} / g).`);
  if (budget > 0) reasons.push(budgetLine);

  document.getElementById("recommendationContent").innerHTML = `
    <p class="recommendation-summary"><strong>${escapeHtml(preferred.name)}</strong> is the suggested match for your ${occasionLabel(occasion).toLowerCase()} preference based on the estimate details available.</p>
    <ul class="insight-list">${reasons.map(r => `<li><i class="ti ti-check"></i><span>${escapeHtml(r)}</span></li>`).join("")}</ul>`;
}

function reasonFor(occasion, item) {
  if (occasion === "investment") return `it offers the strongest gold-value share (${item.goldShare.toFixed(2)}%)`;
  if (occasion === "wedding") return `it has the highest gold weight (${item.weight.toFixed(2)} g) in this comparison`;
  if (occasion === "gift") return `its estimate total is ${money(item.total)}, the lowest total among the selected pieces`;
  return `its combined making and wastage charges per gram are ${money(item.chargesPerGram)}`;
}
function occasionLabel(value) {
  return ({daily:"Daily wear", wedding:"Wedding", gift:"Gift", investment:"Investment"})[value] || "Daily wear";
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));

}
function generateComparisonBill() {
  if (selectedEstimates.length < 2) {
    showAureaMessage("Please select at least 2 estimates to compare.");
    return;
  }

  const items = selectedEstimates;

  const getRaw = (item, keys, fallback = "") =>
    firstValue(item.raw, keys, fallback);

  const formatPercent = value =>
    Number(value || 0).toFixed(0) + "%";

  const getTaxRate = item => {
    const savedRate = getRaw(item, [
      "tax_percentage", "tax_percent", "tax_rate", "gst_rate"
    ], null);

    if (savedRate !== null) return number(savedRate);

    const subtotal = item.gold + item.making + item.wastage;
    return subtotal > 0 ? (item.tax / subtotal) * 100 : 0;
  };

  const getGoldRate = item => {
    const savedRate = getRaw(item, [
      "gold_rate", "goldRate", "rate_per_gram", "gold_rate_per_gram"
    ], 0);

    return number(savedRate) || (item.weight > 0 ? item.gold / item.weight : 0);
  };

  const rates = items.map(getGoldRate);
  const sameRate = rates.every(rate => rate === rates[0]);

  const goldRateText = sameRate
    ? money(rates[0]) + " per g"
    : "Varies by estimate (see gold prices below)";

  const totals = items.map(item => item.total);
  const difference = Math.max(...totals) - Math.min(...totals);

  const customer = getRaw(items[0], [
    "customer_name", "customerName", "customer"
  ], "Valued Customer");

  const date = new Date().toLocaleDateString("en-IN");

  const rows = [
    ["Product ID", item => getRaw(item, ["product_id", "productId", "id"], "—")],
    ["Category", item => item.category],
    ["Model", item => item.name],
    ["Weight", item => item.weight + " g"],
    ["Gold price", item => money(item.gold)],
    ["Making charge", item =>
      (item.makingRate ? formatPercent(item.makingRate) + " · " : "") + money(item.making)],
    ["Wastage", item =>
      (item.wastageRate ? formatPercent(item.wastageRate) + " · " : "") + money(item.wastage)],
    ["Tax", item => formatPercent(getTaxRate(item)) + " · " + money(item.tax)]
  ];

  let table = `
    <table class="aurea-bill-table">
      <thead>
        <tr>
          <th>Details</th>
          ${items.map((item, i) => `<th>Option ${i + 1}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
  `;

  rows.forEach(([label, getValue]) => {
    table += `
      <tr>
        <td>${escapeHtml(label)}</td>
        ${items.map(item => `<td>${escapeHtml(String(getValue(item)))}</td>`).join("")}
      </tr>
    `;
  });

  table += `
      <tr class="aurea-total-row">
        <td>TOTAL</td>
        ${items.map(item => `<td>${money(item.total)}</td>`).join("")}
      </tr>
      </tbody>
    </table>
  `;

  const bill = document.createElement("div");
  bill.id = "aurea-comparison-print";

  bill.innerHTML = `
    <header class="aurea-bill-header">
    <br><br>
      <h1>AUREA</h1>
      <br>
      <h3>JEWELLERY COMPARISON ESTIMATE</h3>
      <br>
      <p>Gold rate (22K - 916): ${goldRateText}</p>
      <br>
    </header>

    <div class="aurea-bill-meta">
      <span>Estimate No: EST${Date.now().toString().slice(-7)}</span>
      <span>Customer: ${escapeHtml(String(customer))}</span>
      <span>Date: ${date}</span>
    </div>

    ${table}

    <div class="aurea-price-difference">
      <span>Price difference</span>
      <strong>${money(difference)}</strong>
    </div>

    <div class="aurea-signatures">
      <div>Customer signature</div>
      <div>Authorised signature</div>
    </div>

    <footer class="aurea-bill-footer">
      Thank you for visiting Aurea. This is a price estimate only, not a tax invoice.<br>
      Final price may vary according to the actual gold rate and product weight.
    </footer>
  `;

  let style = document.getElementById("aurea-print-style");

  if (!style) {
    style = document.createElement("style");
    style.id = "aurea-print-style";

    style.textContent = `
      #aurea-comparison-print {
        display: none;
        font-family: Arial, sans-serif;
        color: #333;
        background: white;
      }

      @page {
        size: A4 portrait;   /* CHANGED: typo fixed (was "potrait") */
        margin: 12mm;
      }

      @media print {
        body.printing-aurea-comparison > *:not(#aurea-comparison-print) {
          display: none !important;
        }

        body.printing-aurea-comparison #aurea-comparison-print {
          display: block !important;
          width: 100%;
          background: white;
          color: #333;
          font-family: Arial, sans-serif;
        }

        .aurea-bill-header {
          text-align: center;
          border-bottom: 1px solid #ddd;
          padding-bottom: 12px;
        }

        .aurea-bill-header h1 {
          color: #641c35;
          font-size: 27px;
          letter-spacing: 3px;
          margin: 0;
        }

        .aurea-bill-header h3 {
          font-size: 15px;
          letter-spacing: 1.5px;
          margin: 3px 0;
        }

        .aurea-bill-header p {
          color: #666;
          font-size: 13px;
          margin: 2px;
        }

        .aurea-bill-meta {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          padding: 13px 0;
          border-bottom: 1px solid #ddd;
          font-size: 12px;
        }

        .aurea-bill-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 20px;
          font-size: 12px;
        }

        .aurea-bill-table th,
        .aurea-bill-table td {
          padding: 8px 9px;
          text-align: right;
          border-bottom: 1px solid #eee;
        }

        .aurea-bill-table th:first-child,
        .aurea-bill-table td:first-child {
          text-align: left;
          color: #666;
        }

        .aurea-bill-table th {
          font-size: 13px;
          color: #222;
          border-bottom: 1px solid #bbb;
        }

        .aurea-total-row td {
          background: #641c35 !important;
          color: white !important;
          font-weight: bold;
          padding: 11px 9px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .aurea-price-difference {
          display: flex;
          justify-content: space-between;
          padding: 12px;
          margin-top: 14px;
          background: #f3f3f3 !important;
          border-radius: 9px;
          font-size: 13px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .aurea-signatures {
          display: flex;
          justify-content: space-between;
          margin-top: 48px;
          gap: 20%;
          text-align: center;
          color: #666;
          font-size: 12px;
        }

        .aurea-signatures div {
          width: 40%;
          border-top: 1px solid #ccc;
          padding-top: 7px;
        }

        .aurea-bill-footer {
          text-align: center;
          border-top: 1px solid #ddd;
          margin-top: 18px;
          padding-top: 12px;
          font-size: 11px;
          line-height: 1.7;
          color: #666;
        }
      }
    `;

    document.head.appendChild(style);
  }

  document.body.appendChild(bill);
  document.body.classList.add("printing-aurea-comparison");

  const cleanup = () => {
    document.body.classList.remove("printing-aurea-comparison");
    bill.remove();
    window.removeEventListener("afterprint", cleanup);
  };

  window.addEventListener("afterprint", cleanup);

  window.print();
}




async function loadComparison() {
  const container = document.getElementById("comparisonContainer");
  if (selectedIds.length < 2 || selectedIds.length > 3) {
    container.innerHTML = "";
    document.getElementById("emptyMessage").hidden = false;
    return;
  }
  try {
    const response = await fetch("/bills", {cache:"no-store"});
    if (!response.ok) throw new Error("Could not load saved estimates.");
    const bills = await response.json();
    if (!Array.isArray(bills)) throw new Error("Unexpected estimate response.");
    const byId = new Map(bills.map(item => [String(firstValue(item, ["id","bill_id","estimate_id","billId"], "")), item]));
    selectedEstimates = selectedIds.map(id => byId.get(id)).filter(Boolean).map(normalizeEstimate);
    if (selectedEstimates.length < 2) {
      container.innerHTML = "";
      document.getElementById("emptyMessage").hidden = false;
      document.getElementById("emptyMessage").querySelector("p").textContent =
        "Some selected estimates could not be found. Return to history, select at least two saved estimates, and compare again.";
      return;
    }
    render();
  } catch (error) {
    console.error("Aurea comparison error:", error);
    container.innerHTML = `<div class="loading-state">Unable to load estimates. Please open this page through your Aurea server (localhost:3000) and try again.</div>`;
  }
}


const budgetInput = document.getElementById("budgetInput");

if (budgetInput) {
  budgetInput.addEventListener("input", renderRecommendation);
}

document.querySelectorAll(".occasion-chip").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".occasion-chip").forEach(x =>
      x.classList.remove("active")
    );

    button.classList.add("active");
    activeOccasion = button.dataset.occasion;

    if (selectedEstimates.length >= 2) {
      renderRecommendation();
    }
  });
});

const pdfButton = document.getElementById("pdfButton");

if (pdfButton) {
  pdfButton.addEventListener("click", generateComparisonBill);
}
const addButton = document.getElementById("addButton");

if (addButton) {
  addButton.addEventListener("click", () => {
    window.location.href = "history.html";
  });
}

loadComparison();

/* ===== Aurea maroon & beige message popup (replaces browser alert) ===== */
function showAureaMessage(message, title = "Aurea") {
  const old = document.getElementById("aureaModal");
  if (old) old.remove();

  const overlay = document.createElement("div");
  overlay.id = "aureaModal";
  overlay.className = "aurea-modal-overlay";
  overlay.innerHTML = `
    <div class="aurea-modal" role="alertdialog" aria-modal="true" aria-labelledby="aureaModalTitle">
      <div class="aurea-modal-icon"><i class="ti ti-scale"></i></div>
      <h3 id="aureaModalTitle">${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <button type="button" class="aurea-modal-btn">OK</button>
    </div>`;
  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector(".aurea-modal-btn").addEventListener("click", close);
  overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", function esc(e) {
    if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); }
  });
  overlay.querySelector(".aurea-modal-btn").focus();
}
