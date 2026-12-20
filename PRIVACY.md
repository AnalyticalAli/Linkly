# Privacy notes

Notes for writing Linkly's privacy policy: what leaves the phone, where it goes, and why.
Keep this in step with the code when any of it changes.

## Link addresses

| Who | What they get | Why | When |
| --- | --- | --- | --- |
| Our server (Supabase, `link-preview`) | The link's address, the app's anon key, and a random id made on the phone (`x-device-id`) | To build the preview card and check the link's safety. The device id only counts previews for the hourly limit; it isn't tied to the account. | Every link saved or typed into the save sheet |
| The linked site itself | A normal request for the page, from our server, not the phone | To read its title, picture and description | Same |
| **Google** (Web Risk API) | The link's final address (after short links are followed). No user id, email or device id. | To check it against Google's lists of malware, phishing and unwanted software | Same, at most once a day per address; then rechecked daily to monthly |
| **Cloudflare** (1.1.1.2 and 1.1.1.3 DNS over HTTPS) | Only the site's hostname, such as `example.com` | To learn whether the site is adult or malware | Same |
| Short-link services (bit.ly, t.co…) | A request for the short link, from our server | To see where it leads | When a short link is saved |

The "Check links for safety" setting (on by default) turns off the Google and Cloudflare lookups and any address being sent for them. Previews still go through our server.

Safety results are stored once per address in `link_checks`, shared by everyone who saved it, without anyone's id. The app asks for the latest results of its own links' addresses when it starts.

## Push notifications

When notifications are allowed, the phone's Expo push token and its time zone (such as `Europe/Berlin`) are stored with the account in `push_tokens`.
Notifications go through **Expo's push service**, then Apple (APNs) or Google (FCM). They carry the link's title or address, and any note on the reminder.
Signing out deletes the token; deleting the account deletes it with everything else.

## Settings that stay on the phone

"Hide adult links", "Check links for safety", recent searches and the device id are stored only on the phone.
