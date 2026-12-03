// Completes a CREEM test-mode checkout with the success test card. Used by the Claude agent buyers.
// Test mode only: the card 4111 1111 1111 1111 never moves money.
import { chromium, type Browser } from "playwright";

const TEST_CARD = { number: "4111111111111111", exp: "12/30", cvv: "123" };

let browser: Browser | null = null;
async function getBrowser() {
  browser ??= await chromium.launch();
  return browser;
}

export async function payTestCheckout(opts: { url: string; email: string; name: string; screenshot?: string }): Promise<{ ok: boolean; finalUrl: string; ms: number }> {
  if (!/creem\.io\/test\//.test(opts.url) && !/test-api\.creem\.io|creem\.io\/test/.test(opts.url)) throw new Error("refusing a non-test checkout URL");
  const t0 = Date.now();
  const ctx = await (await getBrowser()).newContext();
  const p = await ctx.newPage();
  try {
    await p.goto(opts.url, { waitUntil: "networkidle", timeout: 60_000 });
    await p.fill("input[type=email]", opts.email);
    await p.fill('input[placeholder="John Doe"]', opts.name);
    await p.click("button[type=submit]");
    const card = p.frameLocator('iframe[title="card-form"]');
    await card.locator("input[name=number]").fill(TEST_CARD.number, { timeout: 30_000 });
    await card.locator("input[name=expirationDate]").fill(TEST_CARD.exp);
    await card.locator("input[name=cvv]").fill(TEST_CARD.cvv);
    await p.fill("input[name=cardHolderName]", opts.name);
    const before = p.url();
    await p.getByRole("button", { name: /^Pay €/ }).click();
    await p.waitForURL((u) => u.toString() !== before, { timeout: 60_000 }).catch(() => {});
    await p.waitForTimeout(2000);
    if (opts.screenshot) await p.screenshot({ path: opts.screenshot, fullPage: true });
    const body = (await p.innerText("body")).toLowerCase();
    const ok = /success|thank|paid|confirmed|complete/.test(body) || p.url() !== before;
    return { ok, finalUrl: p.url(), ms: Date.now() - t0 };
  } finally {
    await ctx.close();
  }
}

export async function closeBrowser() {
  await browser?.close();
  browser = null;
}
