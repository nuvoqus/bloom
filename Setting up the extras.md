# Setting up the extras

Bloom works without any of this, and everything in it is free to run. Paid extras are switched off and hidden.

## Spotify (free, needs your Premium account)
1. In Bloom, open **Now**, find **Music** and choose **Link Spotify**. Bloom shows the exact address you need.
2. Open https://developer.spotify.com/dashboard, sign in and choose **Create app**. Any name works.
3. Paste Bloom's address as the **Redirect URI**, tick **Web API** and **Web Playback SDK**, and save.
4. Copy the **Client ID** into Bloom and continue. Never copy the Client Secret; Bloom doesn't need it.

Do the last step once on each device. Music then plays inside Bloom. To hear it on another device instead, open Spotify there first, then choose it under **Play it on**. Spotify asks you to link again after about six months.

## Calendar (free)
In Bloom, open **My Life > the gear (Settings) > Calendar** and choose one. Do it once on each device.

**Apple** needs no setup in Vercel. At https://account.apple.com, open **Sign-In and Security > App-Specific Passwords** and make one called Bloom. Type it into Bloom with your Apple account email. Your Apple account needs two-factor authentication for this.

**Google** needs a free Google project first:
1. At https://console.cloud.google.com, make a project called Bloom, search for **Google Calendar API** and choose **Enable**.
2. Open **Google Auth Platform** and set it up. If it offers **Personal** as the kind of user, choose that: it works for your own account only, and the link lasts. With **External** left in testing, Google ends the link every 7 days.
3. Under **Clients**, create one of type **Web application**. As the **Authorized redirect URI**, add Bloom's address with a slash at the end: `https://bloom-adhd-os.vercel.app/`
4. In Vercel, open **Settings > Environment Variables** and add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` with the two values Google shows. Then redeploy.

**Outlook** needs a free Microsoft app registration:
1. At https://entra.microsoft.com, open **App registrations > New registration**. Choose accounts in any organization **and personal Microsoft accounts**. As the redirect address, choose **Web** (not single-page) and add `https://bloom-adhd-os.vercel.app/`
2. Under **Certificates & secrets**, make a client secret and copy its **Value**. It runs out on the date you pick, so note that date.
3. In Vercel, add `MICROSOFT_CLIENT_ID` (the Application ID) and `MICROSOFT_CLIENT_SECRET`, then redeploy.

Put the secrets only in Vercel, never in Bloom, a file here or a chat. Before other people can link Google in a public Bloom, Google has to review the app.

## Paid extras (off; skip this unless you change your mind)
| Extra | Company | Cost on 30 December 2026 |
|---|---|---|
| Voice notes to text | OpenAI | $0.0045 a minute, so about $0.27 for an hour of talking |
| Smarter typing help | Anthropic (Claude) | $0.10 per million tokens (word pieces) read and $0.50 per million written: well under $0.0002 a suggestion |

1. For voice: make a key at https://platform.openai.com/api-keys. For typing: make one at https://platform.claude.com. Both need credit on the account. Set a low monthly limit there.
2. In Vercel, open your Bloom project, then **Settings > Environment Variables**, and add:
   - `BLOOM_PASSCODE`: a passcode you make up, 12 characters or more, letters and numbers. It stops strangers spending your credit.
   - `OPENAI_API_KEY`: for voice notes.
   - `ANTHROPIC_API_KEY`: for typing help.
3. Open **Deployments**, then redeploy the latest one so it picks them up.
4. In Bloom, open **My Life > the gear (Settings)**, switch on Voice notes, choose **Use my own paid keys**, then type your passcode.

Never put a key in Bloom itself, in a file here or in a chat. Your recordings then go to OpenAI and the line you are typing goes to Anthropic, only for these two jobs.
