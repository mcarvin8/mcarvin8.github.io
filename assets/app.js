// Renders the project sections from the same data that builds the GitHub profile README.
// profile.json is hand-kept; data/state.json is refreshed nightly by that repo's GitHub Action.
const SRC = 'https://raw.githubusercontent.com/mcarvin8/mcarvin8/main';
const GH = 'https://github.com/mcarvin8';

const fmt = (n) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n);

const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
};

const byName = (list = []) => Object.fromEntries(list.map((x) => [x.name, x]));

const setText = (id, text) => {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
};

// Small area chart for a series of weekly counts, scaled from zero so trends are not exaggerated.
function sparkline(values, { width = 120, height = 28 } = {}) {
  if (!values?.length || values.every((v) => !v)) return null;
  const NS = 'http://www.w3.org/2000/svg';
  const max = Math.max(...values);
  const step = width / Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => [i * step, height - 2 - (v / max) * (height - 4)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'spark');
  svg.setAttribute('aria-hidden', 'true');
  const area = document.createElementNS(NS, 'path');
  area.setAttribute('class', 'area');
  area.setAttribute('d', `${line}L${width},${height}L0,${height}Z`);
  const stroke = document.createElementNS(NS, 'path');
  stroke.setAttribute('class', 'line');
  stroke.setAttribute('d', line);
  svg.append(area, stroke);
  return svg;
}

// Weekly downloads summed across every npm package and crate a project publishes.
function weeklyFor(entry, state) {
  const npm = byName(state.npm);
  const crates = byName(state.crates);
  const series = [...(entry.npm ?? []).map((n) => npm[n]?.weekly), ...(entry.crates ?? []).map((n) => crates[n]?.weekly)].filter(
    (s) => Array.isArray(s) && s.length,
  );
  if (!series.length) return null;
  const len = Math.max(...series.map((s) => s.length));
  return Array.from({ length: len }, (_, i) => series.reduce((a, s) => a + (s[i] ?? 0), 0));
}

// A project's docs site, from profile.json's `docs` (or the older `links` list), as the card's extra links.
const docsLinks = (p) => (p.docs ? [{ label: 'Docs', url: p.docs }] : (p.links ?? []));

// A project's VS Code extensions, from profile.json's `vscode` list of Marketplace IDs.
const vscodeLinks = (p) =>
  (p.vscode ?? []).map((id) => ({ label: 'VS Code', url: `https://marketplace.visualstudio.com/items?itemName=${id}` }));

// Every extra link a project's card shows: docs first, then its VS Code extensions.
const projectLinks = (p) => [...docsLinks(p), ...vscodeLinks(p)];

// A card is one link. A card with extra links (docs, benchmarks) can't nest them inside that link, so it is a
// div whose name link stretches over the whole card, with the extra links raised above it.
function card({ href, name, line, chips = [], facts = [], badge, trend, links = [] }) {
  const spark = trend && sparkline(trend);
  // Allow a line break after the owner in "owner/repo" names.
  const label = name.split('/').flatMap((part, i) => (i ? ['/', el('wbr'), part] : [part]));
  const hasLinks = links.length > 0;
  return el(
    hasLinks ? 'div' : 'a',
    hasLinks ? { class: 'card linked' } : { class: 'card', href },
    badge && el('span', { class: 'badge' }, badge),
    hasLinks ? el('a', { class: 'name stretch', href }, label) : el('span', { class: 'name' }, label),
    line && el('p', {}, line),
    chips.length > 0 && el('div', { class: 'chips' }, chips.map((c) => el('span', { class: 'chip' }, c))),
    facts.length > 0 && el('div', { class: 'facts' }, facts.map((f) => el('span', {}, f))),
    spark &&
      el(
        'div',
        { class: 'trend', title: `Weekly downloads, last ${trend.length} weeks` },
        spark,
        el('span', {}, `${fmt(trend.at(-1) ?? 0)}/wk`),
      ),
    hasLinks &&
      el('div', { class: 'card-links' }, links.map((l) => el('a', { href: l.url }, `${l.label} ↗`))),
  );
}

