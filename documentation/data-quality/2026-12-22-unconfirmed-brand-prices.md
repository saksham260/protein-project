# Unconfirmed brand-store prices (22 Dec 2026)

- 268 active links have no confirmed price. 173 products have no confirmed price on any pack (255 links); the other 13 links belong to products with another pack confirmed.
- Sources: live database (22 Dec), poller log of 17 Dec, one replay of the poller's query (22 Dec).
- Full list: `2026-12-22-unconfirmed-brand-prices.csv`

## By cause

A product can appear under more than one cause.

| Cause | Links | Products | Fix type | Proposed fix |
|---|---|---|---|---|
| Page gone (404) | 29 | 16 | data | Point the link at the product's current page, or drop the link if the product is no longer sold |
| Never checked: poller reads only the first 1,000 of 1,041 links | 33 | 33 | code | Read the links in pages in protein-etl/src/pricing/d2c.py:280-289 |
| Store page has no price data our reader understands | 55 | 21 | code | Write a small price reader for this store, or ask the brand for a feed |
| Page read, but our flavour or size could not be matched | 34 | 16 | code | Read per-variant prices for this store, or save the store's variant ID |
| Store feed read, but our product or size was not found | 50 | 49 | data | Look up the product's current page and variant ID; retire the pack if it is gone |
| Two of our packs point at the same store listing | 25 | 13 | data | Give each pack its own store variant ID or link |
| Store refuses our checker (HTTP 403) | 24 | 23 | decision | Do not work around it. Ask the brand, or check by hand and show the date |
| Store's web address no longer exists | 3 | 2 | data | Find the brand's current store, or drop the link |
| Store price differs by more than 50%, held back | 12 | 11 | data | Check the pack size by hand, then correct our price or link |
| Added on 22 Dec, not polled yet | 3 | 3 | code | Same Amul price reader as the other Amul links |

## By store (the 173 products)

| Store | Products | Links | Causes |
|---|---|---|---|
| epigamia.com | 14 | 14 | 14 cap |
| thewholetruthfoods.com | 11 | 12 | 2 dead, 10 nopage |
| muscleblaze.com | 10 | 11 | 11 refuse |
| provilac.com | 9 | 9 | 9 refuse |
| shop.amul.com | 9 | 14 | 11 noprice, 3 new |
| yogabars.in | 9 | 14 | 1 nofeed, 13 shared |
| lofoods.fit | 8 | 8 | 2 cap, 6 nofeed |
| bigmusclesnutrition.com | 7 | 11 | 4 cap, 6 shared, 1 jump |
| humpyfarms.com | 7 | 7 | 7 cap |
| onesciencenutrition.com | 7 | 19 | 19 dead |
| getphab.com | 6 | 6 | 2 cap, 4 nofeed |
| nutrabay.com | 6 | 24 | 24 nopage |
| avvatarindia.com | 5 | 18 | 1 dead, 17 noprice |
| epigamiastore.com | 4 | 4 | 4 dead |
| fuelone.in | 4 | 4 | 4 refuse |
| labradanutrition.in | 4 | 4 | 2 nofeed, 2 jump |
| nakpro.com | 4 | 5 | 3 cap, 2 nofeed |
| chaseprotein.com | 3 | 6 | 6 shared |
| maxprotein.in | 3 | 3 | 3 nofeed |
| musclenectar.com | 3 | 3 | 2 nofeed, 1 jump |
| myfitness.in | 3 | 3 | 3 nofeed |
| patanjaliayurved.net | 3 | 3 | 3 noprice |
| protinex.com | 3 | 3 | 3 noprice |
| rawpressery.com | 3 | 3 | 3 nofeed |
| ritebite.com | 3 | 3 | 3 dead |
| anveshan.farm | 2 | 2 | 1 nofeed, 1 jump |
| farmley.com | 2 | 2 | 2 jump |
| guardian.in | 2 | 3 | 1 nofeed, 2 jump |
| musclehouse.co.in | 2 | 3 | 3 domain |
| oziva.in | 2 | 2 | 1 noprice, 1 jump |
| plixlife.com | 2 | 16 | 16 noprice |
| snackible.com | 2 | 2 | 2 nofeed |
| taalifoods.in | 2 | 2 | 2 nofeed |
| asitisnutrition.com | 1 | 1 | 1 cap |
| cosmix.in | 1 | 1 | 1 nofeed |
| dymatize.com | 1 | 1 | 1 noprice |
| eatbetterco.com | 1 | 1 | 1 nofeed |
| opensecret.in | 1 | 1 | 1 nofeed |
| proburst.com | 1 | 1 | 1 nofeed |
| steadfastnutrition.in | 1 | 1 | 1 nofeed |
| theisopurecompany.com | 1 | 1 | 1 nofeed |
| wellbeingnutrition.com | 1 | 1 | 1 nofeed |
| xlr8sport.com | 1 | 3 | 3 noprice |

