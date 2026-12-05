# Domain Availability, Registrar Comparison, Hosting Plan Eligibility & Purchase Approval Checklist

> **STOP — APPROVAL REQUIRED BEFORE ANY PURCHASE OR PAID SUBSCRIPTION**
> No domain has been purchased and no paid hosting plan has been activated. Founder approval is required for the exact domain name, registrar, hosting tier, initial charge, and any recurring billing before proceeding.

## 1. Verified Live Domain Availability (Rechecked December 4, 2026)

Queried directly against authoritative Verisign / Google / RDAP registries and DNS (initial check Dec 3, 2026; re-verified `bvilderlabs.com` on **December 4, 2026**):

| Domain | Live Registry Verification | DNS Status | Availability | Priority |
|---|---|---|---|---|
| **`bvilderlabs.com`** *(Preferred)* | Verisign RDAP HTTP `404` (Dec 4, 2026) | No A/NS records | **Available** | **1 — Primary Recommendation** |
| `thebvilderlabs.com` | Verisign RDAP HTTP `404` | No A/NS records | **Available** | 2 — Optional defensive alias |
| `bvilderlabs.dev` | Google Registry RDAP HTTP `404` | No A/NS records | **Available** | 3 — Optional future docs/API domain |
| `bvilderlabs.ai` | `rdap.org` HTTP `404` | NXDOMAIN (`Status: 3`) | **Available** | 4 — Defer (2-yr min ~$160+) |

## 2. Registrar Comparison (December 2026 Pricing)

| Criterion | Cloudflare Registrar (**Recommended**) | Porkbun (**Strong Alternative**) | Namecheap |
|---|---|---|---|
| **`.com` First-Year Price** | **~$11.17 / yr** (wholesale + ICANN) | **~$11.08 – $11.81 / yr** | ~$12.08 promo (varies) |
| **`.com` Annual Renewal** | **~$11.17 / yr** (zero markup) | **~$11.08 – $11.81 / yr** (flat) | **~$19.98 / yr** |
| **WHOIS Privacy** | Free (redacted by default) | Free included | Free included |
| **DNS Management** | Fast Anycast DNS + free Email Routing (requires Cloudflare nameservers) | Free DNS + external nameservers allowed | Free DNS + external nameservers allowed |
| **Account Security** | Hardware keys (FIDO2/WebAuthn), TOTP 2FA | Hardware keys (WebAuthn), TOTP 2FA | TOTP / U2F 2FA |
| **Hidden Charges** | None | None | Renewal jump after promo |

## 3. Deployment Plan Commercial Eligibility Check (CRITICAL)

Before moving from staging evaluation to commercial studio production, verify hosting Terms of Service compliance:

| Hosting Option | Commercial Use Allowed? | Monthly Cost | Key Notes for BVILDER LABS |
|---|---|---|---|
| **Vercel Hobby** | ❌ **No** — strictly personal / non-commercial per Vercel ToS | **$0 / month** | Appropriate for **private pre-production staging & non-commercial evaluation only**. Hard-pauses at 100 GB transfer. |
| **Vercel Pro** | ✅ **Yes** — full commercial use | **$20 / seat / month** (includes $20 usage credit) | Required on Vercel once BVILDER LABS promotes commercial services, contracts, or revenue-generating products. Includes 1 TB transfer & Spend Management caps. |
| **Cloudflare Pages / Workers Free** | ✅ **Yes** — commercial use permitted under self-serve terms | **$0 / month** | Unlimited static bandwidth, 500 builds/mo, 100k function requests/day (requires OpenNext adapter for Next.js SSR routes). Good $0 commercial alternative if avoiding Vercel Pro. |

## 4. Founder Approval Checklist

Before any purchase or paid upgrade, please confirm:

- [ ] **Exact domain to purchase:** `bvilderlabs.com`
- [ ] **Preferred registrar:** Cloudflare Registrar (~$11.17/yr) or Porkbun (~$11.08–$11.81/yr)
- [ ] **Approved initial & annual renewal charge:** ~$11.17/yr (Cloudflare) or ~$11.08–$11.81/yr (Porkbun)
- [ ] **Hosting plan decision:**
  - Option A: Use **Vercel Hobby ($0/mo)** strictly for non-commercial preview/staging now, then upgrade to **Vercel Pro ($20/mo)** before commercial launch.
  - Option B: Approve **Vercel Pro ($20/mo)** for production immediately.
  - Option C: Migrate production deployment adapter to **Cloudflare Workers/Pages Free ($0/mo)** for zero recurring hosting cost under commercial use.
- [ ] **Optional Neon PostgreSQL (`DATABASE_URL`):** Confirm whether to attach Neon Free Tier ($0/mo) for `/api/contact` persistence now or defer.
