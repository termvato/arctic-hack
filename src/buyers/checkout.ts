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
    await p.goto(opts.url, { waitUntil: "load", timeout: 60_000 }); // the fill below waits for the form itself; "networkidle" added seconds of idle waiting
    await p.fill("input[type=email]", opts.email);
    await p.fill('input[placeholder="John Doe"]', opts.name);
    await p.click("button[type=submit]");
    const card = p.frameLocator('iframe[title="card-form"]');
    // y.uno validates on key events: paste-style fill() leaves Pay inert, so type the card key by key.
    await card.locator("input[name=number]").pressSequentially(TEST_CARD.number, { delay: 25, timeout: 30_000 });
    await card.locator("input[name=expirationDate]").pressSequentially(TEST_CARD.exp.replace("/", ""), { delay: 25 });
    await card.locator("input[name=cvv]").pressSequentially(TEST_CARD.cvv, { delay: 25 });
    await card.locator("input[name=cvv]").press("Tab");
    await p.fill("input[name=cardHolderName]", opts.name);
    await p.getByRole("button", { name: /^Pay €/ }).click();
    // Success = CREEM confirms and navigates to .../<checkout id>/return (seen 3 Dec, then the checkout.completed webhook fires).
    const ok = await p.waitForURL(/\/return(\?|$)/, { timeout: 60_000 }).then(() => true, () => false);
    if (opts.screenshot) await p.screenshot({ path: opts.screenshot, fullPage: true });
    return { ok, finalUrl: p.url(), ms: Date.now() - t0 };
  } finally {
    await ctx.close();
  }
}

export async function closeBrowser() {
  await browser?.close();
  browser = null;
}