function renderHeatmap(days = [], total = 0) {
  const box = document.getElementById('activity');
  const heat = document.getElementById('heat');
  if (!box || !heat || days.length === 0) return;
  // Levels by quartile of the non-zero days, like GitHub's own graph.
  const counts = days.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
  const q = (p) => counts[Math.floor((counts.length - 1) * p)] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (c) => (c <= 0 ? 0 : c <= cuts[0] ? 1 : c <= cuts[1] ? 2 : c <= cuts[2] ? 3 : 4);
  const first = new Date(`${days[0].date}T00:00:00`);
  const cells = Array.from({ length: first.getDay() }, () => el('i', { class: 'pad' }));
  for (const d of days) {
    cells.push(el('i', { class: `l${level(d.count)}`, title: `${d.count} contribution${d.count === 1 ? '' : 's'} on ${d.date}` }));
  }
  heat.replaceChildren(...cells);
  heat.setAttribute('aria-label', `${total.toLocaleString()} GitHub contributions from ${days[0].date} to ${days.at(-1).date}`);
  setText('contrib-total', total.toLocaleString());
  box.hidden = false;
  const scroller = heat.parentElement;
  scroller.scrollLeft = scroller.scrollWidth;
}

function facts(entry, state) {
  const npm = byName(state.npm);
  const crates = byName(state.crates);
  const pypi = byName(state.pypi);
  const docker = byName(state.docker);
  const out = [];
  const stars = state.github?.starsByRepo?.[entry.repo];
  if (stars) out.push(`★ ${stars}`);

  const firstNpm = (entry.npm ?? []).map((n) => npm[n]).find(Boolean);
  const firstCrate = (entry.crates ?? []).map((n) => crates[n]).find(Boolean);
  const firstPypi = (entry.pypi ?? []).map((n) => pypi[n]).find(Boolean);
  const version = firstNpm?.version ?? firstCrate?.version ?? firstPypi?.version;
  if (version) out.push(`v${version}`);

  const monthly = [
    ...(entry.npm ?? []).map((n) => npm[n]?.month ?? 0),
    ...(entry.crates ?? []).map((n) => crates[n]?.month ?? 0),
    ...(entry.pypi ?? []).map((n) => pypi[n]?.month ?? 0),
  ].reduce((a, b) => a + b, 0);
  if (monthly) out.push(`${fmt(monthly)}/mo downloads`);

  const pulls = (entry.docker ?? []).map((n) => docker[n]?.pulls ?? 0).reduce((a, b) => a + b, 0);
  if (pulls) out.push(`${fmt(pulls)} pulls`);
  return out;
}

// Hero numbers and terminal card. The HTML holds recent values so the page reads fine before this runs.
function renderStats(state) {
  const sum = (list = [], key = 'month') => list.reduce((a, p) => a + (p[key] ?? 0), 0);
  const monthly = sum(state.npm) + sum(state.crates);
  const packages = ['npm', 'crates', 'pypi', 'docker'].reduce((a, k) => a + (state[k]?.length ?? 0), 0);
  const prs = sum(state.oss, 'prs');

  setText('hl-downloads', fmt(monthly));
  setText('hl-packages', String(packages));
  setText('hl-prs', fmt(prs));

  const top = [...(state.npm ?? []), ...(state.crates ?? [])].sort((a, b) => (b.month ?? 0) - (a.month ?? 0))[0];
  if (top) {
    setText('t-pkg', top.name);
    setText('t-ver', top.version ?? '');
    setText('t-month', `${fmt(top.month ?? 0)} / month`);
    const spark = sparkline(top.weekly, { width: 150, height: 22 });
    if (spark) document.getElementById('t-spark')?.replaceChildren(spark);
  }
  setText('t-packages', String(packages));
  setText('t-total', fmt(monthly));

  const reach = sum((state.oss ?? []).map((o) => o.npm ?? {}));
  if (reach) {
    setText('reach-n', fmt(reach));
    setText('hl-reach', fmt(reach));
    const p = document.getElementById('reach');
    if (p) p.hidden = false;
  }
}

