const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* =========================================================
   1. BLENDY-INSPIRED HERO SLIDER (1440 x 900 + 970ms WIPE)
   ========================================================= */
const SLIDE_PILLS = [
  "Keeps body heat balanced — helps address dandruff, lice & hairfall • 32+ Natural Ingredients",
  "Natural foaming ingredients — zero residue, no sticky particles • 24+ Secret Ingredients",
  "100% Natural • Paraben & Sulphate Free • Pair with Hee Sun Hair Oil"
];

const COVER_KEYS = [
  [0, 0], [0.031, 0.006], [0.134, 0.012], [0.206, 0.023], [0.278, 0.047],
  [0.34, 0.07], [0.412, 0.105], [0.485, 0.158], [0.546, 0.246], [0.583, 0.55],
  [0.62, 0.825], [0.69, 0.9], [0.79, 0.94], [0.85, 0.956], [0.93, 0.975], [1, 1]
];

const PARALLAX_FACTORS = {
  word: 0.40,
  shadow: 0.30,
  bottle: 0.15,
  fruit: 0.55,
  corner: 0.75
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeOutQuad(t) {
  return t * (2 - t);
}

function smoothstep(t) {
  return 3 * t * t - 2 * t * t * t;
}

function coverAt(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  for (let i = 0; i < COVER_KEYS.length - 1; i++) {
    const [t0, v0] = COVER_KEYS[i];
    const [t1, v1] = COVER_KEYS[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / (t1 - t0 || 1);
      return v0 + (v1 - v0) * smoothstep(k);
    }
  }
  return 1;
}

function initHeroSlider() {
  const heroStage = document.getElementById("home");
  const slides = Array.from(document.querySelectorAll(".slide"));
  const tabs = Array.from(document.querySelectorAll(".hero-tab"));
  const tabLine = document.getElementById("heroTabLine");
  const pillEl = document.getElementById("heroHighlightPill");
  const prevBtn = document.getElementById("heroPrevBtn");
  const nextBtn = document.getElementById("heroNextBtn");
  const uiRises = Array.from(document.querySelectorAll(".ui-rise"));

  if (!heroStage || slides.length === 0) return;

  let currentIndex = 0;
  let isBusy = false;
  let lastInteraction = 0;
  let unitPx = 1;

  // Assign randomized idle bob timings to botanical pieces
  document.querySelectorAll(".botanical-piece").forEach((el) => {
    const dur = (3.2 + Math.random() * 1.8).toFixed(2);
    const delay = (-Math.random() * 4).toFixed(2);
    el.style.setProperty("--bob-dur", `${dur}s`);
    el.style.setProperty("--bob-delay", `${delay}s`);
  });

  // Canvas measureText for exact backdrop word sizing & cap-line centering
  const measureCanvas = document.createElement("canvas");
  const ctx = measureCanvas.getContext("2d");

  function layoutHeroWords() {
    if (!ctx) return;
    document.querySelectorAll(".hero-word").forEach((wordEl) => {
      const text = wordEl.dataset.word || wordEl.textContent.trim();
      ctx.font = '700 100px "Poppins", sans-serif';
      const w100 = ctx.measureText(text).width;
      const defaultSize = 445;
      const inkAt445 = (w100 / 100) * defaultSize;
      let F = defaultSize;
      let spacing = "0.005em";

      if (inkAt445 > 1330) {
        spacing = "-0.035em";
        F = Math.min(defaultSize, (1400 / (w100 * 0.93)) * 100);
      }

      const baseline = 403.5 + (0.698 * F) / 2;
      const topDesign = baseline - 0.85 * F;

      wordEl.style.fontSize = `calc(var(--u) * ${F.toFixed(1)}px)`;
      wordEl.style.letterSpacing = spacing;
      wordEl.style.top = `calc(var(--u) * ${topDesign.toFixed(1)}px)`;
    });
  }

  function updateScale() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 820 || (vh > vw && vw <= 900);
    if (isMobile) {
      unitPx = Math.min(vw / 640, Math.max(260, vh - 190) / 620);
      document.documentElement.style.setProperty("--fy", "8px");
      document.documentElement.style.setProperty("--n", "1");
    } else {
      unitPx = Math.min(vw / 1440, vh / 900);
      document.documentElement.style.setProperty("--fy", "0px");
      document.documentElement.style.setProperty("--n", String(clamp(unitPx, 0.5, 1.3)));
    }
    document.documentElement.style.setProperty("--u", String(unitPx));
    updateTabLine();
  }

  function updateTabLine(index = currentIndex) {
    const activeTab = tabs[index];
    if (!activeTab || !tabLine) return;
    tabLine.style.width = `${activeTab.offsetWidth}px`;
    tabLine.style.transform = `translateX(${activeTab.offsetLeft}px)`;
  }

  function setSlideLayersOffset(slide, pxFactor, dir) {
    const frameW = unitPx * 1440;
    slide.querySelectorAll(".layer").forEach((layer) => {
      const name = layer.dataset.layer;
      const factor = PARALLAX_FACTORS[name] ?? 0.3;
      const x = dir * pxFactor * factor * frameW;
      layer.style.transform = x === 0 ? "" : `translate3d(${x.toFixed(2)}px, 0, 0)`;
    });
  }

  function clearSlideTransforms(slide) {
    slide.style.clipPath = "";
    slide.querySelectorAll(".layer").forEach((layer) => {
      layer.style.transform = "";
    });
  }

  function syncTabs(index) {
    tabs.forEach((tab, idx) => {
      const active = idx === index;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      if (active) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
    });
    updateTabLine(index);
    if (pillEl) {
      pillEl.textContent = SLIDE_PILLS[index] || "";
    }
  }

  function goToSlide(targetIdx, dirHint) {
    const nextIdx = (targetIdx + slides.length) % slides.length;
    if (nextIdx === currentIndex || isBusy) return;

    const dir = dirHint ?? (nextIdx > currentIndex ? 1 : -1);
    const slideA = slides[currentIndex];
    const slideB = slides[nextIdx];

    syncTabs(nextIdx);

    if (REDUCED_MOTION) {
      slideA.classList.remove("is-active");
      slideA.setAttribute("aria-hidden", "true");
      slideB.classList.add("is-active");
      slideB.setAttribute("aria-hidden", "false");
      clearSlideTransforms(slideA);
      clearSlideTransforms(slideB);
      currentIndex = nextIdx;
      return;
    }

    isBusy = true;
    slideB.classList.add("is-under");
    slideB.setAttribute("aria-hidden", "false");
    setSlideLayersOffset(slideB, 1, dir);

    const frameW = unitPx * 1440;
    const duration = 970;
    const start = performance.now();

    function step(now) {
      const t = clamp((now - start) / duration, 0, 1);
      const c = coverAt(t);

      // Clip slide A from right->left (forward) or left->right (backward)
      const pct = (c * 100).toFixed(3);
      slideA.style.clipPath = dir > 0 ? `inset(0 ${pct}% 0 0)` : `inset(0 0 0 ${pct}%)`;

      // Drift all 5 layers of A
      const driftX = -dir * c * 0.14 * frameW;
      slideA.querySelectorAll(".layer").forEach((layer) => {
        layer.style.transform = `translate3d(${driftX.toFixed(2)}px, 0, 0)`;
      });

      // Parallax B layers in
      const k = easeOutQuad(clamp((t - 0.5) / 0.42, 0, 1));
      setSlideLayersOffset(slideB, 1 - k, dir);

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        slideA.classList.remove("is-active");
        slideA.setAttribute("aria-hidden", "true");
        clearSlideTransforms(slideA);

        slideB.classList.remove("is-under");
        slideB.classList.add("is-active");
        clearSlideTransforms(slideB);

        currentIndex = nextIdx;
        isBusy = false;
      }
    }

    requestAnimationFrame(step);
  }

  function markUserAction() {
    lastInteraction = performance.now();
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      markUserAction();
      const idx = Number(tab.dataset.index);
      const dir = idx > currentIndex ? 1 : -1;
      goToSlide(idx, dir);
    });
  });

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      markUserAction();
      goToSlide(currentIndex - 1, -1);
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      markUserAction();
      goToSlide(currentIndex + 1, 1);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.target && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    if (e.key === "ArrowRight") {
      markUserAction();
      goToSlide(currentIndex + 1, 1);
    } else if (e.key === "ArrowLeft") {
      markUserAction();
      goToSlide(currentIndex - 1, -1);
    }
  });

  // Touch swipe on hero
  let touchStartX = 0;
  let touchStartY = 0;
  heroStage.addEventListener("touchstart", (e) => {
    if (!e.touches[0]) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  heroStage.addEventListener("touchend", (e) => {
    if (!e.changedTouches[0]) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      markUserAction();
      goToSlide(currentIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  // Autoplay every 2600ms if tab visible and no user interaction in last 6000ms
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    if (performance.now() - lastInteraction < 6000) return;
    if (!isBusy) goToSlide(currentIndex + 1, 1);
  }, 2600);

  // Opening sequence
  function runOpeningSequence() {
    layoutHeroWords();
    updateScale();
    syncTabs(0);

    if (REDUCED_MOTION) {
      uiRises.forEach((el) => el.classList.remove("is-hidden"));
      return;
    }

    const slide0 = slides[0];
    setSlideLayersOffset(slide0, 1, 1);
    requestAnimationFrame(() => {
      slide0.querySelectorAll(".layer").forEach((layer) => {
        layer.style.transition = "transform 900ms cubic-bezier(0.22, 0.8, 0.3, 1)";
        layer.style.transform = "translate3d(0, 0, 0)";
      });
      setTimeout(() => {
        slide0.querySelectorAll(".layer").forEach((layer) => {
          layer.style.transition = "";
          layer.style.transform = "";
        });
      }, 950);
    });

    const delays = [250, 330, 410, 490, 570, 650];
    uiRises.forEach((el, idx) => {
      el.classList.add("is-hidden");
      setTimeout(() => {
        el.classList.remove("is-hidden");
      }, delays[idx] ?? 400);
    });

    // 3000ms failsafe
    setTimeout(() => {
      uiRises.forEach((el) => el.classList.remove("is-hidden"));
    }, 3000);
  }

  window.addEventListener("resize", () => {
    updateScale();
    layoutHeroWords();
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(runOpeningSequence);
  } else {
    runOpeningSequence();
  }
}

/* =========================================================
   2. THREE.JS 3D BOTANICAL WORLD
   ========================================================= */
async function initBotanicalWorld() {
  const canvas = document.getElementById("botanicalCanvas");
  const fallback = document.getElementById("worldFallback");
  const section = document.getElementById("botanical-world");
  if (!canvas || !section) return;

  if (REDUCED_MOTION || window.innerWidth < 640) {
    if (fallback) fallback.classList.add("is-visible");
    return;
  }

  try {
    const THREE = await import("three");
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(section.clientWidth, section.clientHeight, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, section.clientWidth / section.clientHeight, 0.1, 100);
    camera.position.z = 10;

    const ambient = new THREE.AmbientLight(0xfaf6ed, 1.4);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffe7b3, 1.2);
    dirLight.position.set(4, 6, 8);
    scene.add(dirLight);

    const loader = new THREE.TextureLoader();
    const textureFiles = [
      "assets/ing-hibiscus.png",
      "assets/ing-amla.png",
      "assets/ing-shikakai.png",
      "assets/ing-neem.png",
      "assets/ing-rose.png",
      "assets/ing-vetiver.png",
      "assets/ing-aloevera.png",
      "assets/ing-karisalankanni.png",
      "assets/ing-coconut.png",
      "assets/ing-soapnut.png"
    ];

    const group = new THREE.Group();
    scene.add(group);

    const meshes = [];
    textureFiles.forEach((url, idx) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.6,
        side: THREE.DoubleSide
      });
      const size = 1.6 + (idx % 3) * 0.45;
      const geo = new THREE.PlaneGeometry(size, size * 0.72);
      const mesh = new THREE.Mesh(geo, mat);

      const angle = (idx / textureFiles.length) * Math.PI * 2;
      const radius = 3.2 + (idx % 2) * 1.9;
      mesh.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle) * (radius * 0.55),
        (idx % 3) * -1.8
      );
      mesh.rotation.set((idx % 2 - 0.5) * 0.3, (idx % 3 - 1) * 0.35, 0);
      mesh.userData = {
        baseY: mesh.position.y,
        speed: 0.45 + (idx % 4) * 0.15,
        phase: idx * 0.9
      };
      group.add(mesh);
      meshes.push(mesh);
    });

    // Subtle golden botanical dust particles
    const pCount = 55;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 14;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 8;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ color: 0xe9d9bc, size: 0.07, transparent: true, opacity: 0.65 });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    let targetX = 0;
    let targetY = 0;
    section.addEventListener("pointermove", (e) => {
      const rect = section.getBoundingClientRect();
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 1.4;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * -0.9;
    });

    const ro = new ResizeObserver(() => {
      const w = section.clientWidth;
      const h = section.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(section);

    let visible = false;
    const io = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    }, { threshold: 0.05 });
    io.observe(section);

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      if (!visible) return;

      const t = clock.getElapsedTime();
      camera.position.x += (targetX - camera.position.x) * 0.04;
      camera.position.y += (targetY - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);

      meshes.forEach((m) => {
        m.position.y = m.userData.baseY + Math.sin(t * m.userData.speed + m.userData.phase) * 0.28;
        m.rotation.y += 0.003;
      });
      particles.rotation.y = t * 0.03;

      renderer.render(scene, camera);
    }
    animate();
  } catch {
    if (fallback) fallback.classList.add("is-visible");
  }
}

