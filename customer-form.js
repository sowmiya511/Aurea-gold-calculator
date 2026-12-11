/* Keeps the original text from index.html and puts it back when no override is given */
function setText(el, override) {
  if (el.dataset.original === undefined) el.dataset.original = el.textContent;
  el.textContent = override || el.dataset.original;
}

/* askCustomerDetails(options) opens the form and returns a Promise:
     { name, phone }  when the person saves
     null             when the person cancels
   Options (all optional):
     askPhone  false = ask only for the name   (default true)
     nameRequired  false = name can be left empty (default true)
     title     heading text
     subtitle  small text under the heading
     button    text on the save button
   Use it like:  const customer = await askCustomerDetails();  */
function askCustomerDetails(options) {
  options = options || {};
  var askPhone = options.askPhone !== false;
  var nameRequired = options.nameRequired !== false;

  return new Promise(function (resolve) {
    var overlay = document.getElementById('customerModal');
    var form    = document.getElementById('customerForm');
    var nameEl  = document.getElementById('custName');
    var phoneEl = document.getElementById('custPhone');
    var errEl   = document.getElementById('custError');
    var cancel  = document.getElementById('custCancel');
    var phoneLabel = form.querySelector('label[for="custPhone"]');

    // Text comes from index.html by default; options only override it for that one use
    setText(form.querySelector('h3'), options.title);
    setText(form.querySelector('.cm-sub'), options.subtitle);
    setText(form.querySelector('.cm-save'), options.button);
    phoneLabel.style.display = phoneEl.style.display = askPhone ? '' : 'none';

    errEl.textContent = '';
    overlay.hidden = false;
    nameEl.focus();

    function finish(result) {
      overlay.hidden = true;
      form.removeEventListener('submit', onSubmit);
      cancel.removeEventListener('click', onCancel);
      overlay.removeEventListener('mousedown', onBackdrop);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    }

    function onSubmit(e) {
      e.preventDefault();
      var name  = nameEl.value.trim();
      var phone = phoneEl.value.replace(/\D/g, '');   // digits only

      if (nameRequired && !name) { errEl.textContent = 'Unable to save. Enter the customer name.'; nameEl.focus(); return; }
      if (askPhone && !phone) {
        errEl.textContent = 'Unable to save. Enter the WhatsApp number.'; phoneEl.focus(); return;
      }
      if (askPhone && !/^[6-9]\d{9}$/.test(phone) && !/^91[6-9]\d{9}$/.test(phone)) {
        errEl.textContent = 'Unable to save. Enter a valid Indian WhatsApp number.'; phoneEl.focus(); return;
      }

      form.reset();
      finish({ name: name, phone: askPhone ? phone : '' });
    }
    function onCancel()    { form.reset(); finish(null); }
    function onBackdrop(e) { if (e.target === overlay) onCancel(); }
    function onKey(e)      { if (e.key === 'Escape') onCancel(); }

    form.addEventListener('submit', onSubmit);
    cancel.addEventListener('click', onCancel);
    overlay.addEventListener('mousedown', onBackdrop);
    document.addEventListener('keydown', onKey);
  });
}


/* showMessage(title, text, type) shows a message box instead of alert().
   type is 'ok' (default) or 'error'. Returns a Promise that resolves when OK is clicked.
   Use it like:  await showMessage('Estimate saved', 'Bill ID: 52');  */
function showMessage(title, text, type) {
  return new Promise(function (resolve) {
    var overlay = document.getElementById('messageModal');
    var icon    = document.getElementById('msgIcon');
    var ok      = document.getElementById('msgOk');

    document.getElementById('msgTitle').textContent = title;
    document.getElementById('msgText').textContent  = text;
    icon.className   = 'cm-icon ' + (type === 'error' ? 'err' : 'ok');
    icon.textContent = type === 'error' ? '!' : '✓';

    overlay.hidden = false;
    ok.focus();

    function done() {
      overlay.hidden = true;
      ok.removeEventListener('click', done);
      document.removeEventListener('keydown', onKey);
      resolve();
    }
    function onKey(e) { if (e.key === 'Escape' || e.key === 'Enter') done(); }

    ok.addEventListener('click', done);
    document.addEventListener('keydown', onKey);
  });
}