async function main() {
  const [profile, state] = await Promise.all(
    [`${SRC}/profile.json`, `${SRC}/data/state.json`].map((u) =>
      fetch(u, { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error(`${u}: ${r.status}`);
        return r.json();
      }),
    ),
  );
  const meta = state.github?.repoMeta ?? {};

  renderStats(state);
  renderHeatmap(state.github?.days, state.github?.total ?? 0);

  document.getElementById('featured').replaceChildren(
    ...profile.featured.map((p) =>
      card({
        href: `${GH}/${p.repo}`,
        name: p.repo,
        line: p.line,
        chips: (p.chips ?? []).map(([label]) => label),
        facts: facts(p, state),
        trend: weeklyFor(p, state),
        links: projectLinks(p),
      }),
    ),
  );

  document.getElementById('more').replaceChildren(
    ...profile.more.map((p) =>
      card({
        href: `${GH}/${p.repo}`,
        name: p.repo,
        line: meta[p.repo]?.description,
        chips: meta[p.repo]?.language ? [meta[p.repo].language] : [],
        facts: facts(p, state),
        trend: weeklyFor(p, state),
        links: projectLinks(p),
      }),
    ),
  );

  const oss = byName((state.oss ?? []).map((o) => ({ ...o, name: o.repo })));
  document.getElementById('contributions').replaceChildren(
    ...profile.contributions.map((c) => {
      const o = oss[c.repo] ?? {};
      return card({
        href: `https://github.com/${c.repo}/pulls?q=is%3Apr+author%3Amcarvin8+is%3Amerged`,
        name: c.repo,
        badge: 'contributor',
        line: o.description,
        facts: [
          o.prs && `${o.prs} ${o.prs === 1 ? 'PR' : 'PRs'} merged`,
          o.stars && `★ ${fmt(o.stars)}`,
          o.npm?.month && `${fmt(o.npm.month)}/mo downloads`,
        ].filter(Boolean),
        trend: o.npm?.weekly,
      });
    }),
  );

  addPaletteItems(
    [...profile.featured, ...profile.more].map((p) => ({
      group: 'Projects',
      label: p.repo,
      hint: meta[p.repo]?.language ?? '',
      keywords: `${p.line ?? ''} ${meta[p.repo]?.description ?? ''}`,
      run: () => openUrl(`${GH}/${p.repo}`),
    })),
  );
  addPaletteItems(
    [...profile.featured, ...profile.more].flatMap((p) =>
      projectLinks(p).map((l) => ({
        group: 'Projects',
        label: `${p.repo} · ${l.label}`,
        hint: new URL(l.url).host,
        keywords: `${p.repo} ${l.label}`,
        run: () => openUrl(l.url),
      })),
    ),
  );

  const when = state.fetched?.github;
  if (when) document.getElementById('updated').textContent = `· updated ${new Date(when).toLocaleDateString()}`;
}

// ---- Page chrome: theme toggle, nav state, scroll reveal ----
function initTheme() {
  const root = document.documentElement;
  const btn = document.getElementById('theme-toggle');
  const meta = document.querySelector('meta[name="theme-color"]');
  const apply = (theme) => {
    root.dataset.theme = theme;
    meta?.setAttribute('content', theme === 'dark' ? '#0b0e13' : '#f7f9fb');
    btn?.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  };
  apply(root.dataset.theme === 'light' ? 'light' : 'dark');
  btn?.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', next);
    } catch {}
    apply(next);
  });
}

function initNav() {
  const nav = document.querySelector('.topnav');
  const onScroll = () => nav?.classList.toggle('scrolled', window.scrollY > 12);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  if (!('IntersectionObserver' in window)) return;
  const links = new Map([...document.querySelectorAll('.navlinks a')].map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const a of links.values()) a.classList.remove('active');
        links.get(e.target.id)?.classList.add('active');
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );
  for (const s of document.querySelectorAll('main section[id]')) spy.observe(s);
  document.getElementById('top') && spy.observe(document.getElementById('top'));
}

const REVEAL = '.hero-copy > *, .term, .headline > div, .eyebrow, .sec-h, .lede, .case, .grid, .skills, .creds, .contact .cta';

function initReveal() {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const node = e.target;
        node.classList.add('in');
        io.unobserve(node);
        // Drop the reveal classes once done so hover transitions are not delayed.
        node.addEventListener(
          'transitionend',
          () => {
            node.classList.remove('reveal', 'in');
            node.style.removeProperty('--i');
          },
          { once: true },
        );
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  for (const node of document.querySelectorAll(REVEAL)) {
    const siblings = [...node.parentElement.children].filter((c) => c.matches(REVEAL));
    node.style.setProperty('--i', String(Math.min(siblings.indexOf(node), 6)));
    node.classList.add('reveal');
    io.observe(node);
  }
}

// ---- Email link ----
// The address is assembled only on click, so it never appears whole in the HTML or this file.
function initEmail() {
  document.getElementById('email-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    location.href = `mailto:${['matthewjcarvin', 'gmail.com'].join('@')}`;
  });
}

// ---- Docs menu: close on outside click or Escape ----
{
  const menu = document.getElementById('docs-menu');
  if (menu) {
    document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
    });
  }
}

// ---- Command palette (Ctrl/Cmd+K or /) ----
const pal = { items: [], shown: [], active: 0 };
const openUrl = (href) => window.open(href, '_blank', 'noopener');

function scrollToId(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  history.replaceState(null, '', id === 'top' ? location.pathname : `#${id}`);
}

