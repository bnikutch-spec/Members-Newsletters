# BNI Kutch Newsletter: Setup Guide

You do this once. It costs nothing and needs no coding, only copy and paste.

For the same steps **with pictures**, open **HOW-TO-USE.pdf**. For the website, the member portal, the directory, the marketplace and Give & Ask, read **PLATFORM-GUIDE.md**.

## What you get

| Page | Link | Who uses it |
|---|---|---|
| **Region website** | your Web app link | anyone: chapters, contact, members' businesses, newsletters |
| **Newsletters** | the same link with `?page=news` | members read the published newsletters |
| **Member portal** | the same link with `?page=portal` | members sign in with a code emailed to them, no password |
| **Admin panel** | the same link with `?page=admin` | you write, edit, publish and send, with a password |

**You need**
- The Google account the app should come from (a separate one such as a "BNI Kutch" Gmail keeps things tidy).
- Five files from the `apps-script` folder: **Code.gs**, **Index.html** (admin panel), **Home.html** (newsletters), **Site.html** (website) and **Portal.html** (member portal). Download them and open them with **Notepad**, so that you copy the code and not the rendered page.

The `preview` folder is only for the practice preview. Do not paste it into Google.

## Part 1: Set it up (once)

1. Sign in to Google, go to **sheets.new** and name the sheet `BNI Kutch Newsletter`. This sheet will hold your member list.
2. In the sheet menu, click **Extensions → Apps Script**.
3. You will see a file called `Code.gs`. Delete everything in it, then paste in everything from your **Code.gs**.
4. Click **+** next to *Files*, choose **HTML** and name it exactly `Index`. Delete what is in it, then paste in everything from **Index.html** (in Notepad: Ctrl+A, then Ctrl+C).
5. Add a second HTML file the same way, name it exactly `Home`, and paste in everything from **Home.html**.
   Add two more the same way: `Site` (from **Site.html**) and `Portal` (from **Portal.html**). The four names must be exactly `Index`, `Home`, `Site` and `Portal`.
6. Click the **Save** icon. In the drop-down next to *Run*, choose **setup**, then click **Run**.
7. Google asks for permission. Choose your account (if you see tick boxes, choose **Select all**). If you see *"Google hasn't verified this app"*, click **Advanced → Go to … (unsafe) → Allow**. The warning appears because this is your own private script and not a published app.
8. **Write down the admin password** shown in the Execution log at the bottom: `YOUR ADMIN PASSWORD: bni-…`
9. Click **Deploy → New deployment**. Click the gear icon and choose **Web app**, then set:
   - Execute as: **Me**
   - Who has access: **Anyone** (members can then read without a Google sign-in; the admin panel stays locked with your password)
10. Click **Deploy** and copy the **Web app URL**. That is the members' home page. Add `?page=admin` to the end to open your admin panel, and bookmark it.

If **Anyone** is not offered, your Google Workspace blocks it. Use a free Gmail account or ask the Workspace administrator.

### Already set up the earlier version?

1. In Apps Script, paste the new **Code.gs** and **Index.html** over the old ones, add the **Home**, **Site** and **Portal** files (step 5) and click **Save**.
2. Choose **setup** and click **Run** once (allow access if Google asks again). Write down the admin password from the log.
3. Click **Deploy → Manage deployments → ✏️**, choose **Version: New version** and **Who has access: Anyone**, then **Deploy**. If access cannot be changed there, use **Deploy → New deployment** instead, which gives you a new link.

Your members and history stay as they are.

## Part 2: Your admin panel

Open your link with `?page=admin` and type the password.

1. Go to the **Home page** tab and change the password to one of your own (8 characters or more).
2. Copy the **Link for members** and share it, for example on your WhatsApp groups.

| To do this | Do this |
|---|---|
| Show a newsletter to members without emailing | Compose → **Publish** |
| Email it and show it on the home page | **Send to all members**, keep *"Also show it on the members' home page"* ticked |
| Correct a published newsletter | Home page tab → **Edit** → change → **Publish** |
| Take one off the home page | Home page tab → **Remove** |
| See what members see | Home page tab → **Open home page** |
| Shut out old links | Home page tab → change the **Member code** → **Save**, then share the new link |
| Forgot the password | In the Google Sheet: **BNI Newsletter → New admin password** (reload the sheet if the menu is missing) |
| Write the website text and add chapters | **Website** tab |
| Let members into the portal, directory, marketplace and Give & Ask | Nothing to do: every member on the **Members** tab can sign in at `?page=portal` |
| Mark someone as leadership team | Members → **Edit** → tick “Leadership team” |

