# MailCleaner (Gmail Cleaner & Unsubscriber SaaS)

MailCleaner is a fast, secure, and modern SaaS designed to clean up your Gmail inbox by grouping incoming emails by sender, identifying newsletter subscriptions using custom heuristics, allowing one-click unsubscribes, and trashing unwanted emails in bulk.

---

## 🚀 Key Features

1. **Secure Google OAuth Login**: Stateless cookie sessions using JWT tokens, requesting only required Gmail permissions (`gmail.modify`).
2. **Metadata-Only Scan**: Reads headers only (`From`, `Subject`, `Date`, `List-Unsubscribe`, etc.) for up to 5,000 emails. Never reads or stores the body of emails.
3. **Advanced Heuristics Engine**: Scores newsletters (0 to 100) using headers and label values.
4. **Token Encryption**: Google OAuth access and refresh tokens are encrypted on the server using **AES-256-GCM** before database storage.
5. **One-Click Unsubscribe**: Standard list-unsubscribe parsing (prefers HTTP/HTTPS POST/GET over Mailto).
6. **Bulk Gmail Trashing**: Deletes up to 1,000 emails per sender in a single optimized Gmail API batch modification call.
7. **"Keep" list**: Mark regular senders (e.g. tax services, banks, custom client emails) to exclude them from cleaning alerts.
8. **Chronological Action History**: Follow-up log of all actions taken (emails trashed, newsletters unsubscribed, senders marked to keep).
9. **Admin Panel**: Aggregated analytics dashboard (users, scans, active actions) for accounts flagged with the `'admin'` role.

---

## 🛠️ Tech Stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Lucide Icons
- **Database**: PostgreSQL (Prisma ORM)
- **Authentication**: Custom JWT Session + Google APIs client

---

## 📂 Project Architecture

```
├── app/                      # App Router pages and route controllers
│   ├── api/                  # Endpoints (auth, stats, senders, sync)
│   ├── dashboard/            # Dashboard page
│   ├── unsubscriber/         # Main interactive senders listing view
│   ├── history/              # Chronological actions journal
│   ├── onboarding/           # Onboarding & loading progress view
│   └── page.tsx              # Root session routing dispatcher
├── components/               # Shareable UI elements
├── services/                 # Backend business logic layer
│   ├── google/auth.ts        # Google OAuth flow and refreshes
│   ├── gmail/                # Mailbox listing, metadata fetching, sync, and batch trashing
│   └── unsubscribe/          # Automated HTTP list-unsubscribe execution
├── lib/                      # Helper instances & modules
│   ├── db.ts                 # Prisma Client instantiator
│   ├── crypto.ts             # AES-256-GCM token encryption
│   └── jwt.ts                # Cookie session management
├── prisma/                   # Prisma schemas & migrations
└── scripts/                  # Test scripts
```

---

## ⚙️ Local Development Setup

### 1. Pre-requisites
- **Node.js** v20+ / npm v10+
- **PostgreSQL** instance (local, Docker, or Supabase)

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Variables Configuration
Create a `.env` file in the root directory (you can copy `.env.example` as a starting point):
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/mailcleaner?schema=public"
AUTH_SECRET="your-32-character-secret-key"
TOKEN_ENCRYPTION_KEY="your-64-character-hexadecimal-key-for-aes"
GOOGLE_CLIENT_ID="your-google-oauth-client-id"
GOOGLE_CLIENT_SECRET="your-google-oauth-client-secret"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

> [!TIP]
> Generate a secure `AUTH_SECRET`: `openssl rand -base64 32`  
> Generate a secure `TOKEN_ENCRYPTION_KEY`: `openssl rand -hex 32`

### 4. Setting up Google Cloud Console OAuth
1. Go to [Google Cloud Console](https://console.cloud.google.com).
2. Create a project.
3. Enable the **Gmail API** (APIs & Services > Library > Search "Gmail API" > Enable).
4. Configure the **OAuth Consent Screen**:
   - User Type: **External**.
   - Scopes: Add `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`, and `.../auth/gmail.modify`.
   - **Test Users**: Add the specific Gmail account you will use to test the app locally.
5. Create **Credentials** > **OAuth Client ID**:
   - Application Type: **Web Application**.
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/callback`
6. Copy the Client ID and Client Secret into your `.env` file.

### 5. Initialize PostgreSQL Database
Deploy the Prisma schema to your database instance:
```bash
npx prisma db push
```

### 6. Run Heuristic Verification Tests
```bash
npm test
```

### 7. Run the Application Local Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to clean your mailbox!

---

## 🔒 Security & Privacy by Design

- **Restricted Scope**: We only request `gmail.modify`. This lets us read headers to build your local dashboard and move messages to Gmail's Trash folder. We **never** request full write/delete permissions (`gmail.mail.com`).
- **Encrypted Storage**: Credentials (`access_token` and `refresh_token`) are encrypted with AES-256-GCM. If database credentials are leaked, tokens cannot be decrypted without the server's `TOKEN_ENCRYPTION_KEY`.
- **Zero Body Storage**: Email bodies and attachments are never fetched or stored.
- **Strict Tenant Separation**: Database checks verify that any action query on messages or senders belongs exclusively to the session-authenticated user mailbox.

---

## 🗺️ Product Roadmap

- **V1 (Current)**: Gmail OAuth, metadata sync, heuristics newsletter detection, keep senders, bulk trash, unsubscribe HTTP urls, action history, and admin panel.
- **V1.1**: Senders list search, advanced tab-based filtering.
- **V1.2**: User settings and manual unsubscribe URL overrides.
- **V1.3**: Incremental sync using Gmail's `history.list` and webhooks.
- **V2**: Stripe integration (€30/year subscription) and custom automated rules.