/* =========================================================
   3. INTERACTIVE INGREDIENT DISCOVERY & MODALS
   ========================================================= */
const TURNTABLE_ANGLES = [0, 20, 30, 45, 80, 90, 180];

const INGREDIENTS_DATA = [
  {
    name: "Sembaruthi (Hibiscus)",
    botanical: "Hibiscus rosa-sinensis",
    img: "assets/ing-hibiscus.png",
    turntableKey: "hibiscus",
    categories: ["oil", "shikakai", "shared"],
    products: ["Herbal Hair Oil", "Shikakai Powder", "Shikakai Shampoo"],
    desc: "Revered in traditional Indian hair-care rituals for softening strands and lending natural lustre."
  },
  {
    name: "Amla (Indian Gooseberry)",
    botanical: "Phyllanthus emblica",
    img: "assets/ing-amla.png",
    turntableKey: "amla",
    categories: ["oil", "shikakai", "shared"],
    products: ["Herbal Hair Oil", "Shikakai Powder", "Shikakai Shampoo"],
    desc: "A classic Ayurvedic fruit valued for centuries in scalp nourishment and root conditioning."
  },
  {
    name: "Shikakai Pods",
    botanical: "Senegalia rugata",
    img: "assets/ing-shikakai.png",
    turntableKey: "shikakai",
    categories: ["shikakai"],
    products: ["Shikakai Powder", "Shikakai Shampoo"],
    desc: "Known traditionally as 'fruit for the hair', producing a gentle, natural botanical foam."
  },
  {
    name: "Neem Leaves",
    botanical: "Azadirachta indica",
    img: "assets/ing-neem.png",
    turntableKey: "neem",
    categories: ["oil", "shikakai", "shared"],
    products: ["Herbal Hair Oil", "Shikakai Powder", "Shikakai Shampoo"],
    desc: "Used in traditional herbal blends to keep the scalp feeling clean, cool, and balanced."
  },
  {
    name: "Small Onion (Shallot)",
    botanical: "Allium cepa var. aggregatum",
    img: "assets/ing-onion.png",
    turntableKey: "onion",
    categories: ["oil"],
    products: ["Herbal Hair Oil"],
    desc: "A staple in traditional oil infusions, valued for invigorating the scalp during oil massage."
  },
  {
    name: "Aloe Vera (Kattralai)",
    botanical: "Aloe barbadensis",
    img: "assets/ing-aloevera.png",
    turntableKey: "aloevera",
    categories: ["oil"],
    products: ["Herbal Hair Oil"],
    desc: "Cooling botanical gel traditionally blended to soothe the scalp and hydrate dry hair."
  },
  {
    name: "Paneer Rose",
    botanical: "Rosa damascena",
    img: "assets/ing-rose.png",
    turntableKey: "rose",
    categories: ["oil", "shikakai", "shared"],
    products: ["Herbal Hair Oil", "Shikakai Powder", "Shikakai Shampoo"],
    desc: "Fragrant petals prized in Indian rituals for their soothing aroma and gentle conditioning."
  },
  {
    name: "Karisalankanni",
    botanical: "Eclipta prostrata",
    img: "assets/ing-karisalankanni.png",
    turntableKey: "karisalankanni",
    categories: ["oil"],
    products: ["Herbal Hair Oil"],
    desc: "Also known as Bhringraj, widely celebrated in traditional Indian hair oils."
  },
  {
    name: "Vetiver (Vettiveru)",
    botanical: "Chrysopogon zizanioides",
    img: "assets/ing-vetiver.png",
    turntableKey: "vetiver",
    categories: ["shikakai"],
    products: ["Shikakai Powder", "Shikakai Shampoo"],
    desc: "Aromatic cooling roots that leave hair feeling fresh and naturally fragrant after rinsing."
  },
  {
    name: "Maruthani (Henna Leaves)",
    botanical: "Lawsonia inermis",
    img: "assets/ing-maruthani.png",
    turntableKey: "maruthani",
    categories: ["oil", "shikakai", "shared"],
    products: ["Herbal Hair Oil", "Shikakai Powder", "Shikakai Shampoo"],
    desc: "Traditional cooling leaf included in both herbal oils and shikakai cleansing blends."
  },
  {
    name: "Coconut Oil (Check Oil)",
    botanical: "Cocos nucifera",
    img: "assets/ing-coconut.png",
    categories: ["oil"],
    products: ["Herbal Hair Oil"],
    desc: "Traditional cold-pressed coconut base that carries herbal infusions deep into the scalp."
  },
  {
    name: "Tulsi (Holy Basil)",
    botanical: "Ocimum tenuiflorum",
    img: "assets/ing-tulsi.png",
    categories: ["oil"],
    products: ["Herbal Hair Oil"],
    desc: "Sacred aromatic herb valued in Indian hair-care traditions for scalp freshness."
  },
  {
    name: "Soapnuts (Poondhi Kottai)",
    botanical: "Sapindus mukorossi",
    img: "assets/ing-soapnut.png",
    categories: ["shikakai"],
    products: ["Shikakai Powder", "Shikakai Shampoo"],
    desc: "Natural saponin-rich fruit shells that create a gentle, soap-free botanical lather."
  },
  {
    name: "Avaram Poov",
    botanical: "Senna auriculata",
    img: "assets/ing-avaram.png",
    categories: ["shikakai"],
    products: ["Shikakai Powder", "Shikakai Shampoo"],
    desc: "Golden traditional blossom included in herbal wash powders for softness and sheen."
  },
  {
    name: "Karunjeeragam (Black Cumin)",
    botanical: "Nigella sativa",
    img: "assets/ing-karunjeeragam.png",
    categories: ["oil"],
    products: ["Herbal Hair Oil"],
    desc: "Prized black seeds infused into HEE SUN Herbal Hair Oil alongside 22 secret ingredients."
  },
  {
    name: "Natural Shikakai Foam",
    botanical: "Botanical Lather Blend",
    img: "assets/ing-foam.png",
    categories: ["shikakai"],
    products: ["Shikakai Powder", "Shikakai Shampoo"],
    desc: "Fine, natural botanical lather that rinses away cleanly with zero residue or sticky particles."
  }
];

