# Batangas Jeepney Simulator: Phase 1 design

Approved in conversation on 2026-12-23.

## Intent

A playable, stylized 3D jeepney driving game in the browser, set on real Batangas roads.
Assumed audience (our reading, not confirmed): people who know these routes and should recognise them.

## Goals

- Main menu with every item from the brief. Start Game, Free Drive, Route Selection and Settings work; the rest are clearly marked as coming later.
- Drive the real Alangilan - Bayan corridor at 1:1 scale, in both directions.
- Real OSM road shapes and building outlines, dressed with stylized houses, shops, trees and streetlights, in daytime light with shadows.
- A temporary yellow jeepney that is recognisably a jeepney, with simple W/A/S/D driving.
- Chase camera (adjustable distance and height) and driver's seat camera.
- Driving display: speed, route name, next stop, mini-map.

- Plays on desktop (keyboard) and phones (on-screen buttons, portrait or landscape). Added on 2026-12-23 at the user's request.

## Non-goals for Phase 1

Passengers, fares, traffic, career, garage, weather, sound, Rapier vehicle physics, gears, fuel, and the final photo-based jeepney models.

## Anti-goals

- Straight lines between destinations, or invented roads.
- Presenting unverified routes or stops as official.
- A static scene that cannot be driven.

## Constraints

- React, TypeScript, Vite, Tailwind CSS, Three.js, React Three Fiber, Drei.
- Map data is converted ahead of time and shipped with the game; no map server is needed during play.
- "© OpenStreetMap contributors" is always visible in play and on the route screen (ODbL).
- Body colours: red for Rosario and Lipa, yellow for Balagtas and Alangilan.

## Map facts

| Route | OSM source | Status |
|---|---|---|
| Alangilan - Bayan | relation 5391188 (BP-01, yellow, round trip) | mapped, has breaks to patch |
| Balagtas - Bayan | relation 5267469 (BP-05, yellow, round trip) | mapped, has breaks to patch |
| Lipa - Batangas City | relations 6990972 / 10459010 (BN-02, red) | mapped both ways |
| Rosario - Batangas City | highway refs 435, 434 and 4 (no jeepney relation) | built, 19.5 km via Ibaan; exact streets and stops unconfirmed |

## Approaches considered

1. **Full-length 1:1 world, loaded in sections (chosen by the user).** Most faithful. Long routes take real time, and may later offer shorter segments.
2. **Shortened distances.** Quicker trips, but roads stop matching the real map.

## Left to the builder

Chunk size, file formats, state library, driving model constants, art details, and how road breaks are patched, provided any patched section follows real roads and is recorded in the data.

## Added after approval (2026-12-23)

- **Jeepney look:** follows the reference picture the user supplied (short body, large header sign, black roof, side spare tire, chrome bull bar). The Alangilan jeepney stays yellow with red accents. Lettering is our own.
- **Real establishments:** named shops, malls, banks and food places come from OpenStreetMap (`data/osm-raw/places.json`). Each name goes on the mapped building it falls in, or the nearest one within 20 m. Large stores also get a roadside board. Places that are not mapped are left out.
- **Signs:** plain lettering in brand-like colors, no copied logos.
- **Passengers and fares:** route trips only, not Free Drive. Rules are in `src/game/passengers/service.ts`, the 3D people in `People.tsx`, and all fare amounts in `data/fares.json`. Savings are kept in IndexedDB. Fuel and maintenance rates are game values, and no local fare matrix was found.