Short names: dead = Page gone (404); cap = Never checked: poller reads only the first 1,000 of 1,041 links; noprice = Store page has no price data our reader understands; nopage = Page read, but our flavour or size could not be matched; nofeed = Store feed read, but our product or size was not found; shared = Two of our packs point at the same store listing; refuse = Store refuses our checker (HTTP 403); domain = Store's web address no longer exists; jump = Store price differs by more than 50%, held back; new = Added on 22 Dec, not polled yet.

## Dead links (29)

| Product | Pack | Shown price | Page | Re-check |
|---|---|---|---|---|
| One Science Nutrition 100% Plant Pea Protein Isolate | Rich Chocolate 1kg | ₹2499 | https://onesciencenutrition.com/products/one-science-nutrition-plant-protein-pea-protein-isolate-1kg | as of 17 Dec |
| One Science Nutrition 100% Premium Whey Protein | Cafe Mocha 2.27kg | ₹6499 | https://onesciencenutrition.com/products/one-science-nutrition-premium-whey-protein | 22 Dec: opens, now redirects to onesciencenutrition.in |
| One Science Nutrition 100% Premium Whey Protein | Chocolate Charge 2.27kg | ₹6499 | https://onesciencenutrition.com/products/one-science-nutrition-premium-whey-protein | 22 Dec: opens, now redirects to onesciencenutrition.in |
| One Science Nutrition 100% Premium Whey Protein | Chocolate Charge 454g | ₹1699 | https://onesciencenutrition.com/products/one-science-nutrition-premium-whey-protein | 22 Dec: opens, now redirects to onesciencenutrition.in |
| One Science Nutrition 100% Premium Whey Protein | Chocolate Charge 907g | ₹3199 | https://onesciencenutrition.com/products/one-science-nutrition-premium-whey-protein | 22 Dec: opens, now redirects to onesciencenutrition.in |
| One Science Nutrition 100% Premium Whey Protein | Strawberry White Chocolate 2.27kg | ₹6499 | https://onesciencenutrition.com/products/one-science-nutrition-premium-whey-protein | 22 Dec: opens, now redirects to onesciencenutrition.in |
| One Science Nutrition 100% Premium Whey Protein | Vanilla Cream 2.27kg | ₹6499 | https://onesciencenutrition.com/products/one-science-nutrition-premium-whey-protein | 22 Dec: opens, now redirects to onesciencenutrition.in |
| One Science Nutrition High Protein Muesli Dark Choco Crunchy | Dark Choco Crunchy 400g | ₹499 | https://onesciencenutrition.com/products/one-science-nutrition-high-protein-muesli-dark-choco-crunchy | as of 17 Dec |
| One Science Nutrition High Protein Oats Dark Chocolate | Dark Chocolate 400g | ₹449 | https://onesciencenutrition.com/products/one-science-nutrition-high-protein-oats-dark-chocolate | as of 17 Dec |
| One Science Nutrition ISO Gold 100% Whey Isolate | Cafe Mocha 2.27kg | ₹7999 | https://onesciencenutrition.com/products/iso-gold-protein-5lbs | as of 17 Dec |
| One Science Nutrition ISO Gold 100% Whey Isolate | Chocolate Charge 2.27kg | ₹7999 | https://onesciencenutrition.com/products/iso-gold-protein-5lbs | as of 17 Dec |
| One Science Nutrition ISO Gold 100% Whey Isolate | Chocolate Charge 907g | ₹3899 | https://onesciencenutrition.com/products/iso-gold-protein-5lbs | as of 17 Dec |
| One Science Nutrition ISO Gold 100% Whey Isolate | Vanilla 2.27kg | ₹7999 | https://onesciencenutrition.com/products/iso-gold-protein-5lbs | as of 17 Dec |
| One Science Nutrition Nitra Whey Protein | Cappuccino 1.81kg | ₹4899 | https://onesciencenutrition.com/products/tiger-combo-pack-nitra-whey-protein-4-lb-with-daily-multivitams-60-capsules | as of 17 Dec |
| One Science Nutrition Nitra Whey Protein | Chocolate Brownie 1.81kg | ₹4899 | https://onesciencenutrition.com/products/tiger-combo-pack-nitra-whey-protein-4-lb-with-daily-multivitams-60-capsules | as of 17 Dec |
| One Science Nutrition Nitra Whey Protein | Chocolate Brownie 907g | ₹2799 | https://onesciencenutrition.com/products/tiger-combo-pack-nitra-whey-protein-4-lb-with-daily-multivitams-60-capsules | as of 17 Dec |
| One Science Nutrition Nitra Whey Protein | Strawberry 1.81kg | ₹4899 | https://onesciencenutrition.com/products/tiger-combo-pack-nitra-whey-protein-4-lb-with-daily-multivitams-60-capsules | as of 17 Dec |
| One Science Nutrition Ripped Professional Whey Protein | Chocolate 1.81kg | ₹5299 | https://onesciencenutrition.com/products/ripped-professional-whey-4lbs | as of 17 Dec |
| One Science Nutrition Ripped Professional Whey Protein | Vanilla 1.81kg | ₹5299 | https://onesciencenutrition.com/products/ripped-professional-whey-4lbs | as of 17 Dec |
| Max Protein 7 Grain Protein Cookie Choco Chips | 55g Cookie | ₹50 | https://ritebite.com/products/max-protein-7-grain-cookie-choco-chips | as of 17 Dec |
| Max Protein 7 Grain Protein Cookie Nuts & Seeds | 55g Cookie | ₹50 | https://ritebite.com/products/max-protein-7-grain-cookie-nuts-seeds | as of 17 Dec |
| Max Protein 7 Grain Protein Cookie Oats & Raisins | 55g Cookie | ₹50 | https://ritebite.com/products/max-protein-7-grain-cookie-oats-raisins | as of 17 Dec |
| The Whole Truth Double Cocoa Protein Bar | Single Bar 52g | ₹150 | https://thewholetruthfoods.com/product/double-cocoa-protein-bar | 22 Dec: still 404 |
| The Whole Truth Double Cocoa Protein Bar | Single Bar 52g | ₹150 | https://thewholetruthfoods.com/product/double-cocoa-protein-bar | 22 Dec: still 404 |
| Avvatar 100% Whey Isolate | Belgian Chocolate 1kg | ₹2899 | https://www.avvatarindia.com/product/100-isolate-belgian-chocolate-1-kg | as of 17 Dec |
| Epigamia High Protein Greek Yogurt Alphonso Mango | Alphonso Mango 90g | ₹60 | https://www.epigamiastore.com/products/greek-yogurt-alphonso-mango | as of 17 Dec |
| Epigamia High Protein Greek Yogurt Natural (No Added Sugar) | Natural 90g | ₹50 | https://www.epigamiastore.com/products/greek-yogurt-natural | as of 17 Dec |
| Epigamia High Protein Greek Yogurt Strawberry | Strawberry 90g | ₹60 | https://www.epigamiastore.com/products/greek-yogurt-strawberry | as of 17 Dec |
| Epigamia High Protein Greek Yogurt Wild Blueberry | Wild Blueberry 90g | ₹60 | https://www.epigamiastore.com/products/greek-yogurt-wild-blueberry | 22 Dec: store refused (429), check stopped; as of 17 Dec |

