# Campaign Name Builder

**Consistent campaign, ad set and ad names, unique tracking codes and ready-to-use tracking links, built in four taps instead of typed by hand.**

Live demo: **[campaign-name-builder-one.vercel.app](https://campaign-name-builder-one.vercel.app)** · Works without login · All data is made up

![Review step: the name tree with colour-coded name parts, tracking code, lead-system label and link](docs/review-name-tree.jpg)

## The problem
A performance team launches hundreds of new campaigns, ad sets and ads every month across Google, Meta and Bing. When people type long structured names by hand:
- typos and different formats creep in, so campaigns no longer group cleanly in reports;
- the same tracking code gets reused by mistake, and leads can't be traced back to the ad that brought them;
- the lead system's label and the ad platform's name drift apart, so spend and lead quality can't be joined;
- nobody knows who created which name, or when.

Bad names break the reporting that budget decisions depend on, such as cost per qualified lead and ROI by campaign.

## What it does
- **Builds every name from controlled choices** in one standard:
  | Level | Pattern | Example |
  |---|---|---|
  | Campaign | Platform_Type_Product_C## | `Meta_Leadgen_P1_C18` |
  | Ad set | C##_AS##_Product | `C18_AS01_P1` |
  | Ad | C##_AS##_Creative_Ad## | `C18_AS01_CreatorA_Ad01` |
  | Tracking code | CM + 5 digits, generated and unique | `CM48213` |
  | Lead-system label | PLATFORM_TYPE_PRODUCT_CREATIVE_NN | `FB_LEADGEN_P1_CREATORA_43` |
  | Tracking link | landing page + utm_source / medium / campaign / content | `…/lp/p1?utm_source=Meta_Ads&…` |
- **Picks the next free number** for campaigns, ad sets and ads, so nothing clashes with what already exists.
- **Bulk mode:** choose Creator A, B and C (or several cuts of each) and get every ad name, code, label and link at once.
- **Reuses what exists:** add an ad set to a live campaign, or new ads to an existing ad set, and the parent's details fill in automatically.
- **Checks before you copy:** duplicate names (with a one-click "reuse it"), blocked characters, length limit and unique codes.
- **Library:** every existing campaign, ad set and ad as a searchable tree, live and paused, with filters.
- **History:** who made what and when, grouped by day, with per-person counts, date filters and CSV / JSON export and import.
- **Settings:** edit every choice list (label plus short code), campaign types, UTM values and limits, with checks that stop a bad entry from breaking names.

| Library | Phone, dark mode |
|---|---|
| ![Library tree with search and filters](docs/library-tree.jpg) | ![Step 2 on a phone in dark mode](docs/phone-dark.jpg) |

## How it works
1. **Where:** a new campaign, a new ad set inside an existing campaign, or new ads inside an existing ad set.
2. **What:** platform, campaign type (only the types that exist on that platform), product, plus optional audience and location notes.
3. **Who:** the creatives (creators for Meta, in-house videos for YouTube) and who is making them.
4. **Review:** a tree of the new names, each built from colour-coded parts (hover a part to see which choice made it). Copy one line, or copy everything as a table that pastes straight into a sheet, then save to History.

Search campaigns (Google and Bing) carry the tracking code on the ad group; Meta and YouTube carry it on each ad, so the tool knows when ad names are needed.

**Under the hood:** one static page in plain HTML, CSS and JavaScript, with no framework and no server. The existing campaigns load at runtime from two CSV files in `data/`, so refreshing them never means rebuilding the page. All lists, patterns and limits live in one config object (`config.js`). History and settings are kept in the browser for the demo.

**Tests:** open `tests.html` to run 27 automated checks in your browser. It covers every name pattern, platform → type rules, next-number logic, bulk mode, unique codes, labels and links, duplicate and character checks, settings validation, Library search and History counts.

## Run it locally
It needs a local web server, because the page loads its CSV files. For example, from this folder:
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000.

## The data
Everything is synthetic: a made-up brand ("Brand Z"), two products, 17 campaigns, 51 ad sets, 220 ads and 242 tracking codes across Google, Meta and Bing (Nov 2024 – Oct 2026). No real company, campaign, people or numbers.

## Built with Claude
I'm a performance marketer, not a developer. I rebuilt this from a tool I designed at work and used day to day, writing it from scratch with Claude (Anthropic's AI) through prompts, reviews and testing. I decided what it should do and how it should behave. Claude wrote the code under my direction, and I checked every screen.
