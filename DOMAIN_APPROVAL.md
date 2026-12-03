# Domain Availability, Registrar Comparison & Purchase Approval Checklist

> **STOP — APPROVAL REQUIRED BEFORE PURCHASE**
> No domain has been purchased or billed. Founder approval is required for the exact domain name, registrar, first-year cost, annual renewal cost, and any recurring billing before acquisition.

## 1. Verified Live Domain Availability (Checked December 3, 2026)

All four candidate domains were queried directly against authoritative RDAP registries and public DNS on **December 3, 2026**:

| Domain | Registry Verification | DNS Status | Availability | Priority |
|---|---|---|---|---|
| **`bvilderlabs.com`** | Verisign RDAP HTTP `404` | No A/NS records | **Available** | **1 — Primary Recommendation** |
| `thebvilderlabs.com` | Verisign RDAP HTTP `404` | No A/NS records | **Available** | 2 — Optional defensive alias |
| `bvilderlabs.dev` | Google Registry RDAP HTTP `404` | No A/NS records | **Available** | 3 — Optional future developer/docs domain |
| `bvilderlabs.ai` | `rdap.org` HTTP `404` | NXDOMAIN (`Status: 3`) | **Available** | 4 — Defer (high 2-year minimum cost) |

## 2. Registrar Comparison (December 2026 Pricing)

| Criterion | Cloudflare Registrar (**Recommended**) | Porkbun (**Strong Alternative**) | Namecheap |
|---|---|---|---|
| **`.com` First-Year Price** | **~$11.17 / yr** (exact wholesale + ICANN) | **~$11.08 – $11.81 / yr** | ~$12.08 promo (varies) |
| **`.com` Annual Renewal** | **~$11.17 / yr** (zero markup) | **~$11.08 – $11.81 / yr** (flat) | **~$19.98 / yr** |
| **`.dev` First-Year / Renewal** | ~$12.20 / yr | ~$12.87 / yr | ~$15 – $20+ / yr |
| **`.ai` Registration / Renewal** | ~$80.00/yr (**~$160.00** 2-yr min) | ~$82.70/yr (**~$165.40** 2-yr min) | ~$89.98/yr initial, ~$114.98/yr renewal (2-yr min) |
| **WHOIS Privacy** | Free (redacted by default) | Free included | Free included |
| **DNS Management** | Fast global Anycast DNS (DNSSEC, Email Routing included) — **requires Cloudflare nameservers** | Free DNS + full freedom to point to external nameservers | Free DNS + external nameservers allowed |
| **Transfer Restrictions** | Standard ICANN 60-day lock; zero outbound fees | Standard ICANN 60-day lock; transparent outbound transfers | Standard ICANN 60-day lock |
| **Account Security** | Hardware security keys (FIDO2/WebAuthn), TOTP 2FA, audit logs | Hardware keys (WebAuthn), TOTP 2FA | TOTP / U2F 2FA |
| **Hidden Charges** | None — strictly wholesale + ICANN fee | None — transparent flat renewal pricing | Renewal jump after promo; upsells in checkout |

## 3. Recommended Decision

- **Primary Domain:** `bvilderlabs.com` (shortest, cleanest canonical `.com`, matches brand name `BVILDER LABS` directly without extra prefix).
- **Recommended Registrar:**
  - **Option A — Cloudflare Registrar:** Best if you want the absolute lowest at-cost renewal (~$11.17/yr), built-in free Email Routing (`hello@bvilderlabs.com` forwarding), and world-class Anycast DNS (works seamlessly with Vercel using DNS-Only CNAME/A records).
  - **Option B — Porkbun:** Best if you want near-wholesale flat pricing (~$11.08–$11.81/yr) **plus** the freedom to change nameservers to any DNS provider at any time and responsive human support.
- **Defer for now:** `bvilderlabs.ai` (~$160+ upfront for 2-year minimum) until commercial revenue justifies defensive TLD acquisitions.

## 4. Founder Approval Checklist

Before purchasing, please confirm:

- [ ] **Exact domain to purchase:** `bvilderlabs.com` (optionally add `thebvilderlabs.com` or `bvilderlabs.dev`?)
- [ ] **Preferred registrar:** Cloudflare Registrar or Porkbun
- [ ] **Approved initial charge:** ~$11.17 (Cloudflare) or ~$11.08–$11.81 (Porkbun) for 1 year
- [ ] **Approved annual renewal:** ~$11.17/yr (Cloudflare) or ~$11.08–$11.81/yr (Porkbun), auto-renew optional
- [ ] **Recurring billing confirmation:** Confirm whether any paid hosting/email add-on is desired (none required — Vercel Hobby + Cloudflare DNS/Email Routing are $0/month)

*Note: Exact checkout total should be verified on the registrar checkout page at purchase time to account for any local VAT/sales tax or ICANN fee adjustments.*
