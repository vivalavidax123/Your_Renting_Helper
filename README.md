# Your Renting Helper

Your Renting Helper is a personal web prototype for comparing how convenient a rental location is for everyday life. Search an Australian address or suburb to explore nearby amenities, transport access, practical services, and a compact location score.

[Open the live demo](https://rent-score-prototype.vercel.app/)

![Location result for Brunswick VIC: overall score 93, category scores, and the amenity map filling the right side of the page](docs/images/result-page.jpg)

![South Yarra VIC with the Commuter preset: Groceries and Transport picked on the map, and the same categories moved to the top of the nearby amenities list](docs/images/category-picks.jpg)

<details>
<summary>Home page</summary>

![Home page with a search card, example suburbs, and an example result](docs/images/home-page.png)

</details>

## What You Can Do

- Search Australian addresses with autocomplete, or start from an example suburb. No account is needed to search.
- Open each colour-coded category card to see how proximity, variety and quality make it up, then jump to its places on the map.
- Switch between no-car and car-owner views, and pick score priorities (Balanced, Student, Family, Commuter) that reweight the overall score.
- Explore category-coloured amenities on a map that stays in view, with 5, 10 and 15 minute walking rings and category chips that show only the categories you pick.
- On desktop, drag the divider between the cards and the map (or use the arrow keys) to give either side more room; the width is remembered.
- Sort nearby places and bring the categories you pick to the top, each place with its rating and estimated walk.
- Open the map in fullscreen and follow non-transport amenities into Google Maps.
- See walking times and car reliance, and open CBD travel, terrain, and community rent when you want them.
- Copy a result's link to share it, print it, and read a plain-language page on how the score works.
- See direct distance plus weekday 8am driving time (with typical traffic, avoiding tolls, and the toll-road time when quicker) and public-transport time to Melbourne CBD, each opening the trip in Google Maps.
- Check how hilly the area is (average and steepest slopes within 1.5 km), useful if hills matter for your car, bike, or walks.
- See like-for-like community rent medians and, when signed in, contribute a known weekly rent.
- When signed in, ask a grounded AI analyst what the displayed score and nearby amenities could mean for day-to-day renting. It can look up CBD travel, terrain, and community rent when a question needs them, and shows what it checked.
- Use a persistent light or dark theme.
- Create an account to keep recent searches, save locations, compare two results under one mobility profile and score preset, and ask AI-assisted comparison questions.

## Current Scope

This is a working prototype, not an official property rating or valuation service. Amenity distances are straight-line estimates; CBD driving and public-transport times are rounded Google estimates for a weekday 8 am departure, with typical traffic for driving. Both can vary from an actual trip. The car-owner profile uses the same priorities as the no-car profile with more tolerance for distance, so it cannot lower the displayed category or overall scores.

Community rent figures are user-reported evidence, not scraped market data or an official valuation. AI questions require sign-in and are screened for harmful or unrelated content. Answers are grounded in the score, nearby amenities, derived indicators, and the app's own CBD-travel, terrain, and rent lookups; they do not perform web research. Population, school, safety, and planning datasets are not currently included.

## Run Locally

Use Node.js 22 (recorded in `.nvmrc`). The recommended setup uses a separate Development configuration in the linked Vercel project.

```bash
git clone https://github.com/vivalavidax123/Your_Renting_Helper.git
cd Your_Renting_Helper
npm install
npx vercel@latest link
npx vercel@latest env pull .env.local --environment=development
npx vercel@latest env run -- npm run db:migrate:deploy
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The Vercel pull overwrites `.env.local`. Keep any manually managed local overrides in `.env.development.local`, and never commit credentials.

The AI Location Analyst requires `OPENAI_API_KEY` and `OPENAI_MODEL`. For local development, add them to `.env.development.local`; configure the same server-only variables in the deployment environment before publishing the feature.

Detailed environment, database, deployment, architecture, scoring, and maintenance notes are in [dev_notes.md](./dev_notes.md).

## Run with Docker

Docker Compose provides the application and a local PostgreSQL database.

```bash
cp .env.docker.example .env.docker
# Fill in the required values in .env.docker
docker compose --env-file .env.docker up --build
```

The application will be available at [http://localhost:3000](http://localhost:3000). Database data persists in the `db-data` volume. Rebuild the image after changing `NEXT_PUBLIC_MAPS_API_KEY` because browser environment values are included at build time.

## Useful Commands

| Command                     | Purpose                                       |
| --------------------------- | --------------------------------------------- |
| `npm run dev`               | Start local development                       |
| `npm run format`            | Format supported files                        |
| `npm run format:check`      | Check formatting without rewriting files      |
| `npm run lint`              | Run ESLint                                    |
| `npm run typecheck`         | Type-check the project                        |
| `npm run test`              | Run the test suite                            |
| `npm run eval`              | Grade the AI analyst and renting-rules search |
| `npm run ingest:renting`    | Rebuild the renting-rules search data         |
| `npm run build`             | Create a production build                     |
| `npm run check`             | Run formatting, lint, types, tests, and build |
| `npm run db:migrate`        | Create and apply a development migration      |
| `npm run db:migrate:deploy` | Apply committed migrations                    |
| `npm run db:studio`         | Open Prisma Studio                            |

## Data Sources

Renting guidance in `knowledge/renting/` is adapted from Consumer Affairs Victoria:
© State of Victoria (Consumer Affairs Victoria), used under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Disclaimer

The project is intended for experimentation and rental-location comparison. Scores are indicative only and do not guarantee rental quality, safety, affordability, or suitability.
