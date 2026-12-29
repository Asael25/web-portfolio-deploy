// Interaksi halaman: dialog, label pulau, dan penyalaan 3D.
const root = document.documentElement;
const stops = [...document.querySelectorAll(".stop")];

document.addEventListener("click", (e) => {
  const open = e.target.closest("[data-open]");
  if (open) return document.getElementById(open.dataset.open).showModal();
  const dlg = e.target.closest("dialog");
  if (dlg && (e.target === dlg || e.target.closest("[data-close]"))) dlg.close();
});

const tag = document.getElementById("tag");
const nameOf = (i) => stops[i]?.querySelector("h2")?.textContent ?? "";

const canvas = document.getElementById("town");
import("./main.js")
  .then(async ({ startTown }) => {
    await startTown(canvas, {
      onNight: (n) => {
        root.classList.toggle("night", n);
        document.querySelector('meta[name="theme-color"]').content = n ? "#0b1535" : "#2f7089";
      },
      onHover: (i, x, y) => {
        root.classList.toggle("over", i > 0);
        if (i > 0) {
          tag.textContent = nameOf(i);
          tag.style.transform = `translate(${x}px, ${y}px)`;
        }
      },
      onPick: (i) => stops[i].scrollIntoView(),
    });
    root.classList.add("ready");
  })
  .catch((err) => {
    // Tanpa WebGL halaman tetap terbaca dengan latar langit
    console.warn("Kota 3D tidak bisa dimuat:", err);
    root.classList.add("flat");
    fade();
  });

// Teks memudar di antara dua pulau supaya tidak menimpa dunia 3D
function fade() {
  // Gambar pembuka hanya untuk section pertama
  root.classList.toggle("away", scrollY / stops[1].offsetTop > 0.4);
  if (root.classList.contains("flat")) return stops.forEach((s) => (s.style.opacity = ""));
  // Tinggi section, bukan innerHeight: di HP innerHeight berubah saat bilah alamat menyusut
  const at = Math.min(stops.length - 1, scrollY / stops[1].offsetTop);
  stops.forEach((s, i) => {
    const o = Math.min(1, Math.max(0, (0.42 - Math.abs(at - i)) / 0.2));
    s.style.opacity = o;
    s.style.pointerEvents = o < 0.5 ? "none" : "";
  });
}
addEventListener("scroll", fade, { passive: true });
addEventListener("resize", fade);
fade();
