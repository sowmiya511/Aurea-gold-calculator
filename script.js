let products = [];

// =====================================
// LOAD PRODUCTS FROM MYSQL
// =====================================

async function loadProducts() {
    try {
        console.log("SENDING REQUEST TO SERVER");

        const response = await fetch("/products");

        if (!response.ok) {
            throw new Error("Unable to load products");
        }

        products = await response.json();

        let categories = [...new Set(products.map(p => p.category))];

        let categoryDropdown = document.getElementById("category");

        categoryDropdown.innerHTML =
            '<option value="">Select Category</option>';

        categories.forEach(category => {
            let option = document.createElement("option");
            option.value = category;
            option.textContent = category;
            categoryDropdown.appendChild(option);
        });

    } catch (error) {
        console.error("Product Loading Error:", error);
    }
}


// =====================================
// AUTOMATIC GOLD RATE
// =====================================

let lastGoldRateDate = null;

async function loadGoldRate() {
    const status = document.getElementById("gold-rate-status");
    const dateDisplay = document.getElementById("gold-rate-date");
    const rateInput = document.getElementById("rate");

    try {
        status.textContent = "Fetching Chennai gold rate...";
        status.style.color = "#b7791f";

        const response = await fetch("/gold-rate");

        if (!response.ok) {
            throw new Error("Gold rate API failed");
        }

        const data = await response.json();

        console.log("LATEST GOLD RATE:", data);

        const newRate = Number(data.goldRate);
        const newDate = data.date;

        if (!Number.isFinite(newRate) || newRate <= 0 || !newDate) {
            throw new Error("Invalid gold rate or date received");
        }

        if (lastGoldRateDate === null) {
            rateInput.value = newRate.toFixed(2);
            lastGoldRateDate = newDate;
            calculate();

            status.textContent = "Live rate loaded successfully";
            status.style.color = "green";
        }

        else if (newDate !== lastGoldRateDate) {
            rateInput.value = newRate.toFixed(2);
            lastGoldRateDate = newDate;
            calculate();

            status.textContent = "New daily gold rate updated!";
            status.style.color = "green";
        }

        else {
            status.textContent = "Gold rate is up to date";
            status.style.color = "green";
        }

        dateDisplay.textContent =
            "Chennai | 22K (916) | Rate date: " + newDate;

    } catch (error) {
        console.error("Gold Rate Error:", error);

        if (lastGoldRateDate === null) {
            status.textContent =
                "Unable to fetch gold rate. Please enter manually.";
            status.style.color = "red";
        } else {
            status.textContent =
                "Unable to refresh. Previous rate retained.";
            status.style.color = "#b7791f";
        }
    }
}
// =====================================
// WEBSITE INITIALIZATION
// =====================================
document.addEventListener("DOMContentLoaded", async function () {

    if (document.getElementById("model")) {

        await loadProducts();
        await loadGoldRate();

        setInterval(loadGoldRate, 15 * 60 * 1000);
    }

});
// =====================================
// LOAD MODELS
// =====================================

function loadModels() {
    let category = document.getElementById("category").value;
    let modelDropdown = document.getElementById("model");

    modelDropdown.innerHTML =
        '<option value="">Select Model</option>';

    let filteredProducts = products.filter(
        p => p.category === category
    );

    filteredProducts.forEach(product => {
        let option = document.createElement("option");

        option.value = product.product_id;
        option.textContent = product.product_name;

        modelDropdown.appendChild(option);
    });
}


// =====================================
// SELECT PRODUCT
// =====================================

function selectProduct() {
    let selectedId = document.getElementById("model").value;

    let product = products.find(
        p => String(p.product_id) === String(selectedId)
    );

    if (product) {
        document.getElementById("weight").value = product.weight;

        document.getElementById("making").value =
            product.making_charge;

        document.getElementById("wastage").value =
            product.wastage;

        document.getElementById("tax").value =
            product.tax;

        calculate();
    }
}


// =====================================
// CALCULATE GOLD ESTIMATE
// =====================================

function calculate() {
    let rate = Number(document.getElementById("rate").value);
    let weight = Number(document.getElementById("weight").value);
    let making = Number(document.getElementById("making").value);
    let wastage = Number(document.getElementById("wastage").value);
    let tax = Number(document.getElementById("tax").value);

    let goldAmount = rate * weight;
    let makingAmount = goldAmount * making / 100;
    let wastageAmount = goldAmount * wastage / 100;

    let subtotal = goldAmount + makingAmount + wastageAmount;
    let taxAmount = subtotal * tax / 100;

    let total = subtotal + taxAmount;

    document.getElementById("goldAmount").value =
        goldAmount.toFixed(2);

    document.getElementById("makingAmount").value =
        makingAmount.toFixed(2);

    document.getElementById("wastageAmount").value =
        wastageAmount.toFixed(2);

    document.getElementById("taxAmount").value =
        taxAmount.toFixed(2);

    document.getElementById("total").value =
        total.toFixed(2);
}


