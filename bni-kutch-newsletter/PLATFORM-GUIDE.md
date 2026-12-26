# BNI Kutch: region platform and member portal

This is the second stage of the app. The newsletter admin panel is still here; on top of it there is now a **region website**, a **member portal** with password-free sign-in, a **members' directory**, a **marketplace** and a weekly **Give & Ask** board.

For installing it, read **Part 1** below. It takes about ten minutes.

## The four pages

| Page | Link | Who opens it |
|---|---|---|
| **Region website** | your Web app link | anyone, no sign-in |
| **Newsletters** | the same link with `?page=news` | members (with the member code, if you set one) |
| **Member portal** | the same link with `?page=portal` | members, with a code emailed to them |
| **Admin panel** | the same link with `?page=admin` | you, with the admin password |

The website is the front door now, so the old member link is not the newsletters any more: every link the app writes for you (emails, the "link for members") already points at `?page=news`.

## Part 1: Install or upgrade

### New install

1. Go to **sheets.new**, name it `BNI Kutch`, then **Extensions → Apps Script**.
2. Paste the four files into the script editor. The names must be exact:

| File in the folder | Name in Apps Script | Type |
|---|---|---|
| `Code.gs` | `Code.gs` | script |
| `Index.html` | `Index` | HTML |
| `Home.html` | `Home` | HTML |
| `Site.html` | `Site` | HTML |
| `Portal.html` | `Portal` | HTML |

   Open each file in Notepad on your computer first, select all, then paste; that way you copy the code and not the rendered page.
3. Click **Save**. Choose **setup** from the function list and press **Run**. Allow the permissions Google asks for, then write down the admin password shown in the log.
4. **Deploy → New deployment → Web app**, with *Execute as: Me* and *Who has access: Anyone*. Copy the link.

### Upgrading from the newsletter-only version

1. Paste the new `Code.gs` over the old one, paste the new `Index.html` over the old one, and add the two new files `Site` and `Portal`.
2. **Save**, run **setup** once, and write down the new admin password it shows.
3. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy.** The link stays the same. If you cannot set access there, use **Deploy → New deployment**.

Your members, sent history and published newsletters stay. New columns are added to the `Members` tab (Phone, Company, Website, About, Role, Directory) and ten new tabs appear for the features below.

## Part 2: Fill in the website

Open `?page=admin` and go to the **Website** tab.

- **What the site says**: name, motto, headline, intro, about (leave blank lines between paragraphs), a note for visitors.
- **Contact**: when and where you meet, email, phone, WhatsApp, social links.
- **Which sections show**: switch off anything you do not want (chapters, directory, events, newsletters, marketplace, contact).
- **Chapter meetings**: add each chapter with its day, time, venue and the chapter leader's email.

Nothing goes live until you press **Save website**. The member counts and business categories on the page are counted from your `Members` tab.

## Part 3: The member portal

Sign-in: the member types the email address BNI has for them, and we email a six-digit code that works for ten minutes and only once. No passwords to remember or reset.

Safety rules built in:

- Only people on the `Members` tab can sign in; anyone else gets the same "code sent" message, so nobody can probe who is on your list.
- Five wrong codes throw that code away; one address can ask for five codes an hour.
- A member who is switched off is signed out at once (a leader stays in).
- The public website never shows an email address or a phone number. The directory shows only members who ticked "show my business", and only to other signed-in members.

What a member can do today: see their chapter, their listing status, this week's board, the latest newsletters, the directory (with search), post and edit a Give or an Ask, publish or remove their marketplace listing, and keep their own phone, business name, website and about-text up to date.

## Part 4: What is built and what is next

| Feature | Status |
|---|---|
| 1. Region website | **Built.** Written from the Website tab; chapters, businesses and newsletters come from your data. |
| 2. Member portal, one login by code | **Built** as the shell: sign-in, home, directory, profile, and the modules below inside it. |
| 6. Marketplace | **Built (first version).** One listing per member, shown in the portal and on the website. |
| 8. Give & Ask | **Built (first version).** Weekly board, last four weeks, edit your own post. |
| 3. Ledger & Finance | Next. Renewals, chapter funds, bank statement matching, vouchers, GST invoices, online payments. Needs two answers from you (see below). |
| 4. Chapter visit reports | Next after that: visit form, chapter scores, analysis, PDF reports. |
| 5. Leadership dashboard | Comes with 4: chapter health, scoring and feedback for the leadership team. |
| 7. Trainings & events | Registrations, prepaid credits, invoices, coupon codes; online payment follows 3. |

Two decisions decide how 3, 5 and 7 are built:

1. **Online payments.** Razorpay is the usual choice in India (UPI, cards, netbanking). It needs an account and a key, and the money settles to your bank. Without it, the app can still record payments (cash, UPI reference, cheque) and match them to invoices.
2. **GST invoices.** A proper tax invoice needs your GSTIN, the tax rate (18% on most training and event fees), and the state code of the buyer. If you are not GST-registered, the app issues a plain receipt instead.

## Part 5: Daily use

- **Member joins**: add them on the **Members** tab. They can sign in as soon as their row exists.
- **Member leaves**: untick **Receives** (they stop getting emails) or delete the row (they lose portal access too).
- **Business changed**: the member edits it in the portal; you can override it in the member's row.
- **New chapter**: Website tab → Chapter meetings → fill the four boxes → **Add chapter**.
- **Website looks wrong**: the page caches for a few seconds; reload. If a section is missing, check **Which sections show**.
- **Member says the code never arrived**: check the address in their row, ask them to look in spam, and remember a free Gmail account can send 100 emails a day to people outside your own domain, codes included.

## What still has to be tested by you

I could test this against a stand-in for Google's services, and in a browser at desktop and phone sizes, but not on a real Google account. After you deploy:

1. Open the website on your phone.
2. Sign in to the portal with your own address (you need to be on the Members tab).
3. Post a Give, publish a listing, then look at the website again.
4. Send yourself one newsletter and check the "read online" link lands on `?page=news`.
