/* Shared badge nav + year links. One source of truth for every page.
   Adding a fun page = add one line to BADGES below (+ the page file).
   Each page provides a placeholder:
     <nav class="fun-badges" aria-label="Fun pages" data-fun-nav data-page="podcasts"></nav>
   Homepage uses class="badges" id="funBadges" data-page="home" (no HOME badge). */
(function () {
  var BADGES = [
    { key: "home",      label: "HOME",              href: "/",             color: "#0000cc", extra: false, homeOnly: false },
    { key: "bev",       label: "BEV<br>RANKINGS",   href: "/bevrankings/", color: "#000080", extra: false },
    { key: "podcasts",  label: "PODCAST<br>STATS",  href: "/podcasts/",    color: "#800080", extra: false },
    { key: "movies",    label: "MOVIES",            href: "/movies/",      color: "#006400", extra: false },
    { key: "crossword", label: "CROSSWORD<br>STATS", href: "/crossword/",  color: "#007070", extra: false },
    { key: "pinball",   label: "PINBALL",           href: "/pinball/",     color: "#8b0000", extra: true },
    { key: "transit",   label: "TRANSIT",           href: "/transit/",     color: "#b8860b", extra: true },
    { key: "flights",   label: "FLIGHTS",           href: "/flights/",     color: "#1e6fa8", extra: true },
    { key: "flip7",     label: "FLIP 7",            href: "/flip7/",       color: "#0e7c86", extra: true }
  ];
  var MORE_COLOR = "#666";

  function renderNav(el) {
    var page = el.getAttribute("data-page") || "";
    var home = page === "home";
    var prefix = home ? "badge-" : "fun-badge fun-badge-";
    var extraCls = home ? "badge-extra" : "fun-badge-extra";
    var current = null;
    BADGES.forEach(function (b) { if (b.key === page) current = b; });
    var open = false;

    var html = "";
    BADGES.forEach(function (b) {
      if (b.extra || (home && b.key === "home")) return;
      html += badgeHtml(b);
    });
    html += '<button type="button" class="' + prefix + 'more" style="background:' + MORE_COLOR +
      '" aria-expanded="' + open + '">' + (open ? "&laquo; LESS" : "MORE &raquo;") + "</button>";
    BADGES.forEach(function (b) {
      if (!b.extra) return;
      html += badgeHtml(b);
    });
    el.innerHTML = html;

    function badgeHtml(b) {
      var cls = prefix + b.key + (b.extra ? " " + extraCls : "") +
        (!home && b.key === page ? " fun-badge-current" : "");
      var cur = !home && b.key === page ? ' aria-current="page"' : "";
      return '<a class="' + cls + '"' + cur + ' href="' + b.href +
        '" style="background:' + b.color + '">' + b.label + "</a>";
    }

    var m = el.querySelector("." + (home ? "badge-more" : "fun-badge-more"));
    m.addEventListener("click", function () {
      var isOpen = el.classList.toggle("open");
      m.innerHTML = isOpen ? "&laquo; LESS" : "MORE &raquo;";
      m.setAttribute("aria-expanded", String(isOpen));
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-fun-nav]"), renderNav);

  /* Year text-links (podcasts, crossword). opts:
       years: array of year values (strings or numbers)
       current: active year value
       links: true renders <a href="?year=YYYY">, false renders <button>
       onSelect(year): called on click
     Returns setCurrent(year) to move the pink active state. */
  window.renderYearLinks = function (el, opts) {
    function html() {
      return opts.years.map(function (y, i) {
        var active = String(y) === String(opts.current);
        var sep = i ? '<span class="year-sep" aria-hidden="true">\u00b7</span>' : "";
        if (opts.links) {
          return sep + '<a class="year-tab" href="?year=' + y + '" data-year="' + y + '"' +
            (active ? ' aria-current="true"' : "") + ">" + y + "</a>";
        }
        return sep + '<button type="button" class="year-tab" data-year="' + y +
          '" aria-current="' + active + '">' + y + "</button>";
      }).join("");
    }
    el.innerHTML = html();
    el.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest(".year-tab") : null;
      if (!t) return;
      e.preventDefault();
      opts.current = t.getAttribute("data-year");
      el.innerHTML = html();
      opts.onSelect(opts.current);
    });
    return function setCurrent(y) {
      opts.current = y;
      el.innerHTML = html();
    };
  };
})();
