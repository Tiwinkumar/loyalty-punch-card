# Loyalty punch card

A website for food shops: digital menu and loyalty punch card with a shared database. It starts with one sample shop and is built to hold many.

## Screens

- **Menu**: categories, search, veg filter, prices in ₹, sold-out items
- **My card**: customers join with a mobile number and a 4 digit PIN, see punches and show a personal QR
- **Staff** (login): scan the QR or type the mobile number, add a punch, give the reward, undo today's mistakes, reset a PIN
- **Owner** (login): menu, prices, reward rule, team and activity

`demo.html` is the older demo. It has no database.

- Want one for your own shop? Follow [SETUP.md](SETUP.md)
- How the code works, with test logins: [DOCUMENTATION.md](DOCUMENTATION.md)

## Files

- `index.html`, `style.css`, `app.js`: the website
- `config.js`: Supabase project URL and publishable key. Never put a secret key here.
- `supabase/migrations`: tables, access rules and functions. `supabase/seed.sql`: sample shop
- `tests`: database rule tests and a local test site

## Test it

```bash
npm install
```

```bash
npm test
```

```bash
npm run dev
```

The last one opens a test site on http://localhost:8765 with dummy users. Its data resets on every start.

## Set up a Supabase project

1. Run the migration, then the seed, in the SQL editor.
2. Create the logins under Authentication, Users. The username `admin` of shop `davara` is `admin@davara.invalid`.
3. Make the first owner. Owners add staff from the Owner screen.

```sql
insert into app.members(user_id, shop_id, role, name)
select id, 'davara', 'owner', 'Admin' from auth.users where email = 'admin@davara.invalid';
```

4. Put the project URL and publishable key in `config.js`.

A shop is a row in `app.shops`. Open another shop with `?shop=its-id`.

## Not built yet

SMS OTP, reward points, WhatsApp offers, online ordering and payment.
