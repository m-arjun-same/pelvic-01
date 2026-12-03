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
      var skewTo = gsap.quickTo(".marquee .track", "skewX", { duration:.45, ease:"power3" });
      lenis.on("scroll", function(e){ skewTo(gsap.utils.clamp(-5, 5, (e.velocity || 0) * -0.35)); });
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

// ===== motion layer v2: split titles, clip reveals, page wipe, velocity skew =====
(function(){
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // page transition overlay
  var pt = document.createElement("div"); pt.className = "pt"; document.body.appendChild(pt);
  window.addEventListener("pageshow", function(){ pt.style.display = "none"; pt.style.transform = "scaleY(0)"; });
  if (window.gsap && !reduce) {
    gsap.set(pt, { scaleY:1, transformOrigin:"top" });
    gsap.to(pt, { scaleY:0, duration:.8, ease:"power4.inOut", delay:.1, onComplete:function(){ pt.style.display="none"; } });
    document.querySelectorAll("a[href]").forEach(function(a){
      var href = a.getAttribute("href");
      if (!href || href.indexOf("#") === 0 || a.target === "_blank" || /^(https?:)?\/\//.test(href) || /^(tel:|mailto:)/.test(href)) return;
      a.addEventListener("click", function(e){
        e.preventDefault();
        pt.style.display = "block";
        gsap.fromTo(pt, { scaleY:0, transformOrigin:"bottom" }, { scaleY:1, duration:.55, ease:"power4.inOut",
          onComplete:function(){ window.location.href = href; } });
      });
    });
  }
  if (!window.gsap || typeof ScrollTrigger === "undefined" || reduce) return;
  // split section titles into masked words that rise on enter
  document.querySelectorAll(".sec-title h2, .cta-block h2").forEach(function(h){
    var words = h.textContent.trim().split(/\s+/);
    h.innerHTML = words.map(function(w){ return '<span class="wm"><span class="wi">' + w + '</span></span>'; }).join(" ");
    gsap.fromTo(h.querySelectorAll(".wi"), { yPercent:115 }, { yPercent:0, duration:1.05, ease:"power4.out", stagger:.05,
      scrollTrigger:{ trigger:h, start:"top 86%" } });
  });
  // image clip reveals: curtain lifts, picture settles
  document.querySelectorAll(".about-img, .testi figure, .gal-big, .act figure, .herofig, .split figure, .rimg").forEach(function(f){
    gsap.fromTo(f, { clipPath:"inset(100% 0 0 0)" }, { clipPath:"inset(0% 0 0 0)", duration:1.25, ease:"power4.inOut",
      scrollTrigger:{ trigger:f, start:"top 88%" } });
    var im = f.querySelector("img");
    if (im) gsap.fromTo(im, { scale:1.28 }, { scale:1, duration:1.6, ease:"power3.out",
      scrollTrigger:{ trigger:f, start:"top 88%" } });
  });
  // service row images drift as rows pass
  document.querySelectorAll(".rimg img").forEach(function(im){
    gsap.fromTo(im, { yPercent:-10 }, { yPercent:10, ease:"none",
      scrollTrigger:{ trigger: im.closest(".row"), start:"top bottom", end:"bottom top", scrub:true } });
  });
})();

/* Stagger testimonials */
(function(){var root=document.querySelector('[data-stag]');if(!root)return;var cards=[].slice.call(root.querySelectorAll('[data-stag-card]'));var N=cards.length,a=Math.floor(N/2);function render(){var w=cards[0].offsetWidth,step=w*0.54;cards.forEach(function(c,i){var d=((i-a)%N+N)%N;if(d>N/2)d-=N;var ad=Math.abs(d);c.style.transform='translateX('+(d*step)+'px) translateY('+(ad*16)+'px) rotate('+(d*5)+'deg)';c.style.zIndex=String(60-ad);c.style.opacity=ad>3?'0':'1';c.style.pointerEvents=ad>2?'none':'auto';c.style.transitionDelay=(ad*35)+'ms';c.classList.toggle('is-active',d===0);});}
root.querySelector('[data-stag-prev]').addEventListener('click',function(){a=(a-1+N)%N;render();});
root.querySelector('[data-stag-next]').addEventListener('click',function(){a=(a+1)%N;render();});
cards.forEach(function(c,i){c.addEventListener('click',function(){if(i!==a){a=i;render();}});});
window.addEventListener('resize',render);render();})();