const PRODUCT_DETAILS = {
  oil: {
    title: "HEE SUN Herbal Hair Oil (100 ml)",
    img: "assets/hair-oil.png",
    desc: "Keeps body heat balanced and nourishes the scalp with Coconut Check Oil, Karisalankanni, Amla, Neelavari, Maruthani, Marigold, Small Onion, Paneer Rose, Sembaruthi (Hibiscus), Aloe Vera, Karunjeeragam, Neem, Tulsi, and 22 additional secret ingredients.",
    usage: "Massage gently onto the scalp and hair roots. Let rest before washing with HEE SUN Shikakai Powder or Shikakai Shampoo."
  },
  powder: {
    title: "HEE SUN Herbal Shikakai Powder (200 g)",
    img: "assets/shikakai-powder.png",
    desc: "A 100% natural, traditional hair wash with natural foaming ingredients — zero residue and no sticky particles. Crafted with Shikakai, Amla, Kapoga Srisi, Neem, Arappu, Pachai Payaru, Rice, Vetiver, Poondhi Kottai, Poolankilangu, Maruthani, Magilam flower, Avaram flower, Paneer rose, and 24+ secret ingredients.",
    usage: "Mix with warm water into a smooth paste, apply to wet hair, lather naturally, and rinse clean. Ideal after HEE SUN Hair Oil."
  },
  shampoo: {
    title: "HEE SUN Herbal Shikakai Shampoo (250 ml)",
    img: "assets/shampoo.png",
    desc: "Paraben & Sulphate Free liquid herbal cleanser formulated to cleanse, nourish, and strengthen using Shikakai, Amla, Neem, Hibiscus, Soapnut, Green Gram, Vetiver, and 24+ secret ingredients.",
    usage: "Apply to wet hair, massage gently into the scalp, and rinse thoroughly. For best results, pair with HEE SUN Herbal Hair Oil."
  }
};

