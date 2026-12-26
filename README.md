# BNI Kutch Newsletter and Member Platform

## Step-by-step: take the website and member features live

The live platform runs as a Google Apps Script web app. The `preview` folder is only a local demo; it does not publish your site or connect to Google Sheets.

### 1. Create the Google Sheet and Apps Script project

1. Sign in to the Google account that will own the platform, then create a spreadsheet at [sheets.new](https://sheets.new).
2. Open **Extensions → Apps Script**.
3. Add the files from [`bni-kutch-newsletter/apps-script`](./bni-kutch-newsletter/apps-script):
   - `Code.gs` as a script file.
   - `Index.html`, `Home.html`, `Site.html`, and `Portal.html` as HTML files named exactly `Index`, `Home`, `Site`, and `Portal`.
4. Save. Select the `setup` function and click **Run**. Approve Google's permission prompts. Copy the admin password from the execution log and keep it private.

### 2. Deploy the website

1. In Apps Script, select **Deploy → New deployment** and choose **Web app**.
2. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then deploy.
3. Copy the web app URL. It opens the public region website. The other pages use the same URL:
   - Website: the URL as-is
   - Newsletters: add `?page=news`
   - Member portal: add `?page=portal`
   - Admin panel: add `?page=admin`
4. Bookmark the admin URL. Sign in with the setup password, then change it in the admin **Home page** tab.

### 3. Add members

1. In the admin panel, open **Members** and import your list with the headings `Name`, `Email`, `Chapter`, `Category`, and optionally `Birthday`.
2. Check that email addresses and chapter names are correct. Members on this list can sign in to the portal; switch off or remove a member to revoke access.
3. To include someone in newsletter mailings, make sure their **Receives** setting is on.
4. Members can request a one-time sign-in code by email from `?page=portal`. They can update their own profile after signing in.

### 4. Set up the public website

1. In the admin panel, open **Website**.
2. Fill in the region name, motto, headline, introduction, about text, contact details, and social links.
3. Add each chapter's meeting day, time, venue, and leader contact.
4. Choose which website sections to show, then click **Save website**.
5. Open the public URL and check it on both a phone and a computer. The site uses the member list for counts and categories.

### 5. Turn on member-facing features

1. Share the `?page=portal` link with members and ask them to sign in using the email on their member record.
2. For the directory, members add their business details and opt in to **show my business**. The directory is only visible to signed-in members.
3. Members can create or update their marketplace listing and post or edit their own Give & Ask entries from the portal.
4. Review the public website's section settings in the admin **Website** tab if you want its supported public sections displayed.

### 6. Publish and send newsletters

1. In **Compose**, choose a template or write a newsletter. Preview it and send a test first.
2. Click **Publish** to make it available to readers, or **Send to all members** to email it. Keep the option to show it on the members' home page selected if you want it published there too.
3. Review the published issue under **Home page** and share the `?page=news` link with members.
4. For a scheduled send, test the schedule with your own address before relying on it. Google's daily sending limits apply.

### 7. Verify before sharing widely

- Open the website, newsletters, portal, and admin links in a private browser window.
- Confirm an unlisted email cannot sign in, a listed member receives a code, and a member who opted in appears in the directory.
- Test a Give or Ask post and a marketplace listing; confirm the member can edit or remove their own content.
- Publish a test newsletter and verify its online link opens the newsletter page.
- Check that public pages do not expose members' private contact details.

### What is live and what is not

The region website, newsletters, member sign-in, member directory, member profiles, marketplace (first version), and Give & Ask board (first version) are included. Ledger and finance, chapter visit reports, leadership dashboard, and trainings/events are described as future work in the [platform guide](./bni-kutch-newsletter/PLATFORM-GUIDE.md); deploying the current app will not make those features live.

For screenshots and detailed troubleshooting, see the [setup guide](./bni-kutch-newsletter/SETUP-GUIDE.md). For platform behavior and upgrade notes, see the [platform guide](./bni-kutch-newsletter/PLATFORM-GUIDE.md).