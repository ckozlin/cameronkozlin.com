/* Greatest Hits vinyls: idle spin, drag-to-spin with fling physics. */
(function () {
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var discs = Array.prototype.map.call(document.querySelectorAll(".vinyl"), function (el) {
    return {
      el: el,
      platter: el.querySelector(".platter"),
      idle: parseFloat(el.getAttribute("data-idle")) || 0,
      angle: Math.random() * 360,
      velocity: 0,
      dragging: false,
      pointerId: null,
      lastPointerAngle: 0,
      lastMoveTime: 0
    };
  });
  discs.forEach(function (d) { d.velocity = reduced.matches ? 0 : d.idle; });

  function pointerAngle(d, event) {
    var rect = d.el.getBoundingClientRect();
    return Math.atan2(
      event.clientY - (rect.top + rect.height / 2),
      event.clientX - (rect.left + rect.width / 2)
    ) * 180 / Math.PI;
  }
  function angleDelta(from, to) {
    var delta = (to - from) % 360;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    return delta;
  }

  discs.forEach(function (d) {
    d.el.addEventListener("pointerdown", function (event) {
      if (d.dragging) return;
      d.dragging = true;
      d.pointerId = event.pointerId;
      d.lastPointerAngle = pointerAngle(d, event);
      d.lastMoveTime = performance.now();
      d.velocity = 0;
      d.el.classList.add("dragging");
      try { d.el.setPointerCapture(event.pointerId); } catch (e) {}
      event.preventDefault();
    });
    d.el.addEventListener("pointermove", function (event) {
      if (!d.dragging || event.pointerId !== d.pointerId) return;
      var now = performance.now();
      var current = pointerAngle(d, event);
      var delta = angleDelta(d.lastPointerAngle, current);
      var dt = (now - d.lastMoveTime) / 1000;
      d.angle += delta;
      if (dt > 0.001) {
        var instant = delta / dt;
        d.velocity = d.velocity * 0.65 + instant * 0.35;
      }
      d.lastPointerAngle = current;
      d.lastMoveTime = now;
      event.preventDefault();
    });
    function release(event) {
      if (!d.dragging || event.pointerId !== d.pointerId) return;
      d.dragging = false;
      d.pointerId = null;
      d.el.classList.remove("dragging");
      // A pause before letting go means no fling — settle back to idle.
      if (performance.now() - d.lastMoveTime > 120) {
        d.velocity = reduced.matches ? 0 : d.idle;
      }
      d.velocity = Math.max(-1440, Math.min(1440, d.velocity));
    }
    d.el.addEventListener("pointerup", release);
    d.el.addEventListener("pointercancel", release);
    d.el.addEventListener("keydown", function (event) {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft" || event.key === "Enter" || event.key === " ") {
        d.velocity += event.key === "ArrowLeft" ? -360 : 360;
        d.velocity = Math.max(-1440, Math.min(1440, d.velocity));
        event.preventDefault();
      }
    });
  });

  var lastFrame = performance.now();
  function frame(now) {
    var dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    discs.forEach(function (d) {
      if (!d.dragging) {
        // Friction: velocity eases exponentially back to this disc's idle
        // speed (or to a stop when reduced motion is preferred).
        var target = reduced.matches ? 0 : d.idle;
        var tau = reduced.matches ? 0.45 : 1.4;
        d.velocity += (target - d.velocity) * (1 - Math.exp(-dt / tau));
        d.angle += d.velocity * dt;
      }
      d.angle %= 360;
      d.platter.style.transform = "rotate(" + d.angle.toFixed(2) + "deg)";
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
