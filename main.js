// Stay Well — motion system in own code: Lenis smooth scroll on GSAP ticker,
// ScrollTrigger reveals + parallax (mirrors the reference engine's behaviour:
// Lenis 1.x + Motion-style scroll-linked reveals).
(function(){
  var hasGsap = typeof gsap !== "undefined";
  if (hasGsap && typeof ScrollTrigger !== "undefined") gsap.registerPlugin(ScrollTrigger);
  // Lenis
  var lenis = null;
  if (typeof Lenis !== "undefined") {
    lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    if (hasGsap) {
      lenis.on("scroll", function(){ if (typeof ScrollTrigger !== "undefined") ScrollTrigger.update(); });
      gsap.ticker.add(function(t){ lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    } else {
      (function raf(t){ lenis.raf(t); requestAnimationFrame(raf); })(0);
    }
  }
  // header state
  var header = document.querySelector("header");
  function onScroll(){ if (header) header.classList.toggle("scrolled", window.scrollY > 40); }
  window.addEventListener("scroll", onScroll, { passive:true }); onScroll();
  // mobile menu
  var mm = document.querySelector(".mobilemenu");
  var openB = document.querySelector(".burger"), closeB = document.querySelector(".mobilemenu .close");
  if (openB && mm) openB.addEventListener("click", function(){ mm.classList.add("open"); });
  if (closeB && mm) closeB.addEventListener("click", function(){ mm.classList.remove("open"); });
  if (mm) mm.querySelectorAll("a").forEach(function(a){ a.addEventListener("click", function(){ mm.classList.remove("open"); }); });
  // reveals + parallax
  if (hasGsap && typeof ScrollTrigger !== "undefined") {
    gsap.utils.toArray("[data-reveal]").forEach(function(el){
      gsap.to(el, { opacity:1, y:0, duration:1.1, ease:"power3.out",
        delay: parseFloat(el.getAttribute("data-reveal") || 0),
        scrollTrigger:{ trigger: el, start: "top 88%" } });
    });
    gsap.utils.toArray("[data-parallax]").forEach(function(img){
      gsap.fromTo(img, { yPercent:-8 }, { yPercent:8, ease:"none",
        scrollTrigger:{ trigger: img.closest("figure, .panel, .herofig") || img, start:"top bottom", end:"bottom top", scrub:true } });
    });
    // hero intro
    var heroTl = gsap.timeline({ defaults:{ ease:"power3.out" } });
    heroTl.from(".banner h1, .pagehero h1", { yPercent:60, opacity:0, duration:1.2 })
          .from(".banner .cta-row, .pagehero p", { y:24, opacity:0, duration:.9 }, "-=.7")
          .from(".scatter, .herofig", { y:60, opacity:0, duration:1, stagger:.12 }, "-=.6");
  } else {
    document.querySelectorAll("[data-reveal]").forEach(function(el){ el.style.opacity=1; el.style.transform="none"; });
  }
  // WhatsApp enquiry form (general enquiry only — no health information)
  var form = document.querySelector("form[data-wa]");
  if (form) form.addEventListener("submit", function(e){
    e.preventDefault();
    var n = form.querySelector("[name=name]").value.trim();
    var p = form.querySelector("[name=phone]").value.trim();
    var m = form.querySelector("[name=msg]").value.trim();
    var text = "Hello Stay Well, I would like to book a visit.\nName: " + n + (p ? "\nPhone: " + p : "") + (m ? "\nMessage: " + m : "");
    window.open("https://wa.me/16478915272?text=" + encodeURIComponent(text), "_blank");
  });
})();

// suites: sticky tall image swaps to the care area in view (reference behaviour)
(function(){
  var tall = document.querySelector(".suites .tall img");
  var items = document.querySelectorAll(".suite-item[data-big]");
  if (items.length) items[0].classList.add("active");
  if (!tall || !items.length || !("IntersectionObserver" in window)) return;
  var io = new IntersectionObserver(function(es){
    es.forEach(function(e){
      if (e.isIntersecting) {
        items.forEach(function(it){ it.classList.remove("active"); });
        e.target.classList.add("active");
        var src = e.target.getAttribute("data-big");
        if (src && tall.getAttribute("src") !== src) {
          gsap.to(tall, { opacity:0, duration:.25, onComplete:function(){ tall.src = src; gsap.to(tall, { opacity:1, duration:.4 }); } });
        }
      }
    });
  }, { rootMargin: "-40% 0px -40% 0px" });
  items.forEach(function(it){ io.observe(it); });
})();
// pinned word band: lines scrub in over the tall section
if (window.gsap && window.ScrollTrigger) {
  var stage = document.querySelector(".pinband");
  if (stage) {
    var tl = gsap.timeline({ scrollTrigger:{ trigger: stage, start:"top bottom", end:"bottom bottom", scrub:.6 } });
    tl.from(".pin-l1", { y:90, opacity:0, duration:1 })
      .from(".pinband .dash", { scaleX:0, duration:.5 }, "-=.3")
      .from(".pin-l2", { y:90, opacity:0, duration:1 }, "-=.2");
  }
  // gallery strip drifts with scroll (reference marquee is scroll-driven)
  var track = document.querySelector(".marquee .track");
  if (track) gsap.to(track, { xPercent:-18, ease:"none", scrollTrigger:{ trigger: track.closest(".marquee"), start:"top bottom", end:"bottom top", scrub:true } });
  // cta corner photos ease out from centre as the block arrives
  var corners = document.querySelectorAll(".cta-block .corner");
  if (corners.length) gsap.from(corners, { scale:.55, opacity:0, duration:1.1, ease:"power3.out", stagger:.1,
    scrollTrigger:{ trigger: ".cta-block", start:"top 75%" } });
}