// =====================================
// RESET FORM
// =====================================

function resetForm() {
    document.querySelectorAll("input:not(#rate)").forEach(function(input) {
        input.value = "";
    });

    document.getElementById("category").value = "";

    document.getElementById("model").innerHTML =
        '<option value="">Select Model</option>';

    document.getElementById("voiceStatus").textContent = "";

    calculate();
}


// =====================================
// SAVE BILL
// =====================================

async function saveBill() {
    console.log("SAVE BUTTON CLICKED");

    let rate = Number(document.getElementById("rate").value);
    let weight = Number(document.getElementById("weight").value);
    let total = Number(document.getElementById("total").value);

    let productId = document.getElementById("model").value;
    let category = document.getElementById("category").value;

    let product = products.find(
        p => String(p.product_id) === String(productId)
    );

    if (!product || !rate || !total) {
                await showMessage("Select a product", "Please select a product and enter the gold rate.", "error");
        return;
    }
        const customer = await askCustomerDetails();

    if (!customer) {
        return;   // Cancel was clicked
    }

    let customerName = customer.name;
    let phoneNumber = customer.phone;

    try {
        const response = await fetch("/save-bill", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                customer_name: customerName.trim(),
                customer_phone: phoneNumber,

                gold_rate: rate,
                gold_weight: weight,

                gold_amount: Number(
                    document.getElementById("goldAmount").value
                ),

                making_charge: Number(
                    document.getElementById("making").value
                ),

                making_amount: Number(
                    document.getElementById("makingAmount").value
                ),

                wastage_percentage: Number(
                    document.getElementById("wastage").value
                ),

                wastage_amount: Number(
                    document.getElementById("wastageAmount").value
                ),

                tax_percentage: Number(
                    document.getElementById("tax").value
                ),

                tax_amount: Number(
                    document.getElementById("taxAmount").value
                ),

                total_amount: total,
                product_id: product.product_id,
                category: category,
                product_name: product.product_name
            })
        });

        const result = await response.text();

        console.log("SERVER RESPONSE:", result);

        if (!response.ok) {
            throw new Error(result);
        }

                const idMatch = result.match(/Bill ID:\s*(\d+)/);
        await showMessage("Estimate saved", idMatch ? "Bill ID: " + idMatch[1] : result);

        // Generate PDF after successful MySQL saving
        


        populateEstimate(customerName.trim());

await generateEstimatePDF();

sendToWhatsApp(phoneNumber, customerName.trim());

        

    } catch (error) {
        console.error("Save Bill Error:", error);
                await showMessage("Unable to save estimate", error.message, "error");
    }
}


// =====================================
// PROFESSIONAL PRINT ESTIMATE
// =====================================
function validateEstimate() {
    const rate = Number(document.getElementById("rate").value);
    const weight = Number(document.getElementById("weight").value);
    const total = Number(document.getElementById("total").value);
    const productId = document.getElementById("model").value;

    const product = products.find(
        p => String(p.product_id) === String(productId)
    );

    return !!(product && rate && weight && total);
}


