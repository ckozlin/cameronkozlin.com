/* Visitor counter: a real count, backed by Abacus (abacus.jasoncameron.dev),
   the same service behind the Beverage Diary "Sip Signal" ping.
   Each page load hits /hit/<namespace>/<key> once, which increments the
   counter server-side and returns the new total. If the request fails
   (offline, service down), the placeholder digits in the markup stay put. */
(function () {
  var NAMESPACE = "cameronkozlin-portfolio-ckoz37";
  var KEY = "visitors";
  var MIN_DIGITS = 6;

  var counter = document.getElementById("visitorCounter");
  if (!counter || !window.fetch) return;

  function render(value) {
    var digits = String(value);
    while (digits.length < MIN_DIGITS) digits = "0" + digits;
    counter.textContent = "";
    for (var i = 0; i < digits.length; i++) {
      var cell = document.createElement("i");
      cell.textContent = digits.charAt(i);
      counter.appendChild(cell);
    }
    counter.setAttribute("aria-label", "number " + value);
  }

  fetch("https://abacus.jasoncameron.dev/hit/" + NAMESPACE + "/" + KEY, {
    cache: "no-store"
  })
    .then(function (response) {
      if (!response.ok) throw new Error("counter request failed");
      return response.json();
    })
    .then(function (data) {
      var value = data && data.value;
      if (typeof value === "number" && isFinite(value) && value >= 0) {
        render(Math.floor(value));
      }
    })
    .catch(function () {
      /* Keep the fallback digits already in the page. */
    });
})();