function basePaletteItems() {
  const sections = [...document.querySelectorAll('.navlinks a')].map((a) => ({
    group: 'Sections',
    label: a.lastChild.textContent.trim(),
    hint: a.querySelector('span')?.textContent ?? '',
    run: () => scrollToId(a.hash.slice(1)),
  }));
  const actions = [
    { group: 'Actions', label: 'Toggle light / dark theme', hint: '', keywords: 'mode color', run: () => document.getElementById('theme-toggle')?.click() },
    { group: 'Actions', label: 'Back to top', hint: '', run: () => scrollToId('top') },
  ];
  const links = [...document.querySelectorAll('#contact .cta a')].map((a) => ({
    group: 'Links',
    label: a.textContent.replace('↗', '').trim(),
    hint: a.id === 'email-link' ? 'email' : new URL(a.href).host,
    run: () => (a.id === 'email-link' ? a.click() : openUrl(a.href)),
  }));
  return [...sections, ...actions, ...links];
}

function addPaletteItems(items) {
  pal.items.push(...items);
  if (document.getElementById('palette')?.open) renderPalette();
}

function filterPalette(query) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return pal.items.filter((it) => {
    const hay = `${it.label} ${it.group} ${it.hint} ${it.keywords ?? ''}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

function renderPalette() {
  const input = document.getElementById('pal-input');
  const list = document.getElementById('pal-list');
  pal.shown = filterPalette(input.value);
  pal.active = Math.min(pal.active, Math.max(pal.shown.length - 1, 0));
  const rows = [];
  let group = null;
  pal.shown.forEach((it, i) => {
    if (it.group !== group) {
      group = it.group;
      rows.push(el('li', { class: 'pal-group', role: 'presentation' }, group));
    }
    rows.push(
      el(
        'li',
        { class: 'pal-item', role: 'option', id: `pal-opt-${i}`, 'data-i': String(i), 'aria-selected': String(i === pal.active) },
        el('span', {}, it.label),
        it.hint && el('span', { class: 'hint' }, it.hint),
      ),
    );
  });
  if (pal.shown.length === 0) rows.push(el('li', { class: 'pal-empty', role: 'presentation' }, 'No matches'));
  list.replaceChildren(...rows);
  if (pal.shown.length) input.setAttribute('aria-activedescendant', `pal-opt-${pal.active}`);
  else input.removeAttribute('aria-activedescendant');
}

function setActive(i, scroll = true) {
  if (pal.shown.length === 0) return;
  pal.active = (i + pal.shown.length) % pal.shown.length;
  for (const li of document.querySelectorAll('#pal-list .pal-item')) {
    li.setAttribute('aria-selected', String(Number(li.dataset.i) === pal.active));
  }
  if (scroll) document.getElementById(`pal-opt-${pal.active}`)?.scrollIntoView({ block: 'nearest' });
  document.getElementById('pal-input').setAttribute('aria-activedescendant', `pal-opt-${pal.active}`);
}

function openPalette() {
  const dialog = document.getElementById('palette');
  if (!dialog || dialog.open) return;
  const input = document.getElementById('pal-input');
  input.value = '';
  pal.active = 0;
  renderPalette();
  dialog.showModal();
  input.focus();
}

function closePalette() {
  const dialog = document.getElementById('palette');
  if (dialog?.open) dialog.close();
}

function runPaletteItem(i = pal.active) {
  const item = pal.shown[i];
  if (!item) return;
  closePalette();
  item.run();
}

function initPalette() {
  const dialog = document.getElementById('palette');
  const btn = document.getElementById('palette-open');
  if (!dialog || typeof dialog.showModal !== 'function') {
    btn?.remove();
    return;
  }
  pal.items.unshift(...basePaletteItems());

  if (/Mac|iPhone|iPad/.test(navigator.userAgentData?.platform ?? navigator.platform ?? '')) {
    for (const k of document.querySelectorAll('.mod-key')) k.textContent = '⌘';
  }

  const input = document.getElementById('pal-input');
  const list = document.getElementById('pal-list');
  btn?.addEventListener('click', openPalette);
  input.addEventListener('input', () => {
    pal.active = 0;
    renderPalette();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(pal.active + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(pal.active - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runPaletteItem();
    }
  });
  list.addEventListener('mousemove', (e) => {
    const li = e.target.closest('.pal-item');
    if (li && Number(li.dataset.i) !== pal.active) setActive(Number(li.dataset.i), false);
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('.pal-item');
    if (li) runPaletteItem(Number(li.dataset.i));
  });
  // Clicks on the backdrop land on the dialog itself.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) closePalette();
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog.open) closePalette();
      else openPalette();
    } else if (e.key === '/' && !dialog.open && !e.target.closest?.('input, textarea, select, [contenteditable]')) {
      e.preventDefault();
      openPalette();
    }
  });
}

initTheme();
initNav();
initReveal();
initPalette();
initEmail();

// On failure the static cards in index.html stay in place.
main().catch((err) => console.error(err));
