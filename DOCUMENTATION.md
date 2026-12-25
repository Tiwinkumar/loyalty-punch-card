# Loyalty punch card: full documentation

1. [What it does](#1-what-it-does)
2. [Test logins](#2-test-logins)
3. [Try it step by step](#3-try-it-step-by-step)
4. [How the parts fit together](#4-how-the-parts-fit-together)
5. [What each file does](#5-what-each-file-does)
6. [Database tables](#6-database-tables)
7. [Database functions](#7-database-functions)
8. [Rules the database enforces](#8-rules-the-database-enforces)
9. [Online setup](#9-online-setup)
10. [Common jobs](#10-common-jobs)
11. [Problems and fixes](#11-problems-and-fixes)
12. [Limits and next steps](#12-limits-and-next-steps)

## Current state (25 December 2026)

| Part | State |
|---|---|
| Online database (Supabase, Mumbai, free plan) | Ready: tables, access rules and sample menu are loaded |
| Online `staff` login | Created, with staff access |
| Online `admin` login | Created, with owner access |
| Public link, https://tiwinkumar.github.io/loyalty-punch-card/ | Shows the new website, connected to the online database |

## 1. What it does

| Who | How they sign in | What they can do |
|---|---|---|
| Visitor | No login | See the menu, search, filter veg items |
| Customer | Mobile number and a 4 digit PIN they choose | See punches and visits, show a personal QR |
| Staff | Username and password | Find a customer by QR or mobile number, add a punch, give the free reward, undo today's last action, reset a PIN |
| Owner (admin) | Username and password | Everything staff can do, plus menu, prices, sold out, reward rule, team, activity |

The sample rule is: buy 9, get a free filter coffee, with at most 2 punches per customer per day. The owner can change it.

## 2. Test logins

**These work only on the local test site (`npm run dev`).** They are dummy values, and the data resets on every start. They do not work on the online website.

### Shop logins

| Role | Username | Password | Name shown |
|---|---|---|---|
| Owner (admin) | `admin` | `owner-test-login` | Meena |
| Staff | `staff` | `staff-test-login` | Ravi |

### Sample customers

| Name | Mobile number | PIN | Punches at start |
|---|---|---|---|
| Anitha | `9000012301` | `1234` | 7 of 9 |
| Karthik | `9000012302` | `1234` | 9 of 9, reward ready |
| Priya | `9000012303` | `1234` | 2 of 9 |

### Online logins

The online usernames are also `admin` and `staff`. **Their passwords are not written here, and must never be.** This repository is public, so anyone could read them and change the shop. Keep them in a password manager, and do not reuse the test passwords above online.

## 3. Try it step by step

Needs [Node.js](https://nodejs.org). Install once:

```bash
npm install
```

Start the test site:

```bash
npm run dev
```

Open http://localhost:8765, then:

1. **Customer:** My card, I have a card, Anitha's number and PIN. Her card shows 7 punches and a QR.
2. **Staff:** open http://127.0.0.1:8765 in another tab. The browser treats this address as a second device. Choose Staff login at the bottom and sign in as `staff`.
3. Type `9000012301` and choose Add punch. Anitha's card updates within about 4 seconds.
4. Type `9000012302` and choose Give free reward. Karthik's card starts again at 0. Undo last brings it back.
5. **Owner:** sign out, sign in as `admin`, open Owner. Change a price and see it on the Menu.
6. **New customer:** My card, New card, with any made-up 10 digit number that starts with 6, 7, 8 or 9.

Run the automatic checks:

```bash
npm test
```

## 4. How the parts fit together

```text
Phone or computer                          Supabase (online)
index.html + style.css + app.js   ----->   functions in "public"   ----->   tables in "app"
config.js says which project               check who is calling             never reachable directly
```

- The website is plain HTML, CSS and JavaScript on GitHub Pages. There is no build step.
- The website never touches a table. It calls a small set of database functions, and each one checks who is asking.
- The local test site swaps Supabase for a real Postgres database in memory, with the same tables and functions.

## 5. What each file does

### Website

| File | What it does |
|---|---|
| `index.html` | The page: navigation, and the Menu, My card, Staff login, Staff counter and Owner sections, plus the QR scan window. Loads three pinned libraries: supabase-js (database and logins), qrcode-generator (draws the QR) and jsQR (reads the QR). |
| `style.css` | All colours, fonts and layout. The olive and cream palette is in the first line, so changing it there changes most of the site. The cup drawings have their colours in `app.js`. |
| `app.js` | All behaviour. See the next table. |
| `config.js` | The Supabase project URL, its publishable key and the default shop. All three are safe to be public. Never put a secret key here. |
| `demo.html` | The first demo, complete in one file. It has no database: data stays in that one browser. |

### Inside `app.js`

| Part | What it does |
|---|---|
| `rpc` | Calls one database function and turns problems into messages |
| `run` | Allows one change at a time, so a double tap cannot add two punches |
| `phone`, `email`, `username` | Clean up a typed number (+91 or a leading 0), and turn `admin` into the address Supabase stores and back |
| `drawMenu`, `drawCard`, `drawStaff`, `drawOwner` | Draw each screen |
| `loadShop`, `loadCard`, `loadRecent`, `loadDash` | Fetch data for each screen |
| `route` | Shows the right screen for the link, and sends people without access to the login |
| `auth` | Runs after sign in or sign out, and asks the database for the person's role |
| `act` | One entry per button, such as punch, free, undo and reset_pin |
| `lookup`, `found`, `read`, `tick` | Find a customer from a number, a camera scan or a photo of the QR |
| Last block | Starts the page, and refreshes an open card every 4 seconds |

### Database

| File | What it does |
|---|---|
| `supabase/migrations/001_loyalty.sql` | Creates every table, function and access rule. Run once per project. |
| `supabase/seed.sql` | Adds the sample shop, Davara Coffee House, and its 12 menu items |

### Tests and project files

| File | What it does |
|---|---|
| `tests/db.js` | Starts the in-memory database, loads the two SQL files, adds test users and calls functions as a chosen user |
| `tests/rules.test.js` | 8 automatic tests: access, joining, PIN lock, QR and number lookup, daily limit, reward, undo, PIN reset, owner actions |
| `tests/setup-guide.test.js` | Runs the SQL printed in `SETUP.md` to prove the guide works |
| `tests/dev-server.js` | The local test site, with the dummy logins and customers from section 2 |
| `package.json` | Project name and the `npm test` and `npm run dev` commands |
| `package-lock.json` | Exact version of the one development library, PGlite (Postgres in memory) |
| `.gitignore` | Files Git leaves out, such as `node_modules` |
| `README.md` | Short introduction |
| `DOCUMENTATION.md` | This file |
| `SETUP.md` | Step-by-step guide for someone who wants their own copy |

## 6. Database tables

All are in the private `app` schema.

| Table | One row is | Main columns |
|---|---|---|
| `shops` | A shop | `id`, `name`, `tag`, `cats` (menu sections), `goal`, `gift`, `daily_limit`, `tz` |
| `items` | A menu item | `shop_id`, `name`, `descr`, `price` in ₹, `cat` (section number from 0), `veg`, `sold_out` |
| `members` | A staff member or owner of a shop | `user_id`, `shop_id`, `role`, `name` |
| `customers` | A customer's card at one shop | `name`, `phone`, `pin_hash`, `punches`, `qr`, `locked_until`, `consent_at` |
| `sessions` | A device with a card open | `key_hash`, `customer_id` |
| `events` | A punch or reward | `kind`, `at`, `by_user`, `void_at` and `void_by` when undone |

PINs and device keys are stored only as hashes, so they cannot be read back.

## 7. Database functions

| Function | Who can use it | What it does |
|---|---|---|
| `get_shop` | Anyone | Shop details, rule and menu |
| `join_card` | Anyone | Makes a card, or sets a new PIN after a reset |
| `open_card` | Anyone with the number and PIN | Opens a card on a device |
| `my_card` | A device with an open card | Punches, QR and last 6 visits |
| `close_card` | A device with an open card | Signs that device out |
| `my_role` | Signed-in user | Their own role in a shop |
| `staff_find` | Staff, owner | One customer, by QR or full number |
| `staff_recent` | Staff, owner | Last 5 customers served today |
| `staff_act` | Staff, owner | `punch`, `free`, `undo` or `reset_pin` |
| `owner_dashboard` | Owner | Totals, team and last 15 actions |
| `owner_save_item`, `owner_remove_item` | Owner | Change the menu |
| `owner_save_rule` | Owner | Change punches needed, reward and daily limit |
| `owner_add_staff`, `owner_remove_staff` | Owner | Change the team |

## 8. Rules the database enforces

- Staff and owners can act only in their own shop.
- Customers cannot add punches, and visitors cannot look up customers.
- Staff see only the last 4 digits of a customer's number.
- 5 wrong PINs in a row lock a card for 15 minutes.
- A full card cannot take more punches until the reward is given.
- The daily limit follows the shop's own time zone (India by default).
- Undo works only for the latest action, and only on the same day. The record is kept and marked as undone.
- A PIN reset signs the customer out on every device and keeps their punches.
- The QR or the mobile number is enough for both punches and rewards. This was the owner's choice.

## 9. Online setup

1. In Supabase, open SQL Editor. Run `001_loyalty.sql`, then `seed.sql`.
2. Open Authentication, Users, Add user, Create new user. Create `admin@davara.invalid` and `staff@davara.invalid`, each with its own strong password. Supabase needs an email format; `.invalid` addresses can never receive mail. On the website, type only `admin` or `staff`.
   To check that both were saved, run this in SQL Editor. It should list two addresses:

```sql
select email from auth.users;
```

3. Give them their roles in SQL Editor:

```sql
insert into app.members(user_id, shop_id, role, name)
select id, 'davara', case split_part(email, '@', 1) when 'admin' then 'owner' else 'staff' end, initcap(split_part(email, '@', 1))
from auth.users where email in ('admin@davara.invalid', 'staff@davara.invalid')
on conflict do nothing;
```

4. Put the project URL and publishable key in `config.js`.
5. Push to the `main` branch. GitHub Pages updates the website, usually within a few minutes.

## 10. Common jobs

| Job | How |
|---|---|
| Change a price, item or reward | Owner screen |
| Add a staff member | Create their login in Supabase as `name@davara.invalid`, then add `name` in the Owner screen under Team |
| Remove a staff member | Owner screen, Team, Remove. Then delete their login in Supabase. |
| Customer forgot the PIN | Staff find them by number and choose Reset PIN. The customer then uses New card with the same number. |
| Change the shop name, tagline or menu sections | Edit the row in `app.shops` in Supabase |
| Add another shop | Add a row to `app.shops`, its items and its owner. Open it with `?shop=its-id`. Its usernames end in `@its-id.invalid`. |

## 11. Problems and fixes

| Problem | Fix |
|---|---|
| "This login has no access to this shop" | The login exists but has no role. Do step 3 of the online setup. |
| "Username or password is wrong" | Check the login exists in Supabase. Test passwords do not work online. |
| "Too many wrong tries" | Wait 15 minutes, or reset the PIN at the counter |
| Camera does not open | Allow it in the browser. It needs HTTPS or `localhost`. Or use a photo of the QR, or the number. |
| "Could not reach the shop" | Check the internet, and that the Supabase project is running. Free projects can pause when unused; restore them from the Supabase dashboard. |
| `npm run dev` says the port is in use | Another copy is already running on 8765. Close it first. |

## 12. Limits and next steps

- The mobile number is not verified, because there is no SMS OTP.
- Nothing limits how many cards one visitor can create. Add a CAPTCHA or OTP before heavy public use.
- The camera scan has been tested with QR pictures. Try it on a real phone before opening day.
- The shop, prices and reward are samples. Replace them with the real shop's details.
- Before real customers join, add a privacy notice that says what is stored and how to have it deleted.
- Planned later: reward points, birthday rewards, WhatsApp offers, then online ordering and payment.
