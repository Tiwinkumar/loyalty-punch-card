# Set up your own menu and punch card website

Follow this guide to run your own copy for your own shop. You do not need to write code. You will copy files, paste a few blocks of SQL and edit one small file.

To learn how the code works, read [DOCUMENTATION.md](DOCUMENTATION.md).

## What you will have at the end

- A public website with your menu
- A punch card for each customer, with a QR
- A staff login to add punches and an owner login to manage everything
- Your own online database that only you control

## What you need

| Item | Used for | Cost |
|---|---|---|
| [GitHub](https://github.com) account | Keeps the files and hosts the website | Free for a public repository |
| [Supabase](https://supabase.com) account | Database and logins | Has a free plan. Check its current limits on their pricing page. |
| [Node.js](https://nodejs.org) | Only for testing on your computer | Free, optional |

## Choose your shop ID

Pick a short ID for your shop, using only small letters, numbers and hyphens, such as `blue-cup`. **This guide uses `my-shop`. Replace it with your ID everywhere you see it.** It must be exactly the same in the database, the logins and `config.js`.

## Step 1: Copy the project

1. Open https://github.com/Tiwinkumar/loyalty-punch-card and choose **Fork**.
2. Keep the repository public if you use GitHub's free plan, because free GitHub Pages needs that.

## Step 2: Create the database

1. In Supabase, create an organization on the Free plan, then a new project.
2. Choose the region closest to your customers. For India, that is South Asia (Mumbai).
3. Generate a database password and save it in a password manager. The website never needs it.
4. Leave **Enable Data API** on. Create the project and wait until it shows as healthy.

## Step 3: Create the tables

1. In Supabase, open **SQL Editor**.
2. Copy everything from [`supabase/migrations/001_loyalty.sql`](supabase/migrations/001_loyalty.sql), paste it and choose **Run**.
3. Supabase may warn about destructive operations, because some functions contain delete commands. In a new, empty project nothing is deleted, so continue.

Run this file only once per project. Skip `supabase/seed.sql`: it adds the sample coffee shop.

## Step 4: Add your shop

Change the text below to your own details, then run it in a new query. The menu sections are numbered from 0, so with the sections below, `0` is Drinks and `1` is Snacks.

```sql
insert into app.shops(id, name, tag, cats, goal, gift, daily_limit) values
 ('my-shop', 'My Shop Name', 'One line about your shop.', '{Drinks,Snacks}', 9, 'Coffee', 2);

insert into app.items(shop_id, name, price, cat, veg, descr) values
 ('my-shop', 'Coffee', 40, 0, true, 'Contains milk.'),
 ('my-shop', 'Egg puff', 35, 1, false, 'Contains egg and wheat.');
```

| Setting | Meaning | Allowed |
|---|---|---|
| `cats` | Menu sections. Put a name with spaces in double quotes: `{Coffee,"Tea and milk"}` | At least one |
| `goal` | Punches needed for a reward | 3 to 14 |
| `gift` | The free reward | Up to 40 characters |
| `daily_limit` | Most punches per customer per day | 1 to 10 |

Prices are whole rupees. To write an apostrophe inside SQL text, type it twice: `'Ravi''s Cafe'`. You can add the rest of the menu later on the Owner page.

If your shop is outside India, also set its time zone, because the daily limit depends on it:

```sql
update app.shops set tz = 'Asia/Dubai' where id = 'my-shop';
```

## Step 5: Create the shop logins

1. Open **Authentication**, **Users**, **Add user**, **Create new user**.
2. Email: `admin@my-shop.invalid`. Type a strong password, leave **Auto confirm user** on, and choose **Create user**.
3. Do the same for `staff@my-shop.invalid`, with a different password.

The `.invalid` ending is correct. Supabase needs an email format, and these addresses can never receive mail. On the website, people type only `admin` or `staff`.

**Do not use easy passwords such as the username followed by numbers.** The login page is public.

Now give both logins their roles:

```sql
insert into app.members(user_id, shop_id, role, name)
select id, 'my-shop', case split_part(email, '@', 1) when 'admin' then 'owner' else 'staff' end, initcap(split_part(email, '@', 1))
from auth.users where email in ('admin@my-shop.invalid', 'staff@my-shop.invalid')
on conflict do nothing;
```

Check them. You should see two rows, `owner` and `staff`:

```sql
select u.email, m.role, m.shop_id from app.members m join auth.users u on u.id = m.user_id;
```

Only you create logins, so it is safer to stop strangers from signing up. In **Authentication**, open the **Sign In / Providers** page and turn off new user sign-ups.

## Step 6: Connect the website

1. In Supabase, open **Project Settings**, **API Keys**, and copy the **publishable** key. It starts with `sb_publishable_`.
2. Find your project URL on the project's home page. It looks like `https://abcdefgh.supabase.co`.
3. In your GitHub copy, open `config.js`, choose the pencil, and change the three values:

```js
window.CONFIG = { url: 'https://YOUR-PROJECT.supabase.co', key: 'sb_publishable_YOUR_KEY', shop: 'my-shop' };
```

4. Choose **Commit changes**.

**Never put the secret key (`sb_secret_...`) or any password in this file or anywhere in the repository.** The publishable key is meant to be public. Change all three values: if you leave the old ones, your website will use the original shop's database.

## Step 7: Put it online

1. In your GitHub repository, open **Settings**, **Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then branch `main` and folder `/ (root)`. Save.
3. Wait a few minutes. Your website is at `https://YOUR-GITHUB-NAME.github.io/loyalty-punch-card/`.

## Step 8: Check that it works

| Do this | You should see |
|---|---|
| Open the website | Your shop name and menu |
| **My card**, **New card**, join with a made-up number that starts with 6, 7, 8 or 9 | An empty card with a QR |
| On another phone, add `#staff` to the address and sign in as `staff` | Staff counter, with no Owner tab |
| Scan the QR, or type the number, and add a punch | The punch shows on the first phone within a few seconds |
| Sign out, sign in as `admin`, open **Owner** | Dashboard, menu, rule and team |

Customers use the plain address, or the same address with `#card`. Staff use `#staff` and the owner uses `#owner`.

## Make it look like yours

- **Colours:** the first line of `style.css`. `--bg` is the background, `--sun` the main colour, `--deep` the top bar and `--btn` the buttons.
- **Cup drawings on the card:** the line that starts with `const cup` in `app.js`.
- **Picture on the menu page:** the `<svg>` in `index.html`.
- **Shop name, tagline or sections later:**

```sql
update app.shops set name = 'New Name', tag = 'New line', cats = '{Drinks,Snacks,Meals}' where id = 'my-shop';
```

Add new sections at the end of the list. Items point to a section by its number, so changing the order moves them.

## Add more shops

One database and one website can serve many shops. For each new shop, repeat steps 4 and 5 with a new ID. Open it by adding the ID to the address: `https://YOUR-SITE/?shop=second-shop`. Its logins end in `@second-shop.invalid`, and its staff cannot see or change any other shop.

## Reset a staff or owner password

Type the new password between the empty quote marks on the first line and run it. Then clear the box without saving the query. If it shows no rows, the password is shorter than 8 characters or the email is wrong.

```sql
with new as (select '' as password)
update auth.users u
set encrypted_password = extensions.crypt(new.password, extensions.gen_salt('bf', 10)), updated_at = now()
from new
where u.email = 'admin@my-shop.invalid' and length(new.password) >= 8
returning u.email, 'password changed' as result;
```

## Before real customers join

- Test the QR scan with a real phone camera.
- Add a privacy notice: what you store (name, mobile number, visits), why, and how to have it deleted. Check the privacy law where you live.
- To delete a customer who asks, run this. It also deletes their punches and cannot be undone:

```sql
delete from app.customers where shop_id = 'my-shop' and phone = '9000000000';
```

- Mobile numbers are not checked by OTP, and nothing limits how many cards one visitor can create. Add an OTP or a CAPTCHA before heavy use.
- Check how your Supabase plan handles backups and unused projects. Free projects can pause when nobody uses them.

## If something goes wrong

| What you see | What to check |
|---|---|
| "This shop was not found" | The shop ID in `config.js` is not the same as in step 4 |
| The menu could not load | The URL or key in `config.js`, and that the Supabase project is running |
| "Username or password is wrong" | The email in step 5 must end in `@` + your shop ID + `.invalid` |
| "This login has no access to this shop" | Run the roles query in step 5 again |
| Another shop's menu appears | `config.js` still has the original values |
| Old page still shows | Wait a few minutes, then refresh |
| Camera does not open | Allow the camera in the browser, or use the mobile number |
| `schema "app" already exists` | Step 3 was already run. Continue with step 4. |
