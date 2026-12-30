// public/app.js — busqueda y filtro por categoria en la portada (sin dependencias)
(() => {
  const grid = document.getElementById("grid");
  if (!grid) return;
  const cards = Array.from(grid.children);
  const q = document.getElementById("q");
  const count = document.getElementById("count");
  const chips = Array.from(document.querySelectorAll(".chip"));
  let cat = "";
  const apply = () => {
    const term = (q && q.value ? q.value : "").trim().toLowerCase();
    let n = 0;
    for (const c of cards) {
      const okCat = !cat || c.dataset.cat === cat;
      const okQ = !term || (c.dataset.q || "").includes(term);
      const show = okCat && okQ;
      c.hidden = !show;
      if (show) n++;
    }
    if (count) count.textContent = count.dataset.template.replace("{n}", String(n));
  };
  if (q) q.addEventListener("input", apply);
  for (const ch of chips) ch.addEventListener("click", () => {
    for (const x of chips) x.classList.remove("on");
    ch.classList.add("on");
    cat = ch.dataset.cat || "";
    apply();
  });
})();
