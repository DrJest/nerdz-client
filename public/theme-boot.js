(function () {
  try {
    var s = JSON.parse(localStorage.getItem('nerdz-theme') || '{}');
    var ui = ['metro', 'xp', 'glass'].indexOf(s.ui) < 0 ? 'metro' : s.ui;
    var root = document.documentElement, o = (s.options || {})[ui] || {};
    root.setAttribute('data-ui', ui);
    document.getElementById('theme-css').setAttribute('href', 'themes/' + ui + '.css?v=' + root.getAttribute('data-build'));
    for (var k in o) if (/^data-[a-z]+$/.test(k) && o[k]) root.setAttribute(k, o[k]);
  } catch (e) { /* no storage: the default theme */ }
})();