function populateEstimate(customerName) {
    let rate = Number(document.getElementById("rate").value);
    let weight = Number(document.getElementById("weight").value);
    let total = Number(document.getElementById("total").value);

    let category = document.getElementById("category").value;
    let productId = document.getElementById("model").value;

    let product = products.find(
        p => String(p.product_id) === String(productId)
    );

    if (!product || !rate || !weight || !total) {
        throw new Error("Please select a product and enter the gold rate!");
    }

    if (!customerName || !customerName.trim()) {
        customerName = "Valued Customer";
    }

    function currency(value) {
        return "₹ " + Number(value).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    let estimateNo = "EST" + Date.now();
    let date = new Date().toLocaleDateString("en-IN");

    document.getElementById("print-estimate-no").textContent = estimateNo;
    document.getElementById("print-date").textContent = date;
    document.getElementById("print-customer").textContent = customerName;

    document.getElementById("print-product-id").textContent =
        product.product_id;

    document.getElementById("print-category").textContent = category;

    document.getElementById("print-model").textContent =
        product.product_name;

    document.getElementById("print-rate").textContent = currency(rate);
    document.getElementById("print-weight").textContent = weight + " g";

    document.getElementById("print-gold").textContent =
        currency(document.getElementById("goldAmount").value);

    document.getElementById("print-making-percent").textContent =
        document.getElementById("making").value + "%";

    document.getElementById("print-making").textContent =
        currency(document.getElementById("makingAmount").value);

    document.getElementById("print-wastage-percent").textContent =
        document.getElementById("wastage").value + "%";

    document.getElementById("print-wastage").textContent =
        currency(document.getElementById("wastageAmount").value);

    document.getElementById("print-tax-percent").textContent =
        document.getElementById("tax").value + "%";

    document.getElementById("print-tax").textContent =
        currency(document.getElementById("taxAmount").value);

    document.getElementById("print-total").textContent =
        currency(total);
}



async function printEstimate() {
    // Check FIRST, before asking for the customer name
    if (!validateEstimate()) {
        showMessage(
            "Unable to print",
            "Please select a product and enter the gold rate!",
            "error"
        );
        return;
    }

    const customer = await askCustomerDetails({
        askPhone: false,
        nameRequired: false,
        title: "Print estimate",
        subtitle: "Leave empty to print as Valued Customer.",
        button: "Print"
    });

    if (customer === null) {
        return;   // Cancel was clicked
    }

    try {
        populateEstimate(customer.name || "Valued Customer");

        await generateEstimatePDF();

    } catch (error) {
        showMessage("Unable to print", error.message, "error");
    }
}
// =====================================
// VOICE INPUT
// =====================================

function startVoiceInput() {
    const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
                showMessage("Voice input not supported", "Please use Google Chrome.", "error");
        return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    const status = document.getElementById("voiceStatus");

    status.textContent = "Listening...";

    recognition.onresult = function(event) {
        const spokenText = event.results[0][0].transcript;

        status.textContent = "You said: " + spokenText;

        console.log("VOICE INPUT:", spokenText);

        // Automatically select category and model
        selectProductFromVoice(spokenText);
    };

    recognition.onerror = function(event) {
        status.textContent = event.error;
    };

    recognition.onend = function() {
        console.log("Voice recognition ended");
    };

    recognition.start();
}


// =====================================
// SELECT PRODUCT USING VOICE
// =====================================

function selectProductFromVoice(spokenText) {
    const searchText = spokenText.toLowerCase().trim();

    // Find matching model from MySQL products
    const matchedProduct = products.find(product =>
        product.product_name.toLowerCase().trim() === searchText
    );

    if (!matchedProduct) {
        document.getElementById("voiceStatus").textContent =
            "Product not found. Please try again.";

        return;
    }

    // Automatically select category
    document.getElementById("category").value =
        matchedProduct.category;

    // Load models for selected category
    loadModels();

    // Automatically select model
    document.getElementById("model").value =
        matchedProduct.product_id;

    // Fill calculator details
    selectProduct();

    document.getElementById("voiceStatus").textContent =
        "Selected: " + matchedProduct.category +
        " - " + matchedProduct.product_name;
}


// =====================================
// GENERATE PDF
// =====================================

 
// =====================================
// FIT ESTIMATE ON ONE PAGE
// =====================================

function fitEstimateToOnePage(clone) {

    // A4 with 5mm margins, drawn at 800px width = about 1148px height
    const MAX_HEIGHT = 1060;

    if (clone.scrollHeight <= MAX_HEIGHT) {
        return;
    }

    if (!document.getElementById("pdf-fit-style")) {

        const style = document.createElement("style");
        style.id = "pdf-fit-style";

        style.textContent = `
            #print-estimate.pdf-compact .receipt-header { margin-bottom: calc(8px * var(--s)); }
            #print-estimate.pdf-compact .receipt-header h1 { font-size: calc(26px * var(--s)); margin: 0 0 calc(4px * var(--s)); }
            #print-estimate.pdf-compact .receipt-header h2 { font-size: calc(15px * var(--s)); margin: 0 0 calc(3px * var(--s)); }
            #print-estimate.pdf-compact .receipt-header p { font-size: calc(11px * var(--s)); }
            #print-estimate.pdf-compact hr { margin: calc(8px * var(--s)) 0; }
            #print-estimate.pdf-compact .receipt-info { font-size: calc(12px * var(--s)); gap: calc(6px * var(--s)); }
            #print-estimate.pdf-compact h3 { font-size: calc(13px * var(--s)); margin: calc(8px * var(--s)) 0 calc(4px * var(--s)); }
            #print-estimate.pdf-compact table { font-size: calc(12px * var(--s)); }
            #print-estimate.pdf-compact td { padding: calc(4px * var(--s)) calc(10px * var(--s)); }
            #print-estimate.pdf-compact .print-total { padding: calc(9px * var(--s)) calc(14px * var(--s)); margin-top: calc(8px * var(--s)); }
            #print-estimate.pdf-compact .print-total strong:first-child { font-size: calc(13px * var(--s)); }
            #print-estimate.pdf-compact .print-total strong:last-child { font-size: calc(17px * var(--s)); }
            #print-estimate.pdf-compact .signature-section { margin-top: calc(28px * var(--s)); font-size: calc(11px * var(--s)); }
            #print-estimate.pdf-compact .receipt-footer { margin-top: calc(8px * var(--s)); font-size: calc(10px * var(--s)); line-height: 1.4; }
            #print-estimate.pdf-compact .receipt-footer p { font-size: calc(10px * var(--s)); margin: 0 0 calc(3px * var(--s)); }
        `;

        document.head.appendChild(style);
    }

    clone.classList.add("pdf-compact");

    let scale = 1;
    clone.style.setProperty("--s", scale);

    // Shrink a little at a time until it fits
    while (clone.scrollHeight > MAX_HEIGHT && scale > 0.55) {
        scale = Math.round((scale - 0.05) * 100) / 100;
        clone.style.setProperty("--s", scale);
    }
}


async function generateEstimatePDF() {

    const original = document.getElementById("print-estimate");

    if (!original) {
                showMessage("Cannot print", "Estimate element not found.", "error");
        return;
    }

    if (typeof html2pdf === "undefined") {
                showMessage("Cannot print", "PDF library not loaded.", "error");
        return;
    }

    const PDF_WIDTH = 800;

    const wrapper = document.createElement("div");

    wrapper.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        width: ${PDF_WIDTH}px;
        background: white;
        z-index: -1;
        overflow: visible;
    `;

    const clone = original.cloneNode(true);

    const force = {
        display: "block",
        position: "static",
        left: "0",
        top: "0",
        right: "auto",
        bottom: "auto",
        width: PDF_WIDTH + "px",
        maxWidth: PDF_WIDTH + "px",
        margin: "0",
        padding: "8px 20px",
        boxSizing: "border-box",
        backgroundColor: "#ffffff",
        transform: "none",
        height: "auto",
        overflow: "visible",
        visibility: "visible",
        opacity: "1"
    };

    for (const [prop, val] of Object.entries(force)) {
        clone.style.setProperty(prop, val, "important");
    }

    wrapper.appendChild(clone);
    document.body.appendChild(wrapper);

    await new Promise(resolve =>
        requestAnimationFrame(() =>
            requestAnimationFrame(resolve)
        )
    );

    // FIT EVERYTHING ON ONE A4 PAGE
    // If the estimate is taller than one page (for example the old gold
    // exchange estimate), make it compact and shrink it until it fits.
    fitEstimateToOnePage(clone);

    const options = {
        margin: [5, 5, 5, 5],
        filename: "Gold_Estimate.pdf",
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
            x: 0,
            y: 0,
            scrollX: 0,
            scrollY: 0,
            windowWidth: PDF_WIDTH,
            width: PDF_WIDTH,
            height: clone.scrollHeight
        },
        jsPDF: {
            unit: "mm",
            format: "a4",
            orientation: "portrait"
        },
        pagebreak: {
            mode: ["avoid-all"]
        }
    };

    try {
        await html2pdf().set(options).from(clone).save();
    } catch (error) {
        console.error("PDF ERROR:", error);
               showMessage("PDF generation failed", error.message, "error");
    } finally {
        wrapper.remove();
        original.style.display = "none";
    }
}





function sendToWhatsApp(phoneNumber, customerName) {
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
        "*TOTAL: " + get("print-total") + "*\n\n" +
        "This is a price estimate only, not a tax invoice. " +
        "Final price may vary according to the actual gold rate and product weight.";

    const url = "https://wa.me/" + number + "?text=" + encodeURIComponent(message);
    window.open(url, "_blank");
}


function goToExchange() {
    const total = Number(document.getElementById("total").value);
    const rate = Number(document.getElementById("rate").value);

    const productId = document.getElementById("model").value;
    const product = products.find(
        p => String(p.product_id) === String(productId)
    );

    if (!total || !rate || !product) {
                showMessage("Select a product", "Please select a product first.", "error");
        return;
    }

    // Full estimate details, needed by the Old Gold Exchange page for saving
    const currentEstimate = {
        productId: product.product_id,
        category: document.getElementById("category").value,
        model: product.product_name,
        goldRate: rate,
        weight: Number(document.getElementById("weight").value),
        goldAmount: Number(document.getElementById("goldAmount").value),
        makingCharge: Number(document.getElementById("making").value),
        making: Number(document.getElementById("makingAmount").value),
        wastagePercentage: Number(document.getElementById("wastage").value),
        wastage: Number(document.getElementById("wastageAmount").value),
        taxPercentage: Number(document.getElementById("tax").value),
        tax: Number(document.getElementById("taxAmount").value),
        total: total
    };

    sessionStorage.setItem("currentEstimate", JSON.stringify(currentEstimate));
    sessionStorage.setItem("exchangeTotal", total);
    sessionStorage.setItem("exchangeRate", rate);

    window.location.href = "exchange.html";
}