## Prices that may be wrong (held back by the poller)

| Product | Pack | We show | Store showed on 17 Dec |
|---|---|---|---|
| Bigmuscles Nutrition Titan Whey | Rich Chocolate 1kg | ₹1699 | ₹3599 |
| Muscle Nectar Whey Isolate 27g Protein | Dutch Chocolate 1kg | ₹2799 | ₹5499 |
| Anveshan Khapli Multigrain Stone-Ground Atta | 2kg Pouch | ₹198 | ₹360 |
| Farmley High Protein Roasted Makhana Peri Peri | 70g Pouch | ₹125 | ₹899 |
| Farmley High Protein Roasted Makhana Tangy Tomato | 70g Pouch | ₹125 | ₹849 |
| GNC India Pro Performance Weight Gainer | Double Chocolate 3kg | ₹1799 | ₹3398 |
| GNC India Pro Performance Weight Gainer | Vanilla Ice Cream 2kg | ₹1499 | ₹2298 |
| Labrada Classic Whey Protein Powder Chocolate | 1.8kg Tub | ₹4299 | ₹6999 |
| Labrada Turbo Whey Protein Isolate & Concentrate Chocolate | 1.8kg Tub | ₹4699 | ₹7499 |
| Isopure Low Carb Whey Protein Isolate | Cookies & Cream 1kg Tub | ₹4319 | ₹8049 |
| Optimum Nutrition Gold Standard 100% Whey Protein | Alphonso Mango 907g (2 lb) Tub | ₹3099 | ₹5079 |
| OZiva Clean Whey Protein Concentrate | Unflavoured 1kg | ₹2499 | ₹3899 |
