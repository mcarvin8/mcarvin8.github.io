# mcarvin8.github.io

Personal site for Matt Carvin, served at **https://mcarvin8.github.io**.

Plain HTML, CSS and JS. No build step.

- `index.html` holds the experience, skills and contact sections.
- `assets/app.js` renders the project, contribution and stats sections at page load from
  [`profile.json`](https://github.com/mcarvin8/mcarvin8/blob/main/profile.json) and
  [`data/state.json`](https://github.com/mcarvin8/mcarvin8/blob/main/data/state.json) in the
  profile repo. That repo's nightly Action refreshes them, so the site and the profile README
  never drift apart. To add or reorder a project, edit `profile.json` there, not here.

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy

Settings → Pages → Source: **Deploy from a branch**, branch `main`, folder `/ (root)`.
