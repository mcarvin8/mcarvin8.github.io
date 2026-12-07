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

function card({ href, name, line, chips = [], facts = [] }) {
  return el(
    'a',
    { class: 'card', href },
    el('span', { class: 'name' }, name),
    line && el('p', {}, line),
    chips.length > 0 && el('div', { class: 'chips' }, chips.map((c) => el('span', { class: 'chip' }, c))),
    facts.length > 0 && el('div', { class: 'facts' }, facts.map((f) => el('span', {}, f))),
  );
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

function renderStats(state) {
  const npmMonth = (state.npm ?? []).reduce((a, p) => a + (p.month ?? 0), 0);
  const cratesMonth = (state.crates ?? []).reduce((a, p) => a + (p.month ?? 0), 0);
  const prs = (state.oss ?? []).reduce((a, o) => a + (o.prs ?? 0), 0);
  const items = [
    ['Monthly downloads', fmt(npmMonth + cratesMonth)],
    ['GitHub stars', fmt(state.github?.stars ?? 0)],
    ['Contributions (1 yr)', fmt(state.github?.total ?? 0)],
    ['Upstream PRs merged', fmt(prs)],
  ];
  const stats = document.getElementById('stats');
  stats.replaceChildren(...items.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
  stats.hidden = false;
  const hl = document.getElementById('hl-downloads');
  if (hl) hl.textContent = fmt(npmMonth + cratesMonth);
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

  document.getElementById('featured').replaceChildren(
    ...profile.featured.map((p) =>
      card({
        href: `${GH}/${p.repo}`,
        name: p.repo,
        line: p.line,
        chips: (p.chips ?? []).map(([label]) => label),
        facts: facts(p, state),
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
        line: o.description,
        facts: [
          o.prs && `${o.prs} ${o.prs === 1 ? 'PR' : 'PRs'} merged`,
          o.stars && `★ ${fmt(o.stars)}`,
          o.npm?.month && `${fmt(o.npm.month)}/mo downloads`,
        ].filter(Boolean),
      });
    }),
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

const REVEAL = '.hero-copy > *, .term, .headline > div, .eyebrow, .sec-h, .lede, .case, .stats, .grid, .timeline li, .skills, .creds, .contact .cta';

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

initTheme();
initNav();
initReveal();

main().catch((err) => {
  console.error(err);
  document.getElementById('featured').replaceChildren(
    el('p', { class: 'muted' }, 'Could not load project data. See ', el('a', { href: GH }, 'my GitHub'), '.'),
  );
});
