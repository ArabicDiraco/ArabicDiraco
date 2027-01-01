# What HomeNet uses from others

The logo, icons, stickers, illustrated banners, drawings and styles in this app are HomeNet's own. These parts are not:

| What | Where | Terms |
| --- | --- | --- |
| Prices, rents, yields and service charges per area: Taza (https://taza.ae), [dubai-net-rental-yields](https://github.com/taza-ae/dubai-net-rental-yields), counted from Dubai Land Department open data. Arabic area names were added. | `src/lib/server/dubaiMarket.ts` | CC BY 4.0: keep the credit on `/market` and on listing pages |
| Residential Property Price Index: Dubai Data and Statistics Establishment and Dubai Land Department, through [dubai-official-indices](https://github.com/taza-ae/dubai-official-indices) | `src/lib/server/dubaiMarket.ts` | Dubai Open Data Licence (https://data.dubai): name the source, do not suggest endorsement |
| Photos on the example homes. They came with the design template this app started from, and nobody knows who made them. Three had the mark of an American listing service in them and are gone; the others probably come from such sites too. Remove the examples in Admin before you open the site. | `static/homenet/images` | Unknown |
| Which country an internet address belongs to: [ip-location-db](https://github.com/sapics/ip-location-db), `geo-whois-asn-country`, read with [mmdb-lib](https://github.com/runk/mmdb-lib) | npm packages, used in `packages/geo-guard` | CC0 (free, no credit needed) and MIT |
| Fonts Inter, IBM Plex Sans Arabic and Plus Jakarta Sans | `static/fonts`, `mobile/assets/fonts` | SIL Open Font License 1.1 (free to use on a website and in an app, with the licence files next to them) |

The phone app in `mobile/` uses the same drawings, figures and fonts. Its packages, with their licences, are listed in the app under More > Licences.
