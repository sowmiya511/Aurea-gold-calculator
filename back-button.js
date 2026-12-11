/* Adds the Back button to any page that loads this file.
   Goes to the previous page; if there is none, goes to the home page. */
(function () {
  var p = location.pathname.toLowerCase();
  if (p === '/' || p === '/home.html') return;      // no Back button on the home page
  if (document.querySelector('.back-btn')) return;  // already added

  var a = document.createElement('a');
  a.className = 'back-btn';
  a.href = '/';
  a.textContent = '← Back';

  a.addEventListener('click', function (e) {
    var sameSite = document.referrer && new URL(document.referrer).origin === location.origin;
    if (sameSite && history.length > 1) {
      e.preventDefault();
      history.back();
    }
  });

  document.body.appendChild(a);
})();
