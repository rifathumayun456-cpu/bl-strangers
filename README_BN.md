# BL STRANGERS — Cloudflare Backend Starter

এই প্যাকেজটি আপনার আগের BL STRANGERS ডিজাইন রেখে Supabase-নির্ভর কোড সরিয়ে Cloudflare Workers + D1 + Durable Objects-এ স্থানান্তরের জন্য তৈরি। এটি একটি **প্রাথমিক MVP / পরীক্ষামূলক ভিত্তি**, ১,০০০–২,০০০ concurrent users-এর production-ready বা load-tested সিস্টেম নয়।

## এই প্যাকেজে কী আছে
- `src/worker.js`: API, temporary guest token, matching WebSocket ও chat-room Durable Objects
- `wrangler.jsonc`: Worker, D1 ও Durable Objects binding configuration
- `database/schema.sql`: D1 tables এবং sample academic sessions
- `public/`: আগের homepage ও chat design, Cloudflare API-তে যুক্ত করা frontend

## গুরুত্বপূর্ণ সীমাবদ্ধতা
- কলেজের বিভাগগুলোর আসল তালিকা দেওয়া হয়নি; তাই কোনো বিভাগ বানিয়ে যোগ করা হয়নি। D1-এ verified department rows যোগ না করা পর্যন্ত Department dropdown খালি থাকবে।
- Matching বর্তমানে একই Academic Session-এর মধ্যে কাজ করে।
- Chat message live WebSocket-এ যায়; স্থায়ী message history রাখা হয় না। Room eviction/connection loss হলে chat শেষ হতে পারে।
- Block UI, admin moderation dashboard, CAPTCHA/Turnstile, abuse rate-limits, durable queue recovery, automatic cleanup, privacy/retention workflow এখনও সম্পূর্ণ নয়।
- এই MVP-কে ১,০০০–২,০০০ concurrent users-এর জন্য প্রকাশের আগে load/security testing এবং limits review বাধ্যতামূলক। Cloudflare Free quotas এ লক্ষ্য নিশ্চিত করে না।

## Deploy করতে যা লাগবে
Cloudflare account, Node.js/npm সহ কম্পিউটার (প্রস্তাবিত) অথবা GitHub-connected deployment workflow। শুধু মোবাইলের dashboard editor-এ এই multi-file project সম্পূর্ণ deploy করা নির্ভরযোগ্য নয়।

### 1. D1 database ID বসান
Cloudflare Dashboard → Storage & databases → D1 → `bl-strangers-db` খুলুন। Database UUID/ID কপি করুন। আপনার দেওয়া Database ID ইতিমধ্যে `wrangler.jsonc`-এ বসানো আছে। Database name `bl-strangers-db` এবং Worker name `bl-strangers-api` ঠিক রাখুন।

### 2. Worker ও Durable Objects deploy
Project folder-এ terminal খুলে চালান:

```bash
npm install
npx wrangler login
npx wrangler deploy
```

প্রথমবার Durable Objects SQLite migration deploy হবে। Dashboard-এ migration error এলে থামুন; error ঠিক না করে বারবার deploy করবেন না।

### 3. D1 schema চালান

```bash
npx wrangler d1 execute bl-strangers-db --remote --file=database/schema.sql
```

### 4. কলেজের প্রকৃত বিভাগ যোগ করুন
D1 Console-এ প্রতিটি verified বিভাগ একবার করে যোগ করুন। উদাহরণ (শুধু বাস্তবে থাকা বিভাগের নাম/ID ব্যবহার করবেন):

```sql
INSERT INTO departments(id, name) VALUES ('management', 'Management');
```

Academic session-এর sample rows `schema.sql`-এ আছে। এগুলো কলেজের বর্তমান সেশনের সঙ্গে মিলিয়ে নিন।

### 5. Frontend API URL বসান
Deploy output-এ পাওয়া Worker URL কপি করুন। `public/js/config.js`-এ:

```js
window.BL_CONFIG = { API_BASE: "https://YOUR-WORKER.workers.dev" };
```

`YOUR-WORKER`-এর জায়গায় আপনার আসল URL দিন।

### 6. Frontend publish
`public/` ফোল্ডারের ভেতরের ফাইলগুলো আপনার বর্তমান website document root (`htdocs`) বা Cloudflare Pages project-এ publish করুন। পুরোনো ফাইল overwrite করার আগে backup রাখুন। `public/`-এর ভেতরের ফাইলগুলোই website root হবে; `public` নামের folder website root হিসেবে publish করবেন না, তার ভেতরের contents publish করবেন।

### 7. Health check
Browser-এ `https://YOUR-WORKER.workers.dev/health` খুলুন। `database: "connected"` এলে Worker-D1 binding কাজ করছে।

## Security note
- `wrangler.jsonc`-এ D1 ID secret নয়, কিন্তু Worker secret/API credentials কখনো frontend-এ রাখবেন না।
- Guest token browser sessionStorage-এ থাকে এবং ২৪ ঘণ্টায় expire হয়।
- Anonymous chat মানে সম্পূর্ণ অদৃশ্যতা বা end-to-end encryption নয়।
- Public launch-এর আগে CORS origin, rate limiting, Turnstile, block/report/admin workflow এবং data retention policy সম্পূর্ণ করতে হবে।
