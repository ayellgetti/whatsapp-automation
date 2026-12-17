// Business knowledge for the bot, copied from https://eternitybanquet.com/custom/messages (English text).
// Re-run `pnpm --filter @crm/database db:seed` after editing; entries are matched by title.
export const knowledge: { title: string; category: string; content: string }[] = [
  { title: "Enquiry details to collect", category: "SALES", content:
`For a new enquiry, ask the customer for these 5 things in ONE message: 1) Name 2) Event Date 3) Event Type (Wedding / Birthday / Engagement / Baby Shower / Anniversary / Corporate Event / Other) 4) Guest Count 5) Event Slot: Morning (08:00 AM – 02:00 PM), Evening (04:00 PM – 10:00 PM) or Full Day (08:00 AM – 08:00 PM). Then say we will share the best package and quotation. Bookings are open; customers can call to schedule a venue visit and reserve the date.` },
  { title: "Contact and address", category: "VENUE", content:
`Address: Plot No. 93-A, 2nd Floor, Bank Of Baroda, Government Industrial Estate Ltd, Near Tulsi Vihar Veg Restaurant, Sector 1, Opp Hanuman Temple, Sahyadri Nagar, Kandivali, Charkop, Kandivali West, Mumbai 400067. Landmarks: near Tulsi Vihar (Sector 1, Charkop), opposite Hanuman Temple (Sahyadri Nagar), Golden Leaf Pure Veg Restaurant. Map: https://maps.app.goo.gl/HheP6zr9LLzHH3M56
Contacts: Akash Y 9930413300, Harshal J 9930143300. Website: https://eternitybanquet.com. Instagram: https://www.instagram.com/eternitybanquet` },
  { title: "Offer: flat 50% off", category: "PRICING", content:
`Limited period offer, valid till 31 December 2026: FLAT 50% OFF. Hall rent Rs 45,000 now Rs 22,500. Decoration Rs 25,000 now Rs 12,500. Total savings Rs 35,000. Minimum booking: 100 guests. Catering and parcel also served on order. Suitable for weddings, receptions, engagements, sangeet, mehendi, haldi, birthdays, anniversaries, retirement parties, naming ceremonies, baby showers, bridal showers, corporate events, society meetings and family functions.` },
  { title: "Package includes", category: "PRICING", content:
`Every booking includes: AC banquet hall (hall rent and electricity included); basic stage decoration, lighting and premium sofa; mic, music and sound system; seating arrangement; 2 changing rooms; 2 complimentary parking spaces; dedicated elevator access; separate dining hall (100 guests capacity).` },
  { title: "Catering packages", category: "MENU", content:
`When the customer asks about catering packages, food packages or what the food options are, send EXACTLY the text between the markers as your reply, character for character (keep every emoji, line break and the phone number; do not summarise, reformat, translate or add anything inside it). You may add one short line after it asking for any missing enquiry details.
---BEGIN---
🍽️ CATERING PACKAGES

🥉 BRONZE
🥤 1 Welcome drink | 🥟 1 Starter | 🍛 1 Main Course | 🫓 Puri | 🍚 Rice | 🥣 Dal | 🍨 Gulab Jamun

🥈 SILVER
🥤 1 Welcome drink | 🥟 1 Starter | 🍛 2 Main Courses | 🫓 Puri & Phulka | 🍚 Rice | 🥣 Dal | 🥨 Farsan | 🍨 Sweet / Ice Cream

🥇 GOLD
🥤 2 Welcome drinks | 🥟 2 Starters | 🍛 2 Main Courses | 🫓 2 Breads | 🍚 Rice | 🥣 Dal | 🥨 Farsan | 🍨 1 Sweet + 1 Ice Cream (or 2 Sweets / 2 Ice Creams)

🥡 WE ALSO SERVE CATERING & PARCEL ON ORDER

👥 MINIMUM BOOKING: 100 PAX REQUIRED

📞 CALL NOW: 9930413300 📍 Visit Our Banquet Today!
---END---
Per-plate prices are NOT listed here: do not quote them; say the team will share the quotation. Menu is fully customizable (mix and match items).` },
  { title: "Decoration photos and videos", category: "MENU", content:
`When the customer asks for decoration photos, decoration ideas or videos, reply with EXACTLY the text between the markers, line breaks and links unchanged, and do not use sendFiles for it.
---BEGIN---
For Decoration:
https://drive.google.com/drive/folders/1y2loiDxlNM4ai38pDwFGyy52XPCEr4E6?usp=sharing

For Video:
https://drive.google.com/drive/folders/1y2loiDxlNM4ai38pDwFGyy52XPCEr4E6?usp=sharing
---END---` },
  { title: "Menu, packages and photo links", category: "MENU", content:
`Veg menu PDF: https://eternitybanquet.com/Eternity-Menu.pdf
Menu catalog (all dishes, mix and match): https://eternitybanquet.com/menu-catalog
Packages: https://eternitybanquet.com/packages
Hall photos gallery: https://eternitybanquet.com/gallery
When a customer asks for photos, menu or packages, share these links.` },
  { title: "Optional decoration and entertainment prices", category: "PRICING", content:
`Theme decoration Rs 15,000. DJ and sound system Rs 6,000. Professional anchor Rs 3,500. Magic show Rs 3,500. Dry ice matka entry (6 pieces) Rs 3,600. Pyro sparkles (10 pieces) Rs 4,000. Smoke bubble entry Rs 3,000. Smoke machine entry Rs 4,000.` },
  { title: "Terms and conditions", category: "POLICY", content:
`Timings: Morning 08:00 AM – 02:00 PM, Evening 04:00 PM – 10:00 PM, Full Day 08:00 AM – 08:00 PM. 30 minutes grace time free; beyond that Rs 10,000 per extra hour (even 1 minute counts as a full hour), for hall or dining area.
Guests and payment: confirm guest count before the event; minimum 100 guests charged; extra guests at package rate; full payment before the event starts; free date change with 1 month notice.
Outside vendors: outside food, caterers and drinks only with written permission; inform us in advance of outside decorator (Rs 2,000) or DJ (Rs 1,000).
Extra charge items: centre aisle carpet, dining area carpeting, decorative urli, baby shower swing (jhula).
Not allowed: alcohol (charge up to Rs 50,000), crackers, fire, smoking in the hall, nails/tape/glue without permission, music past legal hours.
Damage, spitting and colour stains (haldi etc.) charged at actual cost. Valuables and parking at own risk. Only written proof counts for changes or claims. Breaking rules may stop the event with no refund.
Payment schedule: Rs 11,000 booking amount at booking; 50% of total 15 days before; 75% of total 7 days before.
Cancellation: 15 days or more before: 50% of paid amount returned; 7-14 days: 25% returned; less than 7 days: nothing returned.` },
  { title: "Venue visit and price talk", category: "SALES", content:
`Customers are welcome to visit the venue; ask for a convenient time. Venue visit and food tasting are available. On price worries: once the customer visits and confirms the booking with the token amount, the team gives the best possible price. Do not negotiate or promise discounts yourself: hand price negotiation to the team. Do not confirm a booking or date availability yourself; the team confirms dates.` },
  { title: "Referral and reviews", category: "SERVICES", content:
`Referral: on a successful booking through a referral, the referrer can earn Rs 1,000 or 1% of the booking value (as per the referral program). Google review link: https://g.page/r/CSaW2vyO4US5EBM/review` }
];
