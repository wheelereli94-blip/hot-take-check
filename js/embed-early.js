// Runs before the page draws: adds the "embed" class when the page is opened with ?embed=1,
// so the header and footer never flash inside someone's iframe. Same file in every tool.
(function () {
  try {
    if (new URLSearchParams(location.search).get('embed') === '1') document.documentElement.classList.add('embed');
  } catch (e) { /* old browser: the header just shows */ }
}());
