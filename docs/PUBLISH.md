# Publishing the website

Run both, in this order, from the repo root:

```
firebase deploy --only run --project snapdeft-app
firebase deploy --only hosting --project snapdeft-app
```

The first builds and starts the new version. The second clears the pages Firebase Hosting has saved;
without it, snapdeft.web.app keeps showing the old pages (they are cached for up to a year).