function initIngredientsAndModals() {
  const grid = document.getElementById("ingredientsGrid");
  const filterBtns = Array.from(document.querySelectorAll(".filter-btn"));
  const dialog = document.getElementById("detailDialog");
  const dialogBody = document.getElementById("dialogBody");
  const dialogClose = document.getElementById("dialogCloseBtn");

  if (!grid || !dialog || !dialogBody) return;

  function openDialog(html) {
    dialogBody.innerHTML = html;
    dialog.showModal();
  }

  dialogClose?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  function renderIngredients(filter = "all") {
    const items = INGREDIENTS_DATA.filter((item) =>
      filter === "all" ? true : item.categories.includes(filter)
    );

    grid.innerHTML = items.map((item) => `
      <article class="ingredient-card" tabindex="0" role="button" aria-label="View details for ${item.name}">
        <div class="ingredient-img-wrap">
          <img src="${item.img}" alt="${item.name}" loading="lazy" />
        </div>
        <h3>${item.name}</h3>
        <p class="ingredient-botanical-sub">${item.botanical}</p>
        <div class="ingredient-tags">
          ${item.products.map((p) => `<span class="ingredient-tag">${p}</span>`).join("")}
        </div>
      </article>
    `).join("");

    grid.querySelectorAll(".ingredient-card").forEach((card, idx) => {
      const item = items[idx];
      const cardImg = card.querySelector(".ingredient-img-wrap img");

      const showDetail = () => {
        const targetMode = item.categories.includes("oil") ? "oil" : "shampoo";
        openDialog(`
          <div class="dialog-hero">
            <img src="${item.img}" alt="${item.name}" />
            <div>
              <h2 id="dialogTitle">${item.name}</h2>
              <p class="ingredient-botanical-sub">${item.botanical}</p>
            </div>
          </div>
          <p>${item.desc}</p>
          <p><strong>Featured in:</strong> ${item.products.join(", ")}</p>
          <div style="margin-top:18px;">
            <a href="builder.html?mode=${targetMode}" class="btn-primary">Watch Continuous Pour in Formula Builder →</a>
          </div>
        `);
      };

      card.addEventListener("click", showDetail);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          showDetail();
        }
      });

      if (!REDUCED_MOTION) {
        card.addEventListener("pointermove", (e) => {
          const r = card.getBoundingClientRect();
          const px = clamp((e.clientX - r.left) / r.width, 0, 1);
          const rx = ((e.clientY - r.top) / r.height - 0.5) * -10;
          const ry = (px - 0.5) * 12;
          card.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
        });
        card.addEventListener("pointerleave", () => {
          card.style.transform = "";
        });
      }
    });
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
      renderIngredients(btn.dataset.filter);
    });
  });

  document.querySelectorAll(".js-explore-product").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = PRODUCT_DETAILS[btn.dataset.product];
      if (!p) return;
      openDialog(`
        <div class="dialog-hero">
          <img src="${p.img}" alt="${p.title}" />
          <div>
            <h2 id="dialogTitle">${p.title}</h2>
          </div>
        </div>
        <p>${p.desc}</p>
        <p><strong>How to Use:</strong> ${p.usage}</p>
      `);
    });
  });

  document.querySelectorAll(".js-view-ingredients").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetFilter = btn.dataset.filter || "all";
      const matchBtn = filterBtns.find((b) => b.dataset.filter === targetFilter);
      matchBtn?.click();
      document.getElementById("ingredients")?.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth" });
    });
  });

  renderIngredients("all");
}

