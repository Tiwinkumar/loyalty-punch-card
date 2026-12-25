# Loyalty punch card

A demo website for food shops: digital menu and loyalty punch card. It starts with one sample shop and is structured so more shops can be added.

## Screens

- **Menu**: categories, search, veg filter, prices in ₹, sold-out items
- **My card**: join with a mobile number, see punches, show a personal QR
- **Staff**: scan the customer's QR or type their registered mobile number, then add a punch, give the reward or undo
- **Owner**: edit prices and items, set the reward rule, see recent activity

## Run it

```bash
python3 -m http.server 8765
```

Open http://localhost:8765. Live camera scanning needs `localhost` or HTTPS.

## Add a shop

Shop details live in the `SHOPS` object in `index.html`. The `SHOP` constant selects which one is shown.

## Demo limits

The shop, customers and prices are made up. Data is saved only in the browser, so devices do not share it. There is no staff or owner login and no OTP check, so do not use it with real customers yet.

## Planned

1. Online database, OTP and staff logins, table QR for the menu
2. Reward points, birthday rewards, WhatsApp offers, reports
3. Online ordering and payment
