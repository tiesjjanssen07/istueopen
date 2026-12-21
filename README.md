# Is the TU/e open?

**[istueopen.nl](https://istueopen.nl)** · [Nederlands](https://istueopen.nl/nl/)

A quick way to see which buildings, study spots and places to eat on the TU/e campus in Eindhoven are open right now.

![Preview of the site](img/preview.png)

> This is an unofficial student project and is not affiliated with TU/e. The hours are taken from the [TU/e website](https://www.tue.nl/en/our-university/tue-campus/buildings/opening-hours-buildings) and checked every week, but always check the official pages when it really matters.

## Features

- **Open right now:** a clear yes or no for the whole campus, with live counts of open buildings, food places and walkways
- **Every building, the library and the Sports Centre,** each with a bar showing today's hours, a warning when it's about to close and a details sheet with the next 7 days
- **Search and filters:** find a building, or show only what's open now, study spots or places that are open late
- **Where can I study?** pick 1 to 4+ hours and see which study spots stay open long enough
- **Food:** all canteens, cafés and restaurants on campus, grouped into open now, later today and closed, with coffee, lunch and evening filters
- **Campus map** with building outlines, the walkways between buildings (open when the buildings on both ends are open), a search and walking routes that go through open walkways to keep you inside
- **Plan ahead:** a 7-day view, upcoming holidays, the Christmas break, exam periods and bridge days, and a calendar file to add them to your own calendar
- **Pins:** keep the buildings you use most at the top, and share a link to one building or route
- **Exam period notices and rain warning**
- **Holidays:** automatic warnings on Dutch public holidays and TU/e bridge days
- **Report form** for wrong hours or mistakes on the map
- **English and Dutch,** light and dark mode, works offline and can be added to your home screen

## How it works

It's a plain static site: HTML, CSS and JavaScript, with no framework and no build step. All opening hours live in one file, [`js/hours.js`](js/hours.js), and the pages work out in the browser what's open, using Dutch time. Public holidays such as Easter and King's Day are calculated, so they don't need updating every year. The building outlines and walkways are downloaded from OpenStreetMap by a GitHub Action and saved in the repo, so the map loads instantly.

```
index.html, food.html, map.html,     the English pages
more.html, report.html, privacy.html
nl/                                  the Dutch pages
js/hours.js                          all opening hours, exam periods and special days
js/open.js                           what's open, the cards, pins, details sheet and holidays
js/home.js, food.js, more.js         the home page, food page and plan ahead page
js/map.js                            campus map and walking routes
js/site.js                           theme, language and offline support
css/style.css                        the design
fonts/                               Inter, self-hosted
img/                                 icons and preview images
data/buildings.json, walkways.json   building outlines and walkways for the map, from OpenStreetMap
sw.js                                offline support
admin.html                           private page for reading reports
```

## Built with

- [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright) for the map
- [OSRM](https://routing.openstreetmap.de) for walking routes
- [Open-Meteo](https://open-meteo.com) for the rain forecast
- [Firebase](https://firebase.google.com) for the report form
- [Inter](https://rsms.me/inter/) as the font
- [GoatCounter](https://www.goatcounter.com) for privacy-friendly visit counts, without cookies
- Hosted on [GitHub Pages](https://pages.github.com)

## Spotted a mistake?

Use the [report form](https://istueopen.nl/report) on the site, or open an issue here.
