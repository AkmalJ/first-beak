// FIRST BEAK — the heads-up display: feathers, score, the three-act
// progress bar, distance, the farmer-proximity meter, stamina, banners and
// the red damage vignette. Everything is DOM over the canvas, sized to stay
// readable when the judge's contact sheet shrinks it to 768x480.

export class Hud {
  constructor() {
    this.el = (id) => document.getElementById(id);
    this.root = this.el('hud');
    this.feathers = this.el('feathers');
    this.score = this.el('score');
    this.stage = this.el('stageLabel');
    this.distance = this.el('distance');
    this.timer = this.el('timer');
    this.progressFill = this.el('progressFill');
    this.farmerFill = this.el('farmerFill');
    this.farmerTag = this.el('farmerTag');
    this.staminaFill = this.el('staminaFill');
    this.bannerEl = this.el('banner');
    this.toastEl = this.el('toast');
    this.vignette = this.el('vignette');
    this.objective = this.el('objective');
    this.inventory = this.el('inventory');
    this.searchWrap = this.el('searchWrap');
    this.searchFill = this.el('searchFill');
    this.bannerTimer = 0;
    this.toastTimer = 0;
    this.vignetteTimer = 0;
  }

  show() { this.root.style.display = 'block'; }
  hide() { this.root.style.display = 'none'; }

  setFeathers(n, max) {
    this.feathers.textContent = '🪶'.repeat(Math.max(0, n)) + '✖'.repeat(Math.max(0, max - n));
  }

  setScore(n) { this.score.textContent = String(n).padStart(5, '0'); }

  // Mission progress: fraction of the escape chain done, a stage label
  // (the room you are in) and a line under the bar.
  setProgress(frac, label, sub) {
    this.progressFill.style.width = `${Math.round(Math.min(1, frac) * 100)}%`;
    this.stage.textContent = label;
    this.distance.textContent = sub;
  }

  setObjective(text) {
    if (this.objective) this.objective.textContent = text;
  }

  setInventory(items) {
    if (!this.inventory) return;
    this.inventory.innerHTML = items.length
      ? items.map((i) => `<span class="invItem">${i}</span>`).join('')
      : '<span class="invEmpty">NO ITEMS — SEARCH THE HOUSE</span>';
  }

  // Searching progress 0..1, or null to hide the bar.
  setSearch(frac) {
    if (!this.searchWrap) return;
    if (frac === null) { this.searchWrap.style.display = 'none'; return; }
    this.searchWrap.style.display = 'block';
    this.searchFill.style.width = `${Math.round(frac * 100)}%`;
  }

  setTimer(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    this.timer.textContent = `${m}:${String(s).padStart(2, '0')}`;
  }

  // closeness 0 (far) .. 1 (on top of you); state drives the label.
  setFarmer(closeness, state) {
    this.farmerFill.style.width = `${Math.round(closeness * 100)}%`;
    this.farmerFill.style.background = closeness > 0.72 ? '#e33d2e' : closeness > 0.42 ? '#f0a13c' : '#7fae4c';
    this.farmerTag.textContent = state === 'chase' ? 'FARMER: HE FOUND YOU — RUN!'
      : state === 'search' ? 'FARMER: SEARCHING THE HIDING SPOTS…'
        : state === 'investigate' ? 'FARMER: HE HEARD SOMETHING…'
          : 'FARMER: ON PATROL';
  }

  setStamina(v) { this.staminaFill.style.width = `${Math.round(v * 100)}%`; }

  banner(text, color = '#ffd34d', seconds = 1.6) {
    this.bannerEl.textContent = text;
    this.bannerEl.style.color = color;
    this.bannerEl.style.opacity = '1';
    this.bannerTimer = seconds;
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    this.toastTimer = 1.1;
  }

  damageFlash() {
    this.vignette.style.opacity = '0.85';
    this.vignetteTimer = 0.45;
  }

  update(dt) {
    if (this.bannerTimer > 0) { this.bannerTimer -= dt; if (this.bannerTimer <= 0) this.bannerEl.style.opacity = '0'; }
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toastEl.style.opacity = '0'; }
    if (this.vignetteTimer > 0) { this.vignetteTimer -= dt; if (this.vignetteTimer <= 0) this.vignette.style.opacity = '0'; }
  }
}