- **Traffic:** seven vehicle types follow the mapped roads, obey signals and give way (`src/game/traffic/`). Signals and crossings come from OpenStreetMap; signal timing is a game value. Settings offers Off, Light, Normal and Heavy.
- **People:** semi-realistic faces, hands and clothes, with a simpler version at a distance (`personModel.ts`).
- **Money:** fares use drawn Philippine peso bills and coins (`Money.tsx`), marked PANG-LARO, with local views instead of the real portraits.
- **Phones:** landscape only. Upright phones see a "Rotate your phone" screen and the game waits.
- **Mirrors:** two side mirrors and an inside passenger mirror show live views, one refreshed per frame (`Mirrors.tsx`). They are on the jeepney and in a strip at the top of the screen (M or Settings hides the strip).
- **Career mode:** a make-believe application (profile, licence check, road-safety quiz, driving test on a real 270 m stretch), then graded trips, five levels, missions, achievements and unlockable jeepney accents. The body stays yellow. Rules are in `src/game/career/`, saved in IndexedDB. Speed limits (60 km/h main roads, 40 side roads) are game values, not official limits.
- **Sound:** every sound is generated in code (`src/game/audio/synth.ts`) and played with the browser's Web Audio, so there are no audio files or licences. Howler was not needed because it plays files. The engine has five simulated gears for sound only. H is the horn, Q and R are turn signals.
- **Balagtas – Bayan route:** both directions from OpenStreetMap relation 5267469 (BP-05), ending at the New Market. It opens in Career Mode at Regular Driver. The map calls the end the New Market; "North Bayan" is the brief's name and still needs confirming.
- **Gears and tilt:** `Gearbox` has manual gears (R, N, 1–5) with an automatic clutch, stalling and refused shifts; automatic stays as a setting. Phones steer by tilt when the page is served over https (`npm run phone:tilt`, port 4175, uses a self-made certificate; `npm run phone`, port 4174, is plain http), otherwise by arrow buttons.
- **Weather and night:** one `Climate` (`src/game/environment/climate.ts`) sets the sky, light, fog, wet roads, lamps and grip. "Changing" passes one game hour per minute and changes the weather every 2 to 4.5 minutes of driving; Settings can hold one time or weather. Wet roads cut grip by 20%. Headlights are automatic, with L or the Lights button to override. Street lamps and other vehicles' beams are glowing shapes, not real lights, to stay fast on phones.
- **Steering choice:** phones choose Tilt or Arrow buttons in Settings or on the Pause screen (`SteeringChoice.tsx`).
- **Garage:** its own 3D room (`src/game/garage/`), with the driving scene paused behind it. Each of the five jeepneys keeps its own name, trim, side art, ornament, rims, seats, sign color, windshield sign and extras. Choices and unlock levels are in `src/game/vehicles/custom.ts`. The body color always comes from the route, and the destination signs always show the real route.
- **Engines:** five engines in `src/game/vehicles/engines.ts`, bought in order with savings from trips (₱400 to ₱4,500, game values). Each adds pulling power, a little top speed and better fuel use. One engine serves every jeepney and is saved with the wallet, so paying and fitting happen together.
- **Lipa and Rosario routes:** red jeepneys, both directions, set up in `data/routes/lipa-batangas.json` and `data/routes/rosario-batangas.json`. Lipa follows OpenStreetMap relations 6990972 and 10459010 (29.5 km to the city, passing through Bayan as mapped, and 23.2 km back). No mapped jeepney path was found for Rosario, so it follows the national highway through Ibaan, and the route screen says its streets and stops are not confirmed. To correct a route, edit its file and run the map builder. In Career, Rosario opens at Experienced Driver and Lipa at Professional Driver.
- **Bigger map:** the city plus a strip 380 m each side of the long routes (`CORRIDOR` in `scripts/build-map.ts`), in 1143 sections. The jeepney stops at the end of the built sections, and plain grass covers the ground beyond them.
- **Long trips:** passengers ride at most seven stops, career points grow with distance, and "On schedule" means an average of 25 km/h.
- **Asked for later:** online play with driver and passenger accounts, real people riding alongside bots, and a driver who can leave the jeepney and walk around.
- **Also asked for later:** a newbie start, where the player works a job first (food court or other) and saves up for a motorcycle for Angkas rides or a jeepney for trips. Jobs come first, Angkas after that.
- **Google sign-in and online saves:** optional. Supabase Auth signs the player in with Google, and one row per player in `public.saves` holds career and wallet (`supabase/migrations/`). Row rules let players reach only their own row, and guests cannot reach the table. The browser copy stays the working copy and `src/stores/account.ts` sends changes a few seconds later. When both sides have different progress, the player chooses. Money is still counted in the browser, so online play with other people will need server checks.
- **Hosting:** Vercel, with security headers in `vercel.json`. `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set there; without them the sign-in button is hidden.