**About the member code.** It is inside the link for members and inside the "read online" link of each email. It is a light lock: anyone who is given the link can read. Leave it empty to let anyone read.

**About the password.** Five wrong tries lock sign-in for 15 minutes. A new admin password from the Sheet unlocks it at once.

## Part 3: Every time you send

1. **Members tab.** Copy the columns *Name, Email, Chapter, Category, Birthday* from Excel, with the heading row, paste them in and press **Import**. Birthday is optional (write `15-08` or `15 Aug`). Next time you only add or edit people.
2. **Compose tab.** Press **choose a template** (or keep the sample), type your text, add photos, move sections with ▲▼ and switch off any you do not need.
3. **Send test.** Open the test email on your phone and on a computer.
4. **Send to all members.** Pick everyone or one chapter, choose **Send now** or **Schedule for later**, tick the box and press the red button.

Every member gets a separate email with their own name. Nobody sees anyone else's address.

A scheduled newsletter goes out, and appears on the home page, at the time you chose (within about 10 minutes). Try one scheduled send to yourself before relying on it.

## More features

| Feature | Where to find it |
|---|---|
| Templates: monthly, Visitors' Day, festival greeting, announcement | Compose → **choose a template** |
| Photo gallery, thank you for closed business, birthdays list, RSVP button | Compose → sections |
| Automatic birthday emails, around 9 AM | Members → **Automatic birthday wishes** → switch on → **Save** |
| Edit a member | Members → **Edit** |
| Attach a file up to 3 MB (email only, not on the home page) | Compose → **Subject & sender** |
| Reuse an earlier newsletter | Sent → **Copy to editor** |
| Short WhatsApp version | **WhatsApp**, above the preview |
| PDF copy | **Print / PDF**, above the preview |

## Daily sending limit (set by Google)

| Account type | Members per day |
|---|---|
| Free Gmail (`@gmail.com`) | 100 |
| Google Workspace (paid business email) | 1,500 |

If your list is bigger than the limit, the app sends what it can and then sends the rest **by itself** over the next day or days. You can close the page. Test and birthday emails count towards the limit too.

## Good to know

- **Logo and colours.** The app uses BNI Red `#CF2030`, Granite Grey `#64666A`, Arial/Helvetica and the official BNI logo with "KUTCH" below it, following the BNI Brand Standards Manual. If your Executive Director has an official BNI Kutch logo file, upload it under *Headline, banner & logo*.
- **Your own website.** You can link to the home page from it, or show the home page inside one of its pages. The admin panel cannot be shown inside another website.
- **Unsubscribe.** If a member replies "Unsubscribe", turn off **Receives** next to their name.
- **Spam folder.** For the first issue, ask members to mark it "Not spam" and save your address.
- **Editing the list in the sheet.** You can also type in the `Members` tab directly. Keep the headings as they are; you may add columns of your own. Put `No` under *Active* to stop emails to someone.

## If something goes wrong

| What you see | What to do |
|---|---|
| *Script function not found: doGet* | Paste Code.gs again, save, then deploy a new version. |
| *No HTML file named Index* (or *Home*) | The two HTML files must be named exactly `Index` and `Home`. |
| *Too many wrong passwords* | Wait 15 minutes, or use **BNI Newsletter → New admin password** in the Sheet. |
| Home page asks for a code | Send members the link from the **Home page** tab; it has the code in it. |
| A grey line at the top says the app was created by a Google Apps Script user | Google adds it to web apps of this kind. It is normal. |
| *Sorry, unable to open the file* | You are signed in to several Google accounts. Open the link in a private window, or one signed in to a single account. |
| The link for members does not open | Copy the Web app URL from **Deploy → Manage deployments** into **Home page address** and save. |
| Page loads but shows an old version | **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. The link stays the same. |
| Print box does not open | Open the Web app link in its own browser tab, not inside the sheet. |
| A member's sign-in code never arrives | Check the address in their row, ask them to look in spam. A member must be on the Members tab to get a code. |
| The website shows old text | Reload after a few seconds. Changes are live as soon as you press **Save website**. |
| *Script function not found* on the website or portal | The HTML files must be named exactly `Site` and `Portal`. Paste them again and deploy a new version. |