/* =========================================================
   4. NAVIGATION, SCROLL REVEAL & HONEST ENQUIRY FORM
   ========================================================= */
function initSiteChrome() {
  const header = document.getElementById("siteHeader");
  const mobileBtn = document.getElementById("mobileMenuBtn");
  const mobileDrawer = document.getElementById("mobileNavDrawer");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));

  window.addEventListener("scroll", () => {
    header?.classList.toggle("is-scrolled", window.scrollY > 40);
  }, { passive: true });

  mobileBtn?.addEventListener("click", () => {
    const open = mobileDrawer.classList.toggle("is-open");
    mobileBtn.setAttribute("aria-expanded", String(open));
    mobileDrawer.setAttribute("aria-hidden", String(!open));
  });

  mobileDrawer?.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", () => {
      mobileDrawer.classList.remove("is-open");
      mobileBtn?.setAttribute("aria-expanded", "false");
      mobileDrawer.setAttribute("aria-hidden", "true");
    });
  });

  // Active section highlight
  const sections = ["home", "products", "ingredients", "story", "ritual", "contact"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id;
      navLinks.forEach((l) => l.classList.toggle("is-active", l.dataset.nav === id));
    });
  }, { rootMargin: "-35% 0px -50% 0px" });

  sections.forEach((s) => sectionObserver.observe(s));

  // Scroll reveal
  const reveals = document.querySelectorAll(".reveal-up");
  if (!REDUCED_MOTION) {
    const revObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach((el) => revObserver.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  // Pre-fill enquiry message when clicking "Contact for Enquiry"
  const enqMsg = document.getElementById("enqMessage");
  document.querySelectorAll(".js-enquire-product").forEach((link) => {
    link.addEventListener("click", () => {
      if (enqMsg && link.dataset.productName) {
        enqMsg.value = `Hello HEE SUN team, I would like to enquire about ${link.dataset.productName}.`;
      }
    });
  });

  // Enquiry Form Validation (honest client-side handoff — no fake backend success)
  const form = document.getElementById("enquiryForm");
  const statusEl = document.getElementById("formStatus");

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("enqName");
    const phone = document.getElementById("enqPhone");
    const email = document.getElementById("enqEmail");
    const msg = document.getElementById("enqMessage");

    const errs = {
      errName: name.value.trim().length < 2 ? "Please enter your full name." : "",
      errPhone: !/^[0-9+\-\s()]{7,20}$/.test(phone.value.trim()) ? "Please enter a valid phone number." : "",
      errEmail: !email.validity.valid ? "Please enter a valid email address." : "",
      errMessage: msg.value.trim().length < 10 ? "Please enter at least 10 characters." : ""
    };

    Object.entries(errs).forEach(([id, text]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    });

    if (Object.values(errs).some(Boolean)) {
      if (statusEl) statusEl.textContent = "";
      return;
    }

    const n = name.value.trim();
    const p = phone.value.trim();
    const em = email.value.trim();
    const m = msg.value.trim();
    const bodyText = `Name: ${n}\nPhone: ${p}\nEmail: ${em}\n\nMessage:\n${m}`;
    const mailHref = `mailto:heesun.info@gmail.com?subject=${encodeURIComponent("HEE SUN Product Enquiry")}&body=${encodeURIComponent(bodyText)}`;
    const waHref = `https://wa.me/919444729298?text=${encodeURIComponent(bodyText)}`;

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) statusEl.textContent = "Sending enquiry...";

    let sentSilently = false;
    let savedToDb = false;

    try {
      const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = await import("./config/supabase.js");
      if (
        SUPABASE_URL &&
        SUPABASE_PUBLISHABLE_KEY &&
        !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
        !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE")
      ) {
        try {
          const edgeRes = await fetch(`${SUPABASE_URL}/functions/v1/send-enquiry`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`
            },
            body: JSON.stringify({ name: n, phone: p, email: em, message: m })
          });
          if (edgeRes.ok) {
            const edgeJson = await edgeRes.json().catch(() => null);
            if (edgeJson?.ok) {
              savedToDb = true;
              sentSilently = Boolean(edgeJson.emailSent || edgeJson.whatsappSent);
            }
          }
        } catch {
          // Fall back to direct REST insert if Edge Function isn't deployed yet
        }

        if (!savedToDb) {
          const restRes = await fetch(`${SUPABASE_URL}/rest/v1/enquiries`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
              Prefer: "return=minimal"
            },
            body: JSON.stringify({ name: n, phone: p, email: em, message: m, status: "new" })
          });
          if (restRes.ok) savedToDb = true;
        }
      }

      if (!sentSilently) {
        try {
          const localRes = await fetch("/api/public/send-enquiry", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: n, phone: p, email: em, message: m })
          });
          const localJson = await localRes.json().catch(() => null);
          if (localRes.ok && localJson?.emailSent) {
            sentSilently = true;
          } else if (localJson?.error?.message) {
            console.warn("Email service response:", localJson.error.message);
          }
        } catch {
          // Ignore when running without local Node server
        }
      }
    } catch {
      // Fall back to manual Email/WhatsApp buttons below
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }

    if (statusEl) {
      if (sentSilently) {
        statusEl.textContent = "Enquiry sent! Our team has received your message and will contact you shortly.";
        form.reset();
      } else {
        statusEl.innerHTML = `
          <strong>${savedToDb ? "Enquiry saved to HEE SUN." : "Enquiry validated."}</strong> Choose how to send your enquiry directly:
          <div class="form-status-actions">
            <a href="${mailHref}" class="btn-primary">Send via Email</a>
            <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn-outline">Send via WhatsApp</a>
          </div>
        `;
        if (savedToDb) form.reset();
      }
    }
  });
}

function initViewportVideos() {
  const vids = Array.from(document.querySelectorAll(".js-viewport-video"));
  if (vids.length === 0) return;
  if (REDUCED_MOTION) {
    vids.forEach((v) => { v.removeAttribute("autoplay"); v.pause(); });
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const v = entry.target;
      if (entry.isIntersecting) v.play().catch(() => {});
      else v.pause();
    });
  }, { threshold: 0.25 });
  vids.forEach((v) => io.observe(v));
}

document.addEventListener("DOMContentLoaded", () => {
  initHeroSlider();
  initBotanicalWorld();
  initIngredientsAndModals();
  initViewportVideos();
  initSiteChrome();
});
